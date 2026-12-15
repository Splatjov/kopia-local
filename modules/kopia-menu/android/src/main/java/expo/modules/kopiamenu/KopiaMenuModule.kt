package expo.modules.kopiamenu

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class KopiaMenuModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KopiaMenu")
    AsyncFunction("read") { bytes: ByteArray ->
      require(bytes.size <= 12_000_000)
      val file = File.createTempFile("menu", ".pdf", requireNotNull(appContext.reactContext).cacheDir)
      val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      try {
        file.writeBytes(bytes)
        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
          PdfRenderer(fd).use { pdf ->
            (0 until minOf(pdf.pageCount, 6)).map { index ->
              pdf.openPage(index).use { page ->
                val scale = 3000.0 / maxOf(page.width, page.height)
                val image = Bitmap.createBitmap((page.width*scale).toInt(), (page.height*scale).toInt(), Bitmap.Config.ARGB_8888)
                try {
                  image.eraseColor(Color.WHITE)
                  page.render(image, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                  val result = Tasks.await(reader.process(InputImage.fromBitmap(image, 0)))
                  result.textBlocks.flatMap { it.lines }.flatMap { it.elements }.mapNotNull { item ->
                    item.boundingBox?.let { box ->
                      mapOf("text" to item.text, "x" to box.exactCenterX()/image.width, "y" to box.exactCenterY()/image.height)
                    }
                  }
                } finally { image.recycle() }
              }
            }
          }
        }
      } finally {
        reader.close()
        file.delete()
      }
    }
  }
}
