import { load } from "cheerio/slim";
import type { CheerioAPI } from "cheerio/slim";
import type { Document } from "domhandler";
import { parse, parseFragment } from "parse5";
import { adapter } from "parse5-htmlparser2-tree-adapter";

/**
 * Parse a page the way a browser does (parse5: implied `<body>` and `<tbody>`,
 * repaired nesting), then query it with Cheerio. Cheerio's full entry point
 * also pulls in Node-only networking code, which the on-device engine avoids.
 */
export function loadDocument(html: string): CheerioAPI {
  const document = parse(html, {
    treeAdapter: adapter,
    scriptingEnabled: true,
  }) as unknown as Document;
  return load(document);
}

/** Parse an HTML fragment (no implied document), as `cheerio.load(html, {}, false)` does. */
export function loadFragment(html: string): CheerioAPI {
  const fragment = parseFragment(html, {
    treeAdapter: adapter,
    scriptingEnabled: true,
  }) as unknown as Document;
  return load(fragment, {}, false);
}
