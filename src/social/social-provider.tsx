import * as ExpoCrypto from "expo-crypto";
import { Nearby, type NearbyPeer, type NearbyState } from "kopia-nearby";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "expo-router";
import { Alert, AppState, PermissionsAndroid, Platform } from "react-native";
import { cacheStorage } from "@/cache/cache-storage";
import { bumpKey, vaultKeys } from "@/local/app-data";
import { vault } from "@/local/vault";
import { useProfile } from "@/profile/profile-provider";
import { useTheme } from "@/theme/tokens";
import { withContact } from "./logic";
import {
  cardDetails,
  type CardDetails,
  createCard,
  createIdentity,
  encodePacket,
  decodePacket,
  nearbyTag,
  openEnvelope,
  sealEnvelope,
  verifyCard,
  type Envelope,
  type Identity,
  type ProfileCard,
} from "./protocol";
import { emptySocialState, type SocialState, type Contact } from "./types";

const IDENTITY_KEY = vaultKeys.identity;
const PORTRAIT_KEY = "kopia-local.portrait.v1";
const STATE_KEY = "kopia-local.social.v1";
const random = (length: number) => ExpoCrypto.getRandomBytes(length);

export type NearbyPeerSeen = NearbyPeer & { seenAt: number; contactId?: string };

type SocialContextValue = {
  ready: boolean;
  loadFailed: boolean;
  retryLoad: () => void;
  myCard: ProfileCard | null;
  portrait?: string;
  saveProfile: (details: CardDetails, portrait?: string) => Promise<void>;
  state: SocialState;
  contacts: Contact[];
  nearbyState: NearbyState;
  nearbyPeers: NearbyPeerSeen[];
  allowBump: boolean;
  savingBump: boolean;
  changeBump: (enabled: boolean) => Promise<void>;
  setBumpOpen: (open: boolean) => void;
  bump: (peer: NearbyPeerSeen) => Promise<ProfileCard>;
  removeContact: (contactId: string) => void;
};

const SocialContext = createContext<SocialContextValue | null>(null);

export function useSocial() {
  const value = use(SocialContext);
  if (!value) throw new Error("useSocial must be used inside SocialProvider.");
  return value;
}

async function loadIdentity(): Promise<Identity> {
  const saved = await vault.read<Identity>(IDENTITY_KEY);
  if (saved?.signSecret && saved.boxSecret) return saved;
  const identity = createIdentity(random);
  await vault.write(IDENTITY_KEY, identity);
  return identity;
}

async function askBluetoothPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const version = typeof Platform.Version === "number" ? Platform.Version : Number(Platform.Version);
  const wanted =
    version >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((permission) => result[permission] === PermissionsAndroid.RESULTS.GRANTED);
}

