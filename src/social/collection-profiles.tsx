import { Image, useImage, type ImageRef } from "expo-image";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { Image as NativeImage, Platform, View } from "react-native";
import { cacheStorage } from "@/cache/cache-storage";
import type { CollectionProfile } from "./directory";
export type { CollectionProfile } from "./directory";
const samples: CollectionProfile[] =
  process.env.EXPO_PUBLIC_DEMO_FRIENDS === "1" ? require("./demo-friends").samples : [];
const hiddenKey = "kopia-local.hidden-demo-friends.v1";
export function useDemoFriends() {
  const [friends, setFriends] = useState<CollectionProfile[]>([]);
  useEffect(() => {
    if (!samples.length) return;
    let active = true;
    void cacheStorage
      .getItem(hiddenKey)
      .then((raw) => {
        const ids: unknown = JSON.parse(raw ?? "[]");
        const hidden = new Set(Array.isArray(ids) ? ids : []);
        if (active) setFriends(samples.filter((card) => !hidden.has(card.id)));
      })
      .catch(() => {
        if (active) setFriends(samples);
      });
    return () => {
      active = false;
    };
  }, []);
  const hideDemo = useCallback(
    (id?: string) => {
      const next = id ? friends.filter((card) => card.id !== id) : [];
      const hidden = samples.filter((card) => !next.includes(card)).map((card) => card.id);
      setFriends(next);
      void cacheStorage.setItem(hiddenKey, JSON.stringify(hidden)).catch(() => undefined);
    },
    [friends],
  );
  return { friends, hideDemo };
}

// Keep the sheet out of builds without demo profiles.
const sheetAsset = process.env.EXPO_PUBLIC_DEMO_FRIENDS === "1" ? require("../../assets/images/demo-friends.png") : "";
// Native avatars and card portraits share one decoded image.
const Sheet = createContext<ImageRef | null>(null);
function LoadedSheet({ children }: { children: ReactNode }) {
  const source = useImage(sheetAsset, { maxWidth: 1254 });
  return <Sheet.Provider value={source}>{children}</Sheet.Provider>;
}
export function PortraitSheet({ children }: { children: ReactNode }) {
  return samples.length && Platform.OS !== "web" ? <LoadedSheet>{children}</LoadedSheet> : children;
}
// Slightly overscan each tile to keep adjacent portraits outside the clip.
export function DemoPortrait({ tile, size }: { tile: number; size: number }) {
  const source = use(Sheet);
  const span = size * 1.04;
  const crop = {
    width: span * 5,
    height: span * 5,
    left: -(tile % 5) * span - size * 0.02,
    top: -Math.floor(tile / 5) * span - size * 0.02,
  };
  return (
    <View style={{ width: size, height: size, overflow: "hidden", borderRadius: size <= 48 ? size : 0 }}>
      {/* RN Web keeps off-centre crops visible after a long, virtualized scroll. */}
      {Platform.OS === "web" ? (
        <NativeImage source={sheetAsset} style={crop} />
      ) : (
        <Image source={source} style={crop} />
      )}
    </View>
  );
}
