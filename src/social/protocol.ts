import { xchacha20poly1305 } from "@noble/ciphers/chacha";
import { ed25519, x25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils";

/** Signed and encrypted Bluetooth profile exchange. */
export type RandomBytes = (length: number) => Uint8Array;

export type Identity = {
  signSecret: string;
  signPublic: string;
  boxSecret: string;
  boxPublic: string;
  createdAt: number;
};

// Leave space for signatures, JSON and two layers of base64 in 512 BLE frames of 180 bytes.
export const PHOTO_LIMIT = 48000;
const fields = { year: 16, major: 60, college: 40, instagram: 32, telegram: 32, linkedin: 64, photo: PHOTO_LIMIT };
/** Only these profile fields travel in a signed card. */
export type CardDetails = { name: string; about?: string; accent?: string } & Partial<
  Record<keyof typeof fields, string>
>;
const keys = Object.keys(fields) as (keyof typeof fields)[];
export function cardDetails(details: CardDetails): CardDetails {
  const result: CardDetails = { name: details.name.trim().slice(0, 60) || "KOPIA Local user" };
  for (const key of keys) {
    const value = details[key]?.trim();
    if (!value) continue;
    if (value.length > fields[key]) throw new Error("Please shorten " + key + ".");
    if (key === "photo" && !/^\/9j\/[A-Za-z0-9+/]+=*$/u.test(value)) throw new Error("Please choose another photo.");
    if (["instagram", "telegram", "linkedin"].includes(key) && !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/u.test(value))
      throw new Error("Use a username for " + key + ".");
    result[key] = value;
  }
  if (details.about?.trim()) result.about = details.about.trim().slice(0, 80);
  if (details.accent) result.accent = details.accent;
  return result;
}
export type ProfileCard = CardDetails & {
  v: 1;
  id: string;
  box: string;
  issuedAt: number;
  sig: string;
};

export type EnvelopeKind = "profile";
export type Envelope = {
  v: 1;
  k: EnvelopeKind;
  /** Sender's signing key. */
  f: string;
  /** Recipient's signing key. */
  t: string;
  /** Envelope id. */
  i: string;
  /** Sent at (ms). */
  s: number;
  n: string;
  c: string;
  g: string;
  /** Signed introduction used by Bump before the peer is known. */
  p?: ProfileCard;
};

export type Opened<T> = { kind: EnvelopeKind; from: string; to: string; id: string; sentAt: number; body: T };

// --- encoding ---------------------------------------------------------------

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function toBase64Url(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!,
      b = bytes[index + 1],
      c = bytes[index + 2];
    output += B64URL[a >> 2]! + B64URL[((a & 3) << 4) | ((b ?? 0) >> 4)]!;
    if (b !== undefined) output += B64URL[((b & 15) << 2) | ((c ?? 0) >> 6)]!;
    if (c !== undefined) output += B64URL[c & 63]!;
  }
  return output;
}

export function fromBase64Url(text: string): Uint8Array {
  const clean = text.replace(/=+$/u, "");
  const output = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0,
    bits = 0,
    index = 0;
  for (const character of clean) {
    const value = B64URL.indexOf(character);
    if (value < 0) throw new Error("Invalid encoding.");
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output[index++] = (buffer >> bits) & 255;
    }
  }
  return output.subarray(0, index);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function textBytes(value: string): Uint8Array {
  return encoder.encode(value);
}

export function fingerprint(signPublic: string): string {
  const hex = bytesToHex(sha256(fromBase64Url(signPublic)))
    .slice(0, 16)
    .toUpperCase();
  return hex.match(/.{4}/gu)!.join(" ");
}

/** A short tag a device advertises over Bluetooth so friends recognise it. */
export function nearbyTag(signPublic: string): string {
  return bytesToHex(sha256(utf8ToBytes(`kopia-local-tag:${signPublic}`))).slice(0, 8);
}

// --- identity and cards -------------------------------------------------------

export function createIdentity(random: RandomBytes, now = Date.now()): Identity {
  const signSecret = random(32);
  const boxSecret = random(32);
  return {
    signSecret: toBase64Url(signSecret),
    signPublic: toBase64Url(ed25519.getPublicKey(signSecret)),
    boxSecret: toBase64Url(boxSecret),
    boxPublic: toBase64Url(x25519.getPublicKey(boxSecret)),
    createdAt: now,
  };
}

function cardMessage(card: Omit<ProfileCard, "sig">): Uint8Array {
  return textBytes(
    JSON.stringify([
      "kopia-local-card-v1",
      card.id,
      card.box,
      card.name,
      card.about ?? "",
      card.accent ?? "",
      card.issuedAt,
      // Preserve the signature format for cards created by earlier releases.
      ...(keys.some((key) => card[key]) ? keys.map((key) => card[key] ?? "") : []),
    ]),
  );
}

