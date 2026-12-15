import { campusNetAvailability } from "./campusnet-availability";
import { ApiError } from "./errors";
import { academicCalendar } from "@/engine/academic-calendar";
import { diningMenu } from "@/engine/dining";
import { CampusNetError } from "@/engine/errors";
import { transitBoard } from "@/engine/transit";
import { DEVICE_SESSION, signInOnDevice, signOutOnDevice, withCampusNet, withMoodle } from "@/local/campus-account";
import type {
  AcademicCalendar,
  AcademicResults,
  CampusNetUser,
  Course,
  DiningMenu,
  Homework,
  ScheduleEvent,
  SessionEnvelope,
  TransitBoard,
} from "@/api/types";

export { ApiError } from "./errors";

/** Convert an engine failure into the error shape every screen already understands. */
function asApiError(error: unknown, signal?: AbortSignal): unknown {
  if (signal?.aborted) return error;
  if (error instanceof ApiError) return error;
  if (error instanceof CampusNetError) {
    const message =
      error.code === "CAMPUSNET_PAGE_CHANGED"
        ? "CampusNet returned an incomplete page. Pull to refresh; if it keeps happening, sign in again."
        : error.message;
    return new ApiError(message, error.status, error.code);
  }
  if (error instanceof Error && error.name === "AbortError") {
    return new ApiError("The request took too long. Check your connection and try again.", 0, "NETWORK_TIMEOUT");
  }
  if (error instanceof TypeError) {
    return new ApiError(
      "KOPIA Local cannot reach the network right now. Check your Wi-Fi or mobile data and try again.",
      0,
      "NETWORK_ERROR",
    );
  }
  return new ApiError(error instanceof Error ? error.message : "Something went wrong.", 502, "LOCAL_ERROR");
}

async function run<T>(operation: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new ApiError("The request was cancelled.", 0, "CANCELLED");
  try {
    return await operation();
  } catch (error) {
    throw asApiError(error, signal);
  }
}

/** CampusNet reads also feed the outage tracker, so saved data is shown instead of repeated failures. */
async function academic<T>(read: () => Promise<T>, availabilityProbe = false, signal?: AbortSignal): Promise<T> {
  const attempt = campusNetAvailability.begin(availabilityProbe);
  if (attempt === null)
    throw new ApiError(
      "CampusNet is temporarily unavailable. Saved data remains available.",
      503,
      "CAMPUSNET_UNAVAILABLE",
    );
  try {
    const result = await run(read, signal);
    campusNetAvailability.success(attempt);
    return result;
  } catch (error) {
    if (!signal?.aborted) campusNetAvailability.failure(attempt, error);
    throw error;
  }
}

function envelope<T>(data: T): SessionEnvelope<T> {
  return { data, sessionToken: DEVICE_SESSION };
}

function isoRange(from: Date, to: Date) {
  return { from: from.toISOString(), to: to.toISOString() };
}

export const campusNetApi = {
  async login(username: string, password: string) {
    const user = await run(() => signInOnDevice(username.trim(), password));
    return envelope<{ user: CampusNetUser }>({ user });
  },

  logout(_sessionToken: string) {
    return signOutOnDevice();
  },

  async me(_sessionToken: string, availabilityProbe = false, signal?: AbortSignal) {
    const user = await academic(
      () =>
        withCampusNet(async (client, account) => ({
          ...client.user(),
          username: account.username,
        })),
      availabilityProbe,
      signal,
    );
    return envelope<CampusNetUser>(user);
  },

  async schedule(_sessionToken: string, from: Date, to: Date, signal?: AbortSignal) {
    const range = isoRange(from, to);
    const data = await academic(() => withCampusNet((client) => client.schedule(range.from, range.to)), false, signal);
    return envelope<ScheduleEvent[]>(data);
  },

  async courses(_sessionToken: string, signal?: AbortSignal) {
    return envelope<Course[]>(await academic(() => withCampusNet((client) => client.courses()), false, signal));
  },

  async results(_sessionToken: string, studyId?: string, signal?: AbortSignal) {
    return envelope<AcademicResults>(
      await academic(() => withCampusNet((client) => client.results(studyId)), false, signal),
    );
  },

  async homeworkMoodle(_sessionToken: string, from: Date, to: Date, signal?: AbortSignal) {
    const range = isoRange(from, to);
    return envelope<Homework[]>(await run(() => withMoodle((client) => client.homework(range.from, range.to)), signal));
  },

  async academicCalendar() {
    return { data: (await run(() => academicCalendar())) as AcademicCalendar };
  },

  async transit() {
    return { data: (await run(() => transitBoard("all"))) as TransitBoard };
  },

  dining(force?: boolean) {
    return diningMenu(force).then((data: DiningMenu) => ({ data }));
  },
};
