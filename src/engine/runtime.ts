import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

/**
 * Platform seams for the on-device engine. The engine talks to the official
 * university services directly from this device; nothing here is specific to
 * React Native, so the same modules also run under Node for tests.
 */
export type Fetcher = typeof globalThis.fetch;

let transport: Fetcher = (input, init) => globalThis.fetch(input, init);

/**
 * Replace the HTTP transport. On iOS and Android the app installs a transport
 * that keeps cookies out of the system cookie store, so every session lives in
 * the engine's own jar and can be cleared completely on sign-out.
 */
export function setTransport(fetcher: Fetcher): void {
  transport = fetcher;
}

/** The transport currently in use. Read it at call time, not at import time. */
export function currentTransport(): Fetcher {
  return (input, init) => transport(input, normalizeInit(init));
}

function normalizeInit(init: RequestInit | undefined): RequestInit | undefined {
  if (!init?.body || !(init.body instanceof URLSearchParams)) return init;
  return { ...init, body: init.body.toString() };
}

/** Fetch through the given (cookie-aware) fetcher, or the current transport. */
export async function upstreamFetch(
  fetcher: Fetcher | undefined,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const response = await (fetcher ?? currentTransport())(url, normalizeInit(init));
  // Session handling compares the address each page was served from. Some
  // native fetch implementations leave `url` empty for unredirected responses.
  if (!response.url) {
    try {
      Object.defineProperty(response, "url", {
        value: url,
        configurable: true,
      });
    } catch {
      /* a frozen response keeps its own value */
    }
  }
  return response;
}

export function sha256Hex(value: string | Uint8Array): string {
  return bytesToHex(sha256(typeof value === "string" ? utf8ToBytes(value) : value));
}

export function utf8Length(value: string): number {
  return utf8ToBytes(value).length;
}

export function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

/** `AbortSignal.timeout`, which not every JavaScript runtime provides. */
export function timeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(abortError()), ms);
  return controller.signal;
}

/** `AbortSignal.any`, which not every JavaScript runtime provides. */
export function anySignal(signals: Array<AbortSignal | undefined>): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (!signal) continue;
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), {
      once: true,
    });
  }
  return controller.signal;
}

/** Decode UTF-8 or BOM-marked UTF-16 without relying on a full TextDecoder. */
export function decodeText(bytes: Uint8Array): string {
  const littleEndian = bytes[0] === 0xff && bytes[1] === 0xfe;
  const bigEndian = bytes[0] === 0xfe && bytes[1] === 0xff;
  if (!littleEndian && !bigEndian) return new TextDecoder("utf-8").decode(bytes);
  const units: number[] = [];
  for (let index = 2; index + 1 < bytes.length; index += 2) {
    units.push(littleEndian ? bytes[index]! | (bytes[index + 1]! << 8) : (bytes[index]! << 8) | bytes[index + 1]!);
  }
  let output = "";
  for (let start = 0; start < units.length; start += 8_192) {
    output += String.fromCharCode(...units.slice(start, start + 8_192));
  }
  return output;
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!,
      b = bytes[index + 1],
      c = bytes[index + 2];
    output += BASE64[a >> 2];
    output += BASE64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    output += b === undefined ? "=" : BASE64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    output += c === undefined ? "=" : BASE64[c & 63];
  }
  return output;
}

export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    const cancel = () => {
      clearTimeout(timeout);
      reject(abortError());
    };
    signal?.addEventListener("abort", cancel, { once: true });
  });
}
