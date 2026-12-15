import CoreBluetooth
import ExpoModulesCore

private let serviceUUID = CBUUID(string: "9F3D2A80-6B6F-4C61-8E5A-4B4F50494101")
private let inboxUUID = CBUUID(string: "9F3D2A80-6B6F-4C61-8E5A-4B4F50494102")
private let profileUUID = CBUUID(string: "9F3D2A80-6B6F-4C61-8E5A-4B4F50494103")
private let namePrefix = "kl"
/// Bytes of message text per frame. Frames carry an 8-byte header and stay
/// below the 512-byte attribute limit even on links that did not raise the MTU.
private let chunkSize = 180

public class KopiaNearbyModule: Module {
  private var engine: NearbyEngine?

  public func definition() -> ModuleDefinition {
    Name("KopiaNearby")
    Events("onPeer", "onReceive", "onState")

    Function("isSupported") { true }

    Function("state") { () -> String in
      self.engine?.stateName ?? "stopped"
    }

    AsyncFunction("start") { (tag: String, profile: String) in
      let engine = self.engine ?? NearbyEngine(module: self)
      self.engine = engine
      engine.start(tag: tag, profile: Data(profile.utf8))
    }

    Function("stop") {
      self.engine?.stop()
    }

    AsyncFunction("send") { (peerId: String, data: String, promise: Promise) in
      guard let engine = self.engine else {
        promise.reject("ERR_NEARBY_STOPPED", "Nearby is not running.")
        return
      }
      engine.send(peerId: peerId, payload: Data(data.utf8), promise: promise)
    }

    AsyncFunction("readProfile") { (peerId: String, promise: Promise) in
      guard let engine = self.engine else {
        promise.reject("ERR_NEARBY_STOPPED", "Nearby is not running.")
        return
      }
      engine.readProfile(peerId: peerId, promise: promise)
    }

    OnDestroy {
      self.engine?.stop()
    }
  }

  fileprivate func emit(_ name: String, _ body: [String: Any]) {
    sendEvent(name, body)
  }
}

/// One connection job: connect, find the service, then write frames or read the profile.
private final class PeerJob {
  enum Kind {
    case send([Data])
    case read
  }

  let peripheral: CBPeripheral
  let kind: Kind
  let promise: Promise
  var frameIndex = 0
  var finished = false
  var timeout: DispatchWorkItem?

  init(peripheral: CBPeripheral, kind: Kind, promise: Promise) {
    self.peripheral = peripheral
    self.kind = kind
    self.promise = promise
  }
}

