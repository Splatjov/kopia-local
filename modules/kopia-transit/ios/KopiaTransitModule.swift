import ExpoModulesCore
import Foundation

public class KopiaTransitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KopiaTransit")
    AsyncFunction("rows") { (uri: String, table: String, key: String, values: [String]) -> [String] in
      guard let url = URL(string: uri), url.isFileURL,
        let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
        url.resolvingSymlinksInPath().path.hasPrefix(cache.resolvingSymlinksInPath().path + "/")
      else { throw GTFSFailure.invalid }
      return try GTFSRows.select(url, table, key, values)
    }
  }
}
