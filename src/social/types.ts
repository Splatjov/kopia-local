import type { CardDetails, ProfileCard } from "./protocol";

export type Contact = {
  card: ProfileCard;
  addedAt: number;
  via: "bump" | "link";
  lastSeenAt?: number;
};

export type SocialState = {
  profile?: CardDetails;
  contacts: Record<string, Contact>;
};

export const emptySocialState: SocialState = {
  contacts: {},
};
