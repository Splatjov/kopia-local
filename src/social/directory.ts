import type { CardDetails } from "./protocol";

// Only display fields belong here. Demo entries never become contacts.
export type CollectionProfile = CardDetails & { id: string; tile?: number };

function fold(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/@/gu, "");
}

export function indexFriends(cards: readonly CollectionProfile[]) {
  return cards
    .map((card) => ({
      card,
      search: fold(
        [card.name, card.year, card.college, card.major, card.instagram, card.telegram, card.linkedin].join(" "),
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.card.id.startsWith("demo:")) - Number(b.card.id.startsWith("demo:")) ||
        a.card.name.localeCompare(b.card.name),
    );
}

export function findFriends(
  index: ReturnType<typeof indexFriends>,
  query: string,
  onlyStars: boolean,
  stars: ReadonlySet<string>,
) {
  const terms = fold(query).trim().split(/\s+/u);
  return index
    .filter(({ card, search }) => (!onlyStars || stars.has(card.id)) && terms.every((word) => search.includes(word)))
    .map(({ card }) => card);
}

// A print mark, never an identifier for lookup or authentication. It survives reordering.
export function printNumber(id: string) {
  if (id.startsWith("demo:")) return String(Number(id.slice(5)) + 1).padStart(3, "0");
  let hash = 0;
  for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return hash.toString(36).toUpperCase().padStart(6, "0").slice(-6);
}
