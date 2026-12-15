import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { withContact } from "../logic";
import { createCard, createIdentity } from "../protocol";
import { emptySocialState } from "../types";

const random = (length: number) => new Uint8Array(randomBytes(length));
const now = Date.parse("2026-12-14T12:00:00Z");

test("contacts keep the newest signed card", () => {
  const identity = createIdentity(random);
  const old = createCard(identity, { name: "Old name" }, now);
  const fresh = createCard(identity, { name: "New name" }, now + 1_000);
  let state = withContact(emptySocialState, fresh, "bump", now);
  state = withContact(state, old, "link", now + 5);
  assert.equal(state.contacts[identity.signPublic]?.card.name, "New name");
});
