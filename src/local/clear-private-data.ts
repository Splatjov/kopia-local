import { Platform } from "react-native";
import { sessionStorage } from "@/auth/session-storage";
import { defaultThemePreference } from "@/theme/preferences";
import { applyTheme } from "@/theme/tokens";
import { clearWalletSession } from "@/wallet/session-storage";
import { vaultKeys } from "./app-data";
import { clearTimetables } from "./timetable-sync";
import { vault } from "./vault";

const retiredSessions = ["campusplus.secanda.session.v1", "campusplus.secanda.owner.v1"];

// Runs at startup before any account providers, background sync or queries mount.
// Keep the reset local. Leave remote permissions and system calendar events intact.
export async function clearPrivateData() {
  await Promise.all([
    sessionStorage.clear(),
    sessionStorage.clearUser(),
    sessionStorage.clearRetiredAccountData(),
    sessionStorage.writeGuestMode(false),
    clearWalletSession(),
    ...Object.values(vaultKeys).map((key) => vault.clear(key)),
  ]);
  applyTheme(defaultThemePreference);

  if (Platform.OS === "web") {
    for (const key of retiredSessions) window.sessionStorage.removeItem(key);
    return;
  }
  const SecureStore = require("expo-secure-store") as typeof import("expo-secure-store");
  const { Directory, File, Paths } = require("expo-file-system") as typeof import("expo-file-system");
  const { Image } = require("expo-image") as typeof import("expo-image");
  const { resetWidgets } = require("@/widgets/sync-provider") as typeof import("@/widgets/sync-provider");

  for (const key of retiredSessions) await SecureStore.deleteItemAsync(key);
  for (const item of Paths.document.list()) {
    if (
      item instanceof File &&
      (item.name.startsWith("campusplus-photo-") ||
        item.name === "schedule-export-state.json" ||
        item.name === "widget-data.v1.json")
    ) {
      item.delete();
    }
  }
  for (const name of ["ImagePicker", "ImageManipulator"]) {
    const directory = new Directory(Paths.cache, name);
    if (directory.exists) directory.delete();
  }
  await Promise.all([clearTimetables(), resetWidgets(), Image.clearDiskCache(), Image.clearMemoryCache()]);
}
