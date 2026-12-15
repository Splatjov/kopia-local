import Foundation
import ZIPFoundation

enum GTFSFailure: Error { case invalid }

// The stop_times entry alone can be hundreds of MB. Keep only matching rows
// and one unfinished line between decompression chunks. No files are extracted.
enum GTFSRows {
  static func select(_ url: URL, _ table: String, _ key: String, _ values: [String]) throws -> [String] {
    let archive = try Archive(url: url, accessMode: .read)
    guard let entry = archive[table + ".txt"], entry.type == .file,
      entry.uncompressedSize < 550_000_000, !values.isEmpty else { throw GTFSFailure.invalid }
    let wanted = Set(values)
    var column: Int?
    var result = [String]()
    var bytes = 0, selected = 0
    var remainder = Data()

    func line(_ row: UnsafeRawBufferPointer) throws {
      if row.isEmpty { return }
      guard row.count < 65536 else { throw GTFSFailure.invalid }
      if column == nil {
        let header = String(decoding: row, as: UTF8.self)
          .replacingOccurrences(of: "\u{FEFF}", with: "").replacingOccurrences(of: "\"", with: "")
        guard let index = header.split(separator: ",").firstIndex(of: Substring(key)) else { throw GTFSFailure.invalid }
        column = index
        result.append(header)
        return
      }
      var start = 0, field = 0, quoted = false
      for i in 0...row.count {
        if i < row.count && row[i] == 34 { quoted.toggle() }
        if i == row.count || (row[i] == 44 && !quoted) {
          if field == column {
            let outer = i >= start + 2 && row[start] == 34 && row[i-1] == 34
            let range = outer ? (start+1)..<(i-1) : start..<i
            if wanted.contains(String(decoding: row[range], as: UTF8.self)) {
              selected += row.count
              guard selected < 4_000_000, result.count < 50000 else { throw GTFSFailure.invalid }
              result.append(String(decoding: row, as: UTF8.self))
            }
            return
          }
          field += 1
          start = i+1
        }
      }
    }
    let crc = try archive.extract(entry, bufferSize: 131072) { chunk in
      bytes += chunk.count
      guard bytes <= entry.uncompressedSize else { throw GTFSFailure.invalid }
      remainder.append(chunk)
      let consumed = try remainder.withUnsafeBytes { (data: UnsafeRawBufferPointer) -> Int in
        var start = 0
        for index in data.indices where data[index] == 10 {
          let end = index > start && data[index-1] == 13 ? index-1 : index
          try line(UnsafeRawBufferPointer(rebasing: data[start..<end]))
          start = index+1
        }
        return start
      }
      remainder = Data(remainder.dropFirst(consumed))
      guard remainder.count < 65536 else { throw GTFSFailure.invalid }
    }
    if !remainder.isEmpty { try remainder.withUnsafeBytes { try line($0) } }
    guard bytes == entry.uncompressedSize, crc == entry.checksum, !result.isEmpty else { throw GTFSFailure.invalid }
    return result
  }
}
