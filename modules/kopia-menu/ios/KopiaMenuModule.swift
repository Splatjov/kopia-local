import ExpoModulesCore
import PDFKit
import Vision
import UIKit

public class KopiaMenuModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KopiaMenu")
    AsyncFunction("read") { (bytes: Data) -> [[[String: Any]]] in
      guard bytes.count <= 12_000_000, let doc = PDFDocument(data: bytes), !doc.isLocked else {
        throw NSError(domain: "KopiaMenu", code: 1)
      }
      return try (0..<min(doc.pageCount, 6)).map { index in
        try autoreleasepool {
          guard let page = doc.page(at: index) else { return [] }
          let words = wordsOnPage(page)
          if words.count >= 40 { return words }
          let rect = page.bounds(for: .mediaBox)
          guard rect.width > 0, rect.height > 0 else { return [] }
          let scale = 3000 / max(rect.width, rect.height)
          let format = UIGraphicsImageRendererFormat()
          format.scale = 1
          format.opaque = true
          let canvas = UIGraphicsImageRenderer(size: CGSize(width: rect.width*scale, height: rect.height*scale), format: format)
          let picture = canvas.image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: rect.width*scale, height: rect.height*scale))
            ctx.cgContext.translateBy(x: 0, y: rect.height * scale)
            ctx.cgContext.scaleBy(x: scale, y: -scale)
            page.draw(with: .mediaBox, to: ctx.cgContext)
          }
          guard let image = picture.cgImage else { return [] }
          let request = VNRecognizeTextRequest()
          request.recognitionLevel = .accurate
          request.recognitionLanguages = ["en-US", "de-DE"]
          request.usesLanguageCorrection = false
          request.minimumTextHeight = 0.003
          try VNImageRequestHandler(cgImage: image).perform([request])
          var output = [[String: Any]]()
          for observation in request.results ?? [] {
            guard let match = observation.topCandidates(1).first else { continue }
            for word in match.string.split(whereSeparator: { $0.isWhitespace }) {
              let box = (try? match.boundingBox(for: word.startIndex..<word.endIndex))?.boundingBox ?? observation.boundingBox
              output.append(["text": String(word), "x": box.midX, "y": 1-box.midY])
            }
          }
          return output
        }
      }
    }
  }
}

private func wordsOnPage(_ page: PDFPage) -> [[String: Any]] {
  let pageBox = page.bounds(for: .mediaBox)
  guard let string = page.string, pageBox.width > 0, pageBox.height > 0 else { return [] }
  var words = [[String: Any]]()
  for word in string.split(whereSeparator: { $0.isWhitespace }).prefix(3500) {
    let range = NSRange(word.startIndex..<word.endIndex, in: string)
    guard let bounds = page.selection(for: range)?.bounds(for: page), !bounds.isEmpty else { continue }
    words.append(["text": String(word), "x": (bounds.midX-pageBox.minX)/pageBox.width,
                  "y": (pageBox.maxY-bounds.midY)/pageBox.height])
  }
  return words
}
