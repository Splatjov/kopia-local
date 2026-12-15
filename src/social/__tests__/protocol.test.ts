import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import {
  encodePacket,
  decodePacket,
  PHOTO_LIMIT,
  createCard,
  createIdentity,
  fromBase64Url,
  nearbyTag,
  openEnvelope,
  sealEnvelope,
  toBase64Url,
  verifyCard,
} from "../protocol";

const random = (length: number) => new Uint8Array(randomBytes(length));

test("base64url round-trips every length", () => {
  for (let length = 0; length < 40; length += 1) {
    const bytes = random(length);
    assert.deepEqual(fromBase64Url(toBase64Url(bytes)), bytes);
  }
});

test("cards are signed and tampering is detected", () => {
  const alice = createIdentity(random);
  const card = createCard(alice, { name: "Alice", about: "CS 2027", accent: "violet" });
  assert.equal(verifyCard(card)?.name, "Alice");
  assert.equal(verifyCard({ ...card, name: "Mallory" }), null);
  assert.equal(verifyCard({ ...card, box: createIdentity(random).boxPublic }), null);
  assert.equal(nearbyTag(card.id).length, 8);
});

test("only the recipient can open an envelope, and only from the real sender", () => {
  const alice = createIdentity(random),
    bob = createIdentity(random),
    eve = createIdentity(random);
  const aliceCard = createCard(alice, { name: "Alice" }),
    bobCard = createCard(bob, { name: "Bob" }),
    eveCard = createCard(eve, { name: "Eve" });
  const envelope = sealEnvelope(alice, bobCard, "profile", { text: "Hi Bob 👋" }, random);
  const opened = openEnvelope<{ text: string }>(bob, aliceCard, envelope);
  assert.equal(opened.body.text, "Hi Bob 👋");
  assert.equal(opened.kind, "profile");
  assert.throws(() => openEnvelope(eve, aliceCard, envelope), /someone else/u);
  assert.throws(() => openEnvelope(bob, eveCard, envelope), /not from this contact/u);
  assert.throws(() => openEnvelope(bob, aliceCard, { ...envelope, s: envelope.s + 1 }), /signature/u);
  const tampered = fromBase64Url(envelope.c);
  tampered[0] = tampered[0]! ^ 1;
  assert.throws(() => openEnvelope(bob, aliceCard, { ...envelope, c: toBase64Url(tampered) }));
});

test("signed cards cover every profile field and reject remote photo links", () => {
  const owner = createIdentity(random);
  const details = {
    name: "Alex",
    major: "Computer Science",
    year: "2028",
    college: "Nordmetall",
    instagram: "alex",
    linkedin: "alex-s",
    telegram: "alex_s",
    photo: "/9j/AAAA",
  };
  const card = createCard(owner, details);
  assert.deepEqual(verifyCard(decodePacket(encodePacket({ card })).card), card);
  for (const key of Object.keys(details)) assert.equal(verifyCard({ ...card, [key]: "changed" }), null);
  assert.throws(() => createCard(owner, { ...details, photo: "https://example.com/image.jpg" }));
  assert.throws(() => createCard(owner, { ...details, telegram: "../../bad" }));
  const peer = createIdentity(random);
  const intro = createCard(owner, { name: "Alex" }, 1);
  const envelope = sealEnvelope(owner, createCard(peer, { name: "Peer" }), "profile", card, random, { card: intro });
  assert.ok(!JSON.stringify(envelope).includes(details.major));
  assert.deepEqual(openEnvelope(peer, intro, envelope).body, card);
});

test("a full photo and long international fields fit the Bluetooth frame budget", () => {
  const owner = createIdentity(random),
    peer = createIdentity(random);
  const name = "学".repeat(60);
  const photo = "/9j/" + "A".repeat(PHOTO_LIMIT - 4);
  const card = createCard(owner, {
    name,
    photo,
    year: name.slice(0, 16),
    major: name,
    college: name.slice(0, 40),
    instagram: "x".repeat(32),
    telegram: "y".repeat(32),
    linkedin: "z".repeat(64),
    about: "学".repeat(80),
    accent: "violet",
  });
  const intro = createCard(owner, { name: name.slice(0, 16) }, 1);
  const envelope = sealEnvelope(owner, createCard(peer, { name: "B" }), "profile", card, random, { card: intro });
  const encoded = encodePacket({ envelope });
  assert.ok(encoded.length <= 512 * 180);
  assert.deepEqual(verifyCard(openEnvelope(peer, intro, decodePacket(encoded).envelope!).body), card);
  assert.throws(() => createCard(owner, { name, photo: photo + "A" }));
});