private final class NearbyEngine: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
  private weak var module: KopiaNearbyModule?
  private let queue = DispatchQueue(label: "kopia.nearby")
  private var central: CBCentralManager?
  private var peripheralManager: CBPeripheralManager?
  private var tag = ""
  private var profile = Data()
  private var running = false
  private var serviceAdded = false
  private var peers: [UUID: CBPeripheral] = [:]
  private var lastPeerEvent: [UUID: Date] = [:]
  private var jobs: [UUID: PeerJob] = [:]
  private var partial: [String: [Int: Data]] = [:]

  init(module: KopiaNearbyModule) {
    self.module = module
    super.init()
  }

  var stateName: String {
    guard running, let central = central else { return "stopped" }
    switch central.state {
    case .poweredOn: return "poweredOn"
    case .poweredOff: return "poweredOff"
    case .unauthorized: return "unauthorized"
    case .unsupported: return "unsupported"
    default: return "unknown"
    }
  }

  func start(tag: String, profile: Data) {
    queue.async {
      self.tag = tag
      self.profile = profile
      self.running = true
      if self.central == nil {
        self.central = CBCentralManager(delegate: self, queue: self.queue)
      } else {
        self.startScanning()
      }
      if self.peripheralManager == nil {
        self.peripheralManager = CBPeripheralManager(delegate: self, queue: self.queue)
      } else {
        self.publish()
      }
    }
  }

  func stop() {
    queue.async {
      self.running = false
      self.central?.stopScan()
      self.peripheralManager?.stopAdvertising()
      self.peripheralManager?.removeAllServices()
      self.serviceAdded = false
      for job in self.jobs.values { self.finish(job, error: "Nearby stopped.") }
    }
  }

  // MARK: central role

  private func startScanning() {
    guard running, let central = central, central.state == .poweredOn else { return }
    central.scanForPeripherals(
      withServices: [serviceUUID], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
  }

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    module?.emit("onState", ["state": stateName])
    startScanning()
  }

  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any],
    rssi RSSI: NSNumber
  ) {
    var peerTag: String?
    if let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String, name.hasPrefix(namePrefix) {
      peerTag = String(name.dropFirst(namePrefix.count))
    } else if let serviceData = advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data],
      let data = serviceData[serviceUUID]
    {
      peerTag = data.map { String(format: "%02x", $0) }.joined()
    }
    peers[peripheral.identifier] = peripheral
    let now = Date()
    if let last = lastPeerEvent[peripheral.identifier], now.timeIntervalSince(last) < 0.4 { return }
    lastPeerEvent[peripheral.identifier] = now
    module?.emit(
      "onPeer", ["id": peripheral.identifier.uuidString, "tag": peerTag ?? "", "rssi": RSSI.intValue])
  }

  func send(peerId: String, payload: Data, promise: Promise) {
    queue.async {
      let messageId = UInt32.random(in: 0...UInt32.max)
      let total = max(1, Int(ceil(Double(payload.count) / Double(chunkSize))))
      var frames: [Data] = []
      for index in 0..<total {
        var frame = Data()
        withUnsafeBytes(of: messageId.bigEndian) { frame.append(contentsOf: $0) }
        withUnsafeBytes(of: UInt16(index).bigEndian) { frame.append(contentsOf: $0) }
        withUnsafeBytes(of: UInt16(total).bigEndian) { frame.append(contentsOf: $0) }
        let start = index * chunkSize
        frame.append(payload.subdata(in: start..<min(payload.count, start + chunkSize)))
        frames.append(frame)
      }
      self.begin(peerId: peerId, kind: .send(frames), promise: promise)
    }
  }

  func readProfile(peerId: String, promise: Promise) {
    queue.async { self.begin(peerId: peerId, kind: .read, promise: promise) }
  }

  private func begin(peerId: String, kind: PeerJob.Kind, promise: Promise) {
    guard let central = central, central.state == .poweredOn else {
      promise.reject("ERR_NEARBY_OFF", "Bluetooth is off.")
      return
    }
    guard let uuid = UUID(uuidString: peerId), let peripheral = peers[uuid] else {
      promise.reject("ERR_NEARBY_GONE", "This phone is no longer nearby.")
      return
    }
    if jobs[uuid] != nil {
      promise.reject("ERR_NEARBY_BUSY", "Already talking to this phone.")
      return
    }
    let job = PeerJob(peripheral: peripheral, kind: kind, promise: promise)
    jobs[uuid] = job
    let timeout = DispatchWorkItem { [weak self] in self?.finish(job, error: "The other phone did not answer.") }
    job.timeout = timeout
    let seconds: Int
    if case .send(let frames) = kind, frames.count > 100 { seconds = 45 } else { seconds = 15 }
    queue.asyncAfter(deadline: .now() + .seconds(seconds), execute: timeout)
    peripheral.delegate = self
    central.connect(peripheral, options: nil)
  }

  private func finish(_ job: PeerJob, value: Any? = nil, error: String? = nil) {
    guard !job.finished else { return }
    job.finished = true
    job.timeout?.cancel()
    jobs.removeValue(forKey: job.peripheral.identifier)
    central?.cancelPeripheralConnection(job.peripheral)
    if let error = error {
      job.promise.reject("ERR_NEARBY", error)
    } else {
      job.promise.resolve(value)
    }
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    peripheral.discoverServices([serviceUUID])
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    if let job = jobs[peripheral.identifier] { finish(job, error: "Could not connect to the other phone.") }
  }

  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?
  ) {
    if let job = jobs[peripheral.identifier] { finish(job, error: "The other phone disconnected.") }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard let job = jobs[peripheral.identifier] else { return }
    guard let service = peripheral.services?.first(where: { $0.uuid == serviceUUID }) else {
      finish(job, error: "The other phone is not running KOPIA Local nearby.")
      return
    }
    peripheral.discoverCharacteristics([inboxUUID, profileUUID], for: service)
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard let job = jobs[peripheral.identifier] else { return }
    switch job.kind {
    case .read:
      guard let characteristic = service.characteristics?.first(where: { $0.uuid == profileUUID }) else {
        finish(job, error: "The other phone has no profile to share.")
        return
      }
      peripheral.readValue(for: characteristic)
    case .send:
      writeNext(job)
    }
  }

  private func writeNext(_ job: PeerJob) {
    guard case .send(let frames) = job.kind else { return }
    if job.frameIndex >= frames.count {
      finish(job, value: true)
      return
    }
    guard
      let characteristic = job.peripheral.services?.first(where: { $0.uuid == serviceUUID })?.characteristics?
        .first(where: { $0.uuid == inboxUUID })
    else {
      finish(job, error: "The other phone cannot receive messages.")
      return
    }
    job.peripheral.writeValue(frames[job.frameIndex], for: characteristic, type: .withResponse)
  }

  func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
    guard let job = jobs[peripheral.identifier] else { return }
    if error != nil {
      finish(job, error: "The other phone did not accept the message.")
      return
    }
    job.frameIndex += 1
    writeNext(job)
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    guard let job = jobs[peripheral.identifier], characteristic.uuid == profileUUID else { return }
    guard error == nil, let value = characteristic.value, let text = String(data: value, encoding: .utf8) else {
      finish(job, error: "Could not read the other phone's profile.")
      return
    }
    finish(job, value: text)
  }

  // MARK: peripheral role

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    publish()
  }

  private func publish() {
    guard running, let manager = peripheralManager, manager.state == .poweredOn else { return }
    manager.stopAdvertising()
    manager.removeAllServices()
    let inbox = CBMutableCharacteristic(
      type: inboxUUID, properties: [.write], value: nil, permissions: [.writeable])
    // A static value is served by iOS itself, including long reads with offsets.
    let card = CBMutableCharacteristic(type: profileUUID, properties: [.read], value: profile, permissions: [.readable])
    let service = CBMutableService(type: serviceUUID, primary: true)
    service.characteristics = [inbox, card]
    serviceAdded = false
    manager.add(service)
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didAdd service: CBService, error: Error?) {
    guard error == nil, running else { return }
    serviceAdded = true
    peripheral.startAdvertising([
      CBAdvertisementDataServiceUUIDsKey: [serviceUUID],
      CBAdvertisementDataLocalNameKey: namePrefix + tag,
    ])
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
    // Long writes arrive as several requests with offsets; join them per sender.
    let grouped = Dictionary(grouping: requests) { $0.central.identifier }
    for (sender, parts) in grouped {
      var frame = Data()
      for part in parts.sorted(by: { $0.offset < $1.offset }) {
        if let value = part.value { frame.append(value) }
      }
      receive(frame: frame, from: sender)
    }
    if let first = requests.first { peripheral.respond(to: first, withResult: .success) }
  }

  private func receive(frame: Data, from sender: UUID) {
    guard frame.count >= 8 else { return }
    let bytes = [UInt8](frame)
    let messageId = bytes[0..<4].reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
    let index = Int(UInt16(bytes[4]) << 8 | UInt16(bytes[5]))
    let total = Int(UInt16(bytes[6]) << 8 | UInt16(bytes[7]))
    guard total > 0, total <= 512, index < total else { return }
    let key = "\(sender.uuidString)-\(messageId)"
    var parts = partial[key] ?? [:]
    parts[index] = frame.subdata(in: 8..<frame.count)
    if parts.count < total {
      partial[key] = parts
      return
    }
    partial.removeValue(forKey: key)
    var payload = Data()
    for part in 0..<total {
      guard let chunk = parts[part] else { return }
      payload.append(chunk)
    }
    guard let text = String(data: payload, encoding: .utf8) else { return }
    module?.emit("onReceive", ["from": sender.uuidString, "data": text])
  }
}
