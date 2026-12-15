import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Background from "expo-background-task";
import * as Tasks from "expo-task-manager";
import { requireOptionalNativeModule } from "expo-modules-core";
import { SQLiteStorage } from "expo-sqlite/kv-store";
import { currentNotice, noticeKey } from "./app-data";
import { cacheStorage } from "@/cache/cache-storage";
import { extractTimetable, type Feed } from "@/engine/timetable";
import { feeds, nextSnapshot, type Snapshot } from "@/engine/timetable-sync";
import { installTimetable, serviceDate } from "@/engine/transit";
import { upstreamFetch } from "@/engine/runtime";

const timetables = new SQLiteStorage("KopiaTimetables.db");
const task = "kopia-local.gtfs-refresh.v1";
const reader = requireOptionalNativeModule<{
  rows: (uri: string, table: string, key: string, values: string[]) => Promise<string[]>;
}>("KopiaTransit");
const sources = {
  rail: { url: "https://download.gtfs.de/germany/rv_free/latest.zip", limit: 24000000 },
  bus: { url: "https://api.transitous.org/source-data/processed/de_VBN.gtfs.zip", limit: 150000000 },
};
const saved: Partial<Record<Feed, Snapshot>> = {};
const retryAt = { rail: 0, bus: 0 };
let active: Promise<boolean> | undefined;
let onChange: (() => void) | undefined;
const cacheKey = (feed: Feed) => task + "." + feed;

function restore() {
  for (const feed of feeds) {
    try {
      const raw = timetables.getItemSync(cacheKey(feed));
      if (!raw) continue;
      const snapshot = JSON.parse(raw) as Snapshot;
      if (
        snapshot.table?.trips?.length &&
        snapshot.table.calendars &&
        snapshot.downloaded &&
        snapshot.checked &&
        snapshot.downloaded !== saved[feed]?.downloaded
      ) {
        saved[feed] = snapshot;
        installTimetable(feed, snapshot.table, snapshot.downloaded);
        onChange?.();
      }
    } catch {
      /* The app always contains a starter timetable. */
    }
  }
}

function unmetered(state: NetInfoState) {
  return (
    (state.type === "wifi" || state.type === "ethernet") &&
    state.isConnected &&
    state.isInternetReachable !== false &&
    !state.details?.isConnectionExpensive
  );
}
async function refresh(feed: Feed) {
  if (!reader || Date.now() < retryAt[feed]) return;
  const native = reader;
  const { url, limit } = sources[feed];
  const previous = saved[feed];
  const now = Date.now(),
    today = serviceDate();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  const unsubscribe = NetInfo.addEventListener((state) => {
    if (state.type !== "unknown" && !unmetered(state)) controller.abort();
  });
  try {
    const next = await nextSnapshot(
      previous,
      feed,
      now,
      today,
      async () => {
        const response = await upstreamFetch(undefined, url, {
          method: "HEAD",
          signal: controller.signal,
          headers: { "Cache-Control": "no-cache" },
        });
        if (!response.ok || Number(response.headers.get("content-length")) > limit)
          throw new Error("Timetable unavailable");
        return response.headers.get("etag") || response.headers.get("last-modified") || "";
      },
      async () => {
        const file = new File(Paths.cache, "kopia-gtfs-" + feed + ".zip");
        try {
          await File.downloadFileAsync(url, file, {
            idempotent: true,
            signal: controller.signal,
            onProgress: ({ bytesWritten }) => {
              if (bytesWritten > limit) controller.abort();
            },
          });
          if (!file.size || file.size > limit) throw new Error("Invalid timetable size");
          return await extractTimetable(feed, (table, key, values) => native.rows(file.uri, table, key, values), today);
        } finally {
          if (file.exists) file.delete();
        }
      },
    );
    if (!next) return;
    await timetables.setItem(cacheKey(feed), JSON.stringify(next));
    saved[feed] = next;
    if (next.table !== previous?.table) {
      installTimetable(feed, next.table, next.downloaded);
      onChange?.();
    }
  } finally {
    clearTimeout(timeout);
    unsubscribe();
  }
}

async function run() {
  if (!reader || !(await NetInfo.fetch().then(unmetered))) return true;
  let ok = true;
  for (const feed of feeds) {
    try {
      if (!unmetered(await NetInfo.fetch())) break;
      await refresh(feed);
    } catch {
      retryAt[feed] = Date.now() + 60 * 60 * 1000;
      ok = false;
    }
  }
  return ok;
}
function sync() {
  if (!active)
    active = run()
      .catch(() => false)
      .finally(() => {
        active = undefined;
      });
  return active;
}
Tasks.defineTask(task, async () => {
  if ((await cacheStorage.getItem(noticeKey)) !== currentNotice) return Background.BackgroundTaskResult.Success;
  restore();
  return (await sync()) ? Background.BackgroundTaskResult.Success : Background.BackgroundTaskResult.Failed;
});

export async function clearTimetables() {
  if (await Tasks.isTaskRegisteredAsync(task)) await Background.unregisterTaskAsync(task);
  await timetables.clear();
  for (const feed of feeds) {
    const file = new File(Paths.cache, "kopia-gtfs-" + feed + ".zip");
    if (file.exists) file.delete();
  }
}

export function watchTimetables(changed: () => void) {
  onChange = changed;
  const check = () => {
    if (AppState.currentState === "active") {
      restore();
      void sync();
    }
  };
  const app = AppState.addEventListener("change", (state) => {
    if (state === "active") check();
  });
  const network = NetInfo.addEventListener((state) => {
    if (unmetered(state)) check();
  });
  const timer = setInterval(check, 3600000);
  check();
  void Background.registerTaskAsync(task, { minimumInterval: 12 * 60 }).catch(() => undefined);
  return () => {
    onChange = undefined;
    app.remove();
    network();
    clearInterval(timer);
  };
}