export function SocialProvider({ children }: { children: ReactNode }) {
  const { activeTheme } = useTheme();

  const { displayName, ready: profileReady } = useProfile();
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [state, setState] = useState<SocialState>(emptySocialState);
  const [portrait, setPortrait] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryLoad = useCallback(() => {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  const [allowBump, setAllowBump] = useState(false);
  const [savingBump, setSavingBump] = useState(false);
  const [bumpOpen, setBumpOpen] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [nearbyState, setNearbyState] = useState<NearbyState>("stopped");
  const [nearbyPeers, setNearbyPeers] = useState<NearbyPeerSeen[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Every change goes through here, so the saved copy always matches what is shown.
  const update = useCallback((change: (current: SocialState) => SocialState) => {
    const next = change(stateRef.current);
    if (next === stateRef.current) return next;
    stateRef.current = next;
    setState(next);
    void cacheStorage.setItem(STATE_KEY, JSON.stringify(next)).catch(() => undefined);
    return next;
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [savedIdentity, raw, original, preference] = await Promise.all([
        loadIdentity(),
        cacheStorage.getItem(STATE_KEY),
        cacheStorage.getItem(PORTRAIT_KEY).catch(() => null),
        cacheStorage.getItem(bumpKey),
      ]);
      if (!active) return;
      const restored = JSON.parse(raw ?? "null") as SocialState | null;
      const saved: SocialState = {
        contacts: restored?.contacts ?? {},
        profile: restored?.profile,
      };
      if (raw && /"(messages|grants|outbox|requests)":/.test(raw))
        await cacheStorage.setItem(STATE_KEY, JSON.stringify(saved)).catch(() => undefined);
      if (!active) return;
      if (original && saved.profile?.photo) {
        try {
          const image = JSON.parse(original);
          if (image.preview === saved.profile.photo && typeof image.jpeg === "string") setPortrait(image.jpeg);
        } catch {
          /* The signed preview is still available. */
        }
      }
      stateRef.current = saved;
      setState(saved);
      setAllowBump(preference === "on");
      setIdentity(savedIdentity);
      setLoaded(true);
    })().catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => setForeground(next === "active"));
    return () => subscription.remove();
  }, []);

  const path = usePathname();
  const bumpRequested = loaded && allowBump && bumpOpen && path === "/bump" && Nearby.available;
  // Android can temporarily background the app for the permission dialog.
  // Request once per visit and only advertise with the app in the foreground.
  const permission = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    if (!bumpRequested) permission.current = null;
  }, [bumpRequested]);
  const exchanging = bumpRequested && foreground;
  // A read exposes a small introduction. Only save the encrypted card from
  // the peer selected by this phone. It may arrive before our write finishes.
  const inbound = useRef(new Map<string, ProfileCard>());
  const waiting = useRef<{ id: string; finish: (card: ProfileCard | null) => void } | null>(null);
  const exchangeActive = useRef(false);
  useEffect(() => {
    const received = inbound.current;
    exchangeActive.current = exchanging;
    return () => {
      exchangeActive.current = false;
      waiting.current?.finish(null);
      received.clear();
    };
  }, [exchanging]);
  const saveProfile = useCallback(
    async (details: CardDetails, jpeg?: string) => {
      const profile = cardDetails(details);
      if (profile.photo !== stateRef.current.profile?.photo || jpeg !== portrait) {
        if (profile.photo && jpeg)
          await cacheStorage.setItem(PORTRAIT_KEY, JSON.stringify({ preview: profile.photo, jpeg }));
        else await cacheStorage.removeItem(PORTRAIT_KEY);
        setPortrait(jpeg);
      }
      update((current) => ({ ...current, profile }));
    },
    [portrait, update],
  );
  const myName = profileReady && displayName && displayName !== "Guest" ? displayName : "KOPIA Local user";
  const myCard = useMemo(
    () => (identity ? createCard(identity, { name: myName, ...state.profile, accent: activeTheme.accent }) : null),
    [identity, myName, state.profile, activeTheme.accent],
  );

  const intro = useMemo(
    () =>
      identity && myCard ? createCard(identity, { name: Array.from(myCard.name).slice(0, 16).join("") }, 1) : null,
    [identity, myCard],
  );
  const tags = useMemo(() => {
    const map = new Map<string, string>();
    for (const id of Object.keys(state.contacts)) map.set(nearbyTag(id), id);
    return map;
  }, [state.contacts]);

  const receiveEnvelope = useCallback(
    async (envelope: Envelope) => {
      if (!identity) throw new Error("KOPIA Local is still starting.");
      if (envelope.k !== "profile") throw new Error("Unsupported exchange.");
      const known = stateRef.current.contacts[envelope.f]?.card;
      const attached = envelope.k === "profile" && envelope.p ? verifyCard(envelope.p) : null;
      const sender = known ?? (attached?.id === envelope.f ? attached : null);
      if (!sender) throw new Error("This sender is unknown.");
      const opened = openEnvelope<unknown>(identity, sender, envelope);
      if (opened.kind === "profile") {
        const profile = verifyCard(opened.body);
        if (!exchanging || !profile || profile.id !== sender.id) throw new Error("Open Bump to exchange profiles.");
        if (!exchangeActive.current || Math.abs(opened.sentAt - Date.now()) > 60000)
          throw new Error("Please try Bump again.");
        if (waiting.current?.id === profile.id) waiting.current.finish(profile);
        else if (inbound.current.size < 12) inbound.current.set(profile.id, profile);
        return profile.name;
      }
    },
    [identity, exchanging],
  );
  const ready = loaded && Boolean(myCard);
  // --- Bluetooth ------------------------------------------------------------------

  const changeBump = useCallback(
    async (enabled: boolean) => {
      if (!loaded || savingBump) return;
      setSavingBump(true);
      if (!enabled) setAllowBump(false);
      try {
        await cacheStorage.setItem(bumpKey, enabled ? "on" : "off");
        setAllowBump(enabled);
      } catch {
        Alert.alert("Couldn’t save Bump settings", "Bump is off for this session. Try saving again before restarting.");
        setAllowBump(false);
      } finally {
        setSavingBump(false);
      }
    },
    [loaded, savingBump],
  );

  // Bluetooth restarts only when it turns on or off or the profile changes; the
  // handlers below always see the latest contacts and state through these refs.
  const handlers = useRef({ tags, receiveEnvelope });
  handlers.current = { tags, receiveEnvelope };
  const profilePacket = intro && exchanging ? encodePacket({ card: intro }) : null;
  const myTag = myCard ? nearbyTag(myCard.id) : null;
  useEffect(() => {
    if (!profilePacket || !myTag) return;
    let active = true;
    const peerSub = Nearby.onPeer((peer) => {
      const contactId = handlers.current.tags.get(peer.tag);
      setNearbyPeers((current) =>
        [{ ...peer, contactId, seenAt: Date.now() }, ...current.filter((item) => item.id !== peer.id)]
          .filter((item) => Date.now() - item.seenAt < 15_000)
          .slice(0, 20),
      );
    });
    const receiveSub = Nearby.onReceive((message) => {
      try {
        const { envelope } = decodePacket(message.data);
        if (envelope) void handlers.current.receiveEnvelope(envelope).catch(() => undefined);
      } catch {
        /* Ignore incomplete Bluetooth frames. */
      }
    });
    const stateSub = Nearby.onState(({ state: next }) => setNearbyState(next));
    permission.current ??= askBluetoothPermission();
    void permission.current
      .then(async (granted) => {
        if (!active) return;
        if (!granted) return setNearbyState("unauthorized");
        await Nearby.start(myTag, profilePacket);
        if (active) setNearbyState(Nearby.state());
        else if (!exchangeActive.current) Nearby.stop();
      })
      .catch(() => {
        if (active) setNearbyState("unsupported");
      });
    return () => {
      active = false;
      setNearbyPeers([]);
      peerSub?.remove();
      receiveSub?.remove();
      stateSub?.remove();
      Nearby.stop();
      setNearbyState("stopped");
    };
  }, [myTag, profilePacket]);

  const bump = useCallback(
    async (peer: NearbyPeerSeen) => {
      if (!myCard || !intro || !identity || !exchanging) throw new Error("Open Bump on both phones.");
      const text = await Nearby.readProfile(peer.id);
      let card: ProfileCard | null = null;
      try {
        card = verifyCard(decodePacket(text).card);
      } catch {
        /* Peer has closed Bump. */
      }
      if (!card || card.id === myCard.id || nearbyTag(card.id) !== peer.tag)
        throw new Error("Open Bump on both phones and try again.");
      if (!exchangeActive.current) throw new Error("Bump closed.");
      const envelope = sealEnvelope(identity, card, "profile", myCard, random, { card: intro });
      await Nearby.send(peer.id, encodePacket({ envelope }));
      if (!exchangeActive.current) throw new Error("Bump closed.");
      const received =
        inbound.current.get(card.id) ??
        (await new Promise<ProfileCard | null>((resolve) => {
          const finish = (value: ProfileCard | null) => {
            clearTimeout(timer);
            waiting.current = null;
            resolve(value);
          };
          const timer = setTimeout(() => finish(null), 45000);
          waiting.current = { id: card.id, finish };
        }));
      if (!exchangeActive.current) throw new Error("Bump closed.");
      if (!received) throw new Error("No card received. Keep Bump open on both phones and try again.");
      inbound.current.delete(card.id);
      update((current) => withContact(current, received, "bump"));
      return received;
    },
    [exchanging, identity, intro, myCard, update],
  );

  // --- actions ---------------------------------------------------------------------

  const removeContact = useCallback(
    (contactId: string) =>
      update((current) => {
        const contacts = { ...current.contacts };
        delete contacts[contactId];
        return {
          ...current,
          contacts,
        };
      }),
    [update],
  );

  const contacts = useMemo(
    () => Object.values(state.contacts).sort((a, b) => a.card.name.localeCompare(b.card.name)),
    [state.contacts],
  );

  const value = useMemo<SocialContextValue>(
    () => ({
      ready,
      loadFailed,
      retryLoad,
      myCard,
      portrait,
      saveProfile,
      state,
      contacts,
      nearbyState,
      nearbyPeers,
      allowBump,
      savingBump,
      changeBump,
      setBumpOpen,
      bump,
      removeContact,
    }),
    [
      bump,
      contacts,
      allowBump,
      savingBump,
      changeBump,
      setBumpOpen,
      myCard,
      portrait,
      saveProfile,
      nearbyPeers,
      nearbyState,
      ready,
      loadFailed,
      retryLoad,
      removeContact,
      state,
    ],
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}
