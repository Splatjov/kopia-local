import { checkCoverage, type Feed, type Timetable } from "./timetable";

export const feeds = ["rail", "bus"] as const;
export type Snapshot = { table: Timetable; version: string; checked: number; downloaded: number };
export const DAY = 86400000;

// Each provider can be updated independently. Do not mark the new version as
// installed until all the rows and dates are checked and committed together.
export async function nextSnapshot(
  previous: Snapshot | undefined,
  feed: Feed,
  now: number,
  today: string,
  version: () => Promise<string>,
  read: () => Promise<Timetable>,
): Promise<Snapshot | undefined> {
  if (previous && previous.checked <= now && now - previous.checked < 7 * DAY) {
    try {
      checkCoverage(previous.table, feed, today);
      return undefined;
    } catch {
      if (now - previous.checked < DAY) return undefined;
    }
  }
  const tag = await version();
  if (tag && previous?.version === tag) return { ...previous, checked: now };
  const table = await read();
  checkCoverage(table, feed, today);
  return { table, version: tag, checked: now, downloaded: now };
}