export function createCard(identity: Identity, details: CardDetails, now = Date.now()): ProfileCard {
  const unsigned: Omit<ProfileCard, "sig"> = {
    v: 1,
    id: identity.signPublic,
    box: identity.boxPublic,
    ...cardDetails(details),
    issuedAt: now,
  };
  return { ...unsigned, sig: toBase64Url(ed25519.sign(cardMessage(unsigned), fromBase64Url(identity.signSecret))) };
}

export function verifyCard(value: unknown): ProfileCard | null {
  if (typeof value !== "object" || value === null) return null;
  const card = value as ProfileCard;
  if (card.v !== 1 || typeof card.id !== "string" || typeof card.box !== "string" || typeof card.sig !== "string")
    return null;
  if (typeof card.name !== "string" || !card.name.trim() || card.name.length > 60) return null;
  if (!Number.isSafeInteger(card.issuedAt) || card.issuedAt < 0 || card.issuedAt > Date.now() + 300000) return null;
  if (card.id.length !== 43 || card.box.length !== 43 || card.sig.length !== 86) return null;
  if (card.accent !== undefined && (typeof card.accent !== "string" || card.accent.length > 40)) return null;
  try {
    const sanitized = cardDetails(card);
    if (keys.some((key) => card[key] !== sanitized[key])) return null;
    const { sig, ...unsigned } = card;
    return ed25519.verify(fromBase64Url(sig), cardMessage(unsigned), fromBase64Url(card.id)) ? card : null;
  } catch {
    return null;
  }
}

// --- envelopes ----------------------------------------------------------------

function header(kind: EnvelopeKind, from: string, to: string, id: string, sentAt: number): Uint8Array {
  return textBytes(JSON.stringify(["kopia-local-envelope-v1", kind, from, to, id, sentAt]));
}

function sharedKey(identity: Identity, theirBoxPublic: string): Uint8Array {
  const secret = x25519.getSharedSecret(fromBase64Url(identity.boxSecret), fromBase64Url(theirBoxPublic));
  return hkdf(sha256, secret, undefined, "kopia-local envelope key v1", 32);
}

export function sealEnvelope<T>(
  identity: Identity,
  recipient: ProfileCard,
  kind: EnvelopeKind,
  body: T,
  random: RandomBytes,
  options: { card?: ProfileCard; now?: number } = {},
): Envelope {
  const sentAt = options.now ?? Date.now();
  const id = toBase64Url(random(12));
  const nonce = random(24);
  const aad = header(kind, identity.signPublic, recipient.id, id, sentAt);
  const ciphertext = xchacha20poly1305(sharedKey(identity, recipient.box), nonce, aad).encrypt(
    textBytes(JSON.stringify(body)),
  );
  const signature = ed25519.sign(concatBytes(aad, nonce, ciphertext), fromBase64Url(identity.signSecret));
  return {
    v: 1,
    k: kind,
    f: identity.signPublic,
    t: recipient.id,
    i: id,
    s: sentAt,
    n: toBase64Url(nonce),
    c: toBase64Url(ciphertext),
    g: toBase64Url(signature),
    ...(options.card ? { p: options.card } : {}),
  };
}

/** Verify who wrote an envelope and decrypt it. `sender` must be the card of `envelope.f`. */
export function openEnvelope<T>(identity: Identity, sender: ProfileCard, envelope: Envelope): Opened<T> {
  if (envelope.v !== 1) throw new Error("Unsupported message version.");
  if (envelope.t !== identity.signPublic) throw new Error("This message is for someone else.");
  if (envelope.f !== sender.id) throw new Error("This message is not from this contact.");
  const nonce = fromBase64Url(envelope.n);
  const ciphertext = fromBase64Url(envelope.c);
  const aad = header(envelope.k, envelope.f, envelope.t, envelope.i, envelope.s);
  if (!ed25519.verify(fromBase64Url(envelope.g), concatBytes(aad, nonce, ciphertext), fromBase64Url(sender.id)))
    throw new Error("The message signature is not valid.");
  const plaintext = xchacha20poly1305(sharedKey(identity, sender.box), nonce, aad).decrypt(ciphertext);
  return {
    kind: envelope.k,
    from: envelope.f,
    to: envelope.t,
    id: envelope.i,
    sentAt: envelope.s,
    body: JSON.parse(decoder.decode(plaintext)) as T,
  };
}

export function encodePacket(packet: { card: ProfileCard } | { envelope: Envelope }): string {
  return toBase64Url(textBytes(JSON.stringify(packet)));
}

export function decodePacket(text: string): { card?: ProfileCard; envelope?: Envelope } {
  return JSON.parse(decoder.decode(fromBase64Url(text))) as { card?: ProfileCard; envelope?: Envelope };
}
