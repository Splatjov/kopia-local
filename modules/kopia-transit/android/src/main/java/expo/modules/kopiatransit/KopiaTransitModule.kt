package expo.modules.kopiatransit

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.zip.CRC32
import java.util.zip.CheckedInputStream
import java.util.zip.ZipFile

class KopiaTransitModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KopiaTransit")
    AsyncFunction("rows") { uri: String, table: String, key: String, values: List<String> ->
      val file = File(requireNotNull(Uri.parse(uri).path)).canonicalFile
      val cache = requireNotNull(appContext.reactContext).cacheDir.canonicalFile
      require(file.path.startsWith(cache.path + File.separator))
      selectedRows(file, table, key, values.toHashSet())
    }
  }
}

private fun selectedRows(file: File, table: String, key: String, values: Set<String>): List<String> {
  val output = mutableListOf<String>()
  ZipFile(file).use { zip ->
    val entry = requireNotNull(zip.getEntry("$table.txt"))
    require(entry.size in 1 until 550_000_000L && values.isNotEmpty())
    val crc = CRC32()
    CheckedInputStream(zip.getInputStream(entry), crc).reader(Charsets.UTF_8).buffered(131072).use { reader ->
      val header = requireNotNull(reader.readLine()).removePrefix("\uFEFF").replace("\"", "")
      val column = header.split(',').indexOf(key)
      require(column >= 0)
      output.add(header)
      var selected = 0
      while (true) {
        val row = reader.readLine() ?: break
        require(row.length < 65536)
        var start = 0
        var quoted = false
        var field = 0
        for (i in 0..row.length) {
          if (i < row.length && row[i] == '"') quoted = !quoted
          if (i == row.length || (row[i] == ',' && !quoted)) {
            if (field == column) {
              if (row.substring(start, i).removeSurrounding("\"") in values) {
                selected += row.length
                require(selected < 4_000_000 && output.size < 50000)
                output.add(row)
              }
              break
            }
            field++
            start = i + 1
          }
        }
      }
    }
    require(crc.value == entry.crc)
  }
  return output
}
