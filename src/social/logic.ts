import type { ProfileCard } from "./protocol";
import type { Contact, SocialState } from "./types";
/** Keep the newest card a person has signed. */
export function withContact(state: SocialState, card: ProfileCard, via: Contact["via"], now = Date.now()): SocialState {
  const existing = state.contacts[card.id];
  if (existing && existing.card.issuedAt >= card.issuedAt) {
    return { ...state, contacts: { ...state.contacts, [card.id]: { ...existing, lastSeenAt: now } } };
  }
  return {
    ...state,
    contacts: {
      ...state.contacts,
      [card.id]: { card, addedAt: existing?.addedAt ?? now, via: existing?.via ?? via, lastSeenAt: now },
    },
  };
}
