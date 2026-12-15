import { requireOptionalNativeModule } from "expo-modules-core";
import { installMenuReader, type PdfWord } from "@/engine/dining";
import { fetch as expoFetch } from "expo/fetch";
import { setTransport } from "@/engine/runtime";

/**
 * Requests go straight from this device to the university services. Cookies
 * are kept in the engine's own jar (saved in the device keychain) rather than
 * in the system cookie store, so signing out removes them completely.
 */
export function installTransport(): void {
  const menu = requireOptionalNativeModule<{ read(bytes: Uint8Array): Promise<PdfWord[][]> }>("KopiaMenu");
  if (menu) installMenuReader((bytes) => menu.read(bytes));
  setTransport(((input: string | URL | Request, init?: RequestInit) =>
    expoFetch(String(input instanceof Request ? input.url : input), {
      ...(init as object),
      credentials: "omit",
    } as never)) as unknown as typeof globalThis.fetch);
}
