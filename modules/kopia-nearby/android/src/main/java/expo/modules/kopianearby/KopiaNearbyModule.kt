package expo.modules.kopianearby

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.util.UUID
import kotlin.random.Random

private val SERVICE_UUID: UUID = UUID.fromString("9F3D2A80-6B6F-4C61-8E5A-4B4F50494101")
private val INBOX_UUID: UUID = UUID.fromString("9F3D2A80-6B6F-4C61-8E5A-4B4F50494102")
private val PROFILE_UUID: UUID = UUID.fromString("9F3D2A80-6B6F-4C61-8E5A-4B4F50494103")
private const val NAME_PREFIX = "kl"
private const val CHUNK_SIZE = 180
private const val JOB_TIMEOUT_MS = 15_000L

class KopiaNearbyModule : Module() {
  private var engine: NearbyEngine? = null

  override fun definition() = ModuleDefinition {
    Name("KopiaNearby")
    Events("onPeer", "onReceive", "onState")

    Function("isSupported") {
      val context = appContext.reactContext ?: return@Function false
      val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
      manager?.adapter != null
    }

    Function("state") {
      engine?.stateName() ?: "stopped"
    }

    AsyncFunction("start") { tag: String, profile: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("No Android context.")
      val current = engine ?: NearbyEngine(context) { name, body -> sendEvent(name, body) }
      engine = current
      current.start(tag, profile.toByteArray(Charsets.UTF_8))
    }

    Function("stop") {
      engine?.stop()
    }

    AsyncFunction("send") { peerId: String, data: String, promise: Promise ->
      val current = engine
      if (current == null) {
        promise.reject("ERR_NEARBY_STOPPED", "Nearby is not running.", null)
      } else {
        current.send(peerId, data.toByteArray(Charsets.UTF_8), promise)
      }
    }

    AsyncFunction("readProfile") { peerId: String, promise: Promise ->
      val current = engine
      if (current == null) {
        promise.reject("ERR_NEARBY_STOPPED", "Nearby is not running.", null)
      } else {
        current.readProfile(peerId, promise)
      }
    }

    OnDestroy {
      engine?.stop()
    }
  }
}

private class PeerJob(
  val address: String,
  val frames: List<ByteArray>?,
  val promise: Promise,
) {
  var gatt: BluetoothGatt? = null
  var frameIndex = 0
  var finished = false
}

