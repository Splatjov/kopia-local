import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

export type NearbyPeer = { id: string; tag: string; rssi: number };
export type NearbyMessage = { from: string; data: string };
export type NearbyState = "poweredOn" | "poweredOff" | "unauthorized" | "unsupported" | "unknown" | "stopped";

type NativeNearby = {
  isSupported(): boolean;
  state(): NearbyState;
  start(tag: string, profile: string): Promise<void>;
  stop(): void;
  send(peerId: string, data: string): Promise<boolean>;
  readProfile(peerId: string): Promise<string>;
  addListener(event: "onPeer", listener: (peer: NearbyPeer) => void): EventSubscription;
  addListener(event: "onReceive", listener: (message: NearbyMessage) => void): EventSubscription;
  addListener(event: "onState", listener: (state: { state: NearbyState }) => void): EventSubscription;
};

const native = requireOptionalNativeModule<NativeNearby>("KopiaNearby");

/** Phone-to-phone Bluetooth LE. Absent on web and on builds without the native module. */
export const Nearby = {
  available: Boolean(native?.isSupported()),
  state: (): NearbyState => native?.state() ?? "unsupported",
  start: (tag: string, profile: string) => native?.start(tag, profile) ?? Promise.resolve(),
  stop: () => native?.stop(),
  send: (peerId: string, data: string) =>
    native ? native.send(peerId, data) : Promise.reject(new Error("Bluetooth is not available.")),
  readProfile: (peerId: string) =>
    native ? native.readProfile(peerId) : Promise.reject(new Error("Bluetooth is not available.")),
  onPeer: (listener: (peer: NearbyPeer) => void) => native?.addListener("onPeer", listener),
  onReceive: (listener: (message: NearbyMessage) => void) => native?.addListener("onReceive", listener),
  onState: (listener: (state: { state: NearbyState }) => void) => native?.addListener("onState", listener),
};
