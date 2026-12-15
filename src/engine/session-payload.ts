import type { SerializedCookieJar } from "tough-cookie";

/** A CampusNet browser session: its cookie jar and the portal page it started from. */
export type SessionPayload = {
  cookieJar: SerializedCookieJar;
  rootUrl: string;
  issuedAt: number;
  username?: string;
};

/** A Moodle browser session, signed in with the same university account. */
export type MoodleSessionPayload = {
  cookieJar: SerializedCookieJar;
  issuedAt: number;
  username: string;
};