@SuppressLint("MissingPermission")
private class NearbyEngine(
  private val context: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
  private val adapter: BluetoothAdapter? = manager.adapter
  private var server: BluetoothGattServer? = null
  private var running = false
  private var tagBytes = ByteArray(0)
  private var profile = ByteArray(0)
  private val devices = mutableMapOf<String, BluetoothDevice>()
  private val lastPeerEvent = mutableMapOf<String, Long>()
  private val jobs = mutableMapOf<String, PeerJob>()
  private val partial = mutableMapOf<String, MutableMap<Int, ByteArray>>()
  private val preparedWrites = mutableMapOf<String, ByteArrayOutputStream>()

  fun stateName(): String {
    if (!running) return "stopped"
    val current = adapter ?: return "unsupported"
    return if (current.isEnabled) "poweredOn" else "poweredOff"
  }

  fun start(tag: String, profileBytes: ByteArray) {
    handler.post {
      tagBytes = tag.chunked(2).mapNotNull { it.toIntOrNull(16)?.toByte() }.toByteArray()
      profile = profileBytes
      running = true
      val current = adapter
      if (current == null || !current.isEnabled) {
        emit("onState", mapOf("state" to stateName()))
        return@post
      }
      openServer()
      advertise()
      scan()
      emit("onState", mapOf("state" to stateName()))
    }
  }

  fun stop() {
    handler.post {
      running = false
      try {
        adapter?.bluetoothLeScanner?.stopScan(scanCallback)
        adapter?.bluetoothLeAdvertiser?.stopAdvertising(advertiseCallback)
      } catch (_: Exception) {
      }
      server?.close()
      server = null
      jobs.values.toList().forEach { finish(it, error = "Nearby stopped.") }
    }
  }

  // --- peripheral role -------------------------------------------------------

  private fun openServer() {
    server?.close()
    val service = BluetoothGattService(SERVICE_UUID, BluetoothGattService.SERVICE_TYPE_PRIMARY)
    service.addCharacteristic(
      BluetoothGattCharacteristic(
        INBOX_UUID,
        BluetoothGattCharacteristic.PROPERTY_WRITE,
        BluetoothGattCharacteristic.PERMISSION_WRITE,
      ),
    )
    service.addCharacteristic(
      BluetoothGattCharacteristic(
        PROFILE_UUID,
        BluetoothGattCharacteristic.PROPERTY_READ,
        BluetoothGattCharacteristic.PERMISSION_READ,
      ),
    )
    server = manager.openGattServer(context, serverCallback)?.also { it.addService(service) }
  }

  private fun advertise() {
    val advertiser = adapter?.bluetoothLeAdvertiser ?: return
    val settings =
      AdvertiseSettings.Builder()
        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
        .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
        .setConnectable(true)
        .build()
    val data = AdvertiseData.Builder().addServiceUuid(ParcelUuid(SERVICE_UUID)).setIncludeDeviceName(false).build()
    val response =
      AdvertiseData.Builder().addServiceData(ParcelUuid(SERVICE_UUID), tagBytes).setIncludeDeviceName(false).build()
    try {
      advertiser.stopAdvertising(advertiseCallback)
    } catch (_: Exception) {
    }
    advertiser.startAdvertising(settings, data, response, advertiseCallback)
  }

  private val advertiseCallback =
    object : AdvertiseCallback() {
      override fun onStartFailure(errorCode: Int) {
        emit("onState", mapOf("state" to stateName(), "advertiseError" to errorCode))
      }
    }

  private val serverCallback =
    object : BluetoothGattServerCallback() {
      override fun onCharacteristicReadRequest(
        device: BluetoothDevice,
        requestId: Int,
        offset: Int,
        characteristic: BluetoothGattCharacteristic,
      ) {
        if (characteristic.uuid != PROFILE_UUID || offset > profile.size) {
          server?.sendResponse(device, requestId, BluetoothGatt.GATT_INVALID_OFFSET, offset, null)
          return
        }
        server?.sendResponse(
          device,
          requestId,
          BluetoothGatt.GATT_SUCCESS,
          offset,
          profile.copyOfRange(offset, profile.size),
        )
      }

      override fun onCharacteristicWriteRequest(
        device: BluetoothDevice,
        requestId: Int,
        characteristic: BluetoothGattCharacteristic,
        preparedWrite: Boolean,
        responseNeeded: Boolean,
        offset: Int,
        value: ByteArray?,
      ) {
        val bytes = value ?: ByteArray(0)
        if (characteristic.uuid == INBOX_UUID) {
          if (preparedWrite) {
            preparedWrites.getOrPut(device.address) { ByteArrayOutputStream() }.write(bytes)
          } else {
            handler.post { receive(bytes, device.address) }
          }
        }
        if (responseNeeded) server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, bytes)
      }

      override fun onExecuteWrite(device: BluetoothDevice, requestId: Int, execute: Boolean) {
        val buffer = preparedWrites.remove(device.address)
        if (execute && buffer != null) {
          val bytes = buffer.toByteArray()
          handler.post { receive(bytes, device.address) }
        }
        server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
      }
    }

  private fun receive(frame: ByteArray, sender: String) {
    if (frame.size < 8) return
    val buffer = ByteBuffer.wrap(frame)
    val messageId = buffer.int.toLong() and 0xffffffffL
    val index = buffer.short.toInt() and 0xffff
    val total = buffer.short.toInt() and 0xffff
    if (total == 0 || total > 512 || index >= total) return
    val key = "$sender-$messageId"
    val parts = partial.getOrPut(key) { mutableMapOf() }
    parts[index] = frame.copyOfRange(8, frame.size)
    if (parts.size < total) return
    partial.remove(key)
    val payload = ByteArrayOutputStream()
    for (part in 0 until total) payload.write(parts[part] ?: return)
    emit("onReceive", mapOf("from" to sender, "data" to payload.toString(Charsets.UTF_8.name())))
  }

  // --- central role ------------------------------------------------------------

  private fun scan() {
    val scanner = adapter?.bluetoothLeScanner ?: return
    val filters = listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE_UUID)).build())
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
    try {
      scanner.stopScan(scanCallback)
    } catch (_: Exception) {
    }
    scanner.startScan(filters, settings, scanCallback)
  }

  private val scanCallback =
    object : ScanCallback() {
      override fun onScanResult(callbackType: Int, result: ScanResult) {
        handler.post { discovered(result) }
      }

      override fun onBatchScanResults(results: MutableList<ScanResult>) {
        handler.post { results.forEach { discovered(it) } }
      }

      override fun onScanFailed(errorCode: Int) {
        emit("onState", mapOf("state" to stateName(), "scanError" to errorCode))
      }
    }

  private fun discovered(result: ScanResult) {
    val address = result.device.address
    devices[address] = result.device
    val record = result.scanRecord
    val serviceData = record?.getServiceData(ParcelUuid(SERVICE_UUID))
    val name = record?.deviceName
    val tag =
      when {
        serviceData != null && serviceData.isNotEmpty() -> serviceData.joinToString("") { "%02x".format(it) }
        name != null && name.startsWith(NAME_PREFIX) -> name.removePrefix(NAME_PREFIX)
        else -> ""
      }
    val now = System.currentTimeMillis()
    if (now - (lastPeerEvent[address] ?: 0L) < 400) return
    lastPeerEvent[address] = now
    emit("onPeer", mapOf("id" to address, "tag" to tag, "rssi" to result.rssi))
  }

  fun send(peerId: String, payload: ByteArray, promise: Promise) {
    val messageId = Random.nextInt()
    val total = maxOf(1, (payload.size + CHUNK_SIZE - 1) / CHUNK_SIZE)
    val frames =
      (0 until total).map { index ->
        val start = index * CHUNK_SIZE
        val chunk = payload.copyOfRange(start, minOf(payload.size, start + CHUNK_SIZE))
        ByteBuffer.allocate(8 + chunk.size).putInt(messageId).putShort(index.toShort()).putShort(total.toShort()).put(chunk).array()
      }
    handler.post { begin(peerId, frames, promise) }
  }

  fun readProfile(peerId: String, promise: Promise) {
    handler.post { begin(peerId, null, promise) }
  }

  private fun begin(peerId: String, frames: List<ByteArray>?, promise: Promise) {
    if (adapter?.isEnabled != true) {
      promise.reject("ERR_NEARBY_OFF", "Bluetooth is off.", null)
      return
    }
    val device = devices[peerId]
    if (device == null) {
      promise.reject("ERR_NEARBY_GONE", "This phone is no longer nearby.", null)
      return
    }
    if (jobs.containsKey(peerId)) {
      promise.reject("ERR_NEARBY_BUSY", "Already talking to this phone.", null)
      return
    }
    val job = PeerJob(peerId, frames, promise)
    jobs[peerId] = job
    handler.postDelayed({ finish(job, error = "The other phone did not answer.") }, if ((frames?.size ?: 0) > 100) 45_000L else JOB_TIMEOUT_MS)
    job.gatt = device.connectGatt(context, false, clientCallback(job), BluetoothDevice.TRANSPORT_LE)
  }

  private fun finish(job: PeerJob, value: Any? = null, error: String? = null) {
    if (job.finished) return
    job.finished = true
    jobs.remove(job.address)
    try {
      job.gatt?.disconnect()
      job.gatt?.close()
    } catch (_: Exception) {
    }
    if (error != null) job.promise.reject("ERR_NEARBY", error, null) else job.promise.resolve(value)
  }

  private fun clientCallback(job: PeerJob) =
    object : BluetoothGattCallback() {
      override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
        handler.post {
          if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
            if (!gatt.requestMtu(247)) gatt.discoverServices()
          } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
            finish(job, error = "The other phone disconnected.")
          } else if (status != BluetoothGatt.GATT_SUCCESS) {
            finish(job, error = "Could not connect to the other phone.")
          }
        }
      }

      override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
        handler.post { gatt.discoverServices() }
      }

      override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
        handler.post {
          val service = gatt.getService(SERVICE_UUID)
          if (service == null) {
            finish(job, error = "The other phone is not running KOPIA Local nearby.")
            return@post
          }
          if (job.frames == null) {
            val characteristic = service.getCharacteristic(PROFILE_UUID)
            if (characteristic == null || !gatt.readCharacteristic(characteristic)) {
              finish(job, error = "Could not read the other phone's profile.")
            }
          } else {
            writeNext(gatt)
          }
        }
      }

      private fun writeNext(gatt: BluetoothGatt) {
        val frames = job.frames ?: return
        if (job.frameIndex >= frames.size) {
          finish(job, value = true)
          return
        }
        val characteristic = gatt.getService(SERVICE_UUID)?.getCharacteristic(INBOX_UUID)
        if (characteristic == null) {
          finish(job, error = "The other phone cannot receive messages.")
          return
        }
        val frame = frames[job.frameIndex]
        val started =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            gatt.writeCharacteristic(characteristic, frame, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) ==
              BluetoothGatt.GATT_SUCCESS
          } else {
            @Suppress("DEPRECATION")
            characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            @Suppress("DEPRECATION")
            characteristic.value = frame
            @Suppress("DEPRECATION")
            gatt.writeCharacteristic(characteristic)
          }
        if (!started) finish(job, error = "The other phone did not accept the message.")
      }

      override fun onCharacteristicWrite(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        status: Int,
      ) {
        handler.post {
          if (status != BluetoothGatt.GATT_SUCCESS) {
            finish(job, error = "The other phone did not accept the message.")
          } else {
            job.frameIndex += 1
            writeNext(gatt)
          }
        }
      }

      override fun onCharacteristicRead(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray,
        status: Int,
      ) {
        handler.post { readDone(status, value) }
      }

      @Deprecated("Used before Android 13")
      override fun onCharacteristicRead(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        status: Int,
      ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
        @Suppress("DEPRECATION")
        val value = characteristic.value ?: ByteArray(0)
        handler.post { readDone(status, value) }
      }

      private fun readDone(status: Int, value: ByteArray) {
        if (status != BluetoothGatt.GATT_SUCCESS) {
          finish(job, error = "Could not read the other phone's profile.")
        } else {
          finish(job, value = value.toString(Charsets.UTF_8))
        }
      }
    }
}
