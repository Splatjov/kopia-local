import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { cacheStorage } from "@/cache/cache-storage";

const KEY = "kopia-local.starred-friends.v1";

// Keep local preferences off the signed cards. Serialize small writes in tap order.
export function useStars() {
  const [stars, setStars] = useState<ReadonlySet<string>>(new Set());
  const current = useRef(new Set<string>());
  const queue = useRef(Promise.resolve());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void cacheStorage
      .getItem(KEY)
      .then((raw) => {
        if (!active) return;
        const parsed: unknown = JSON.parse(raw ?? "[]");
        if (Array.isArray(parsed)) {
          current.current = new Set(parsed.filter((id) => typeof id === "string"));
          setStars(current.current);
        }
      })
      .catch(() => {
        if (active) Alert.alert("Couldn’t load favourites", "Your friend cards are still available.");
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const save = useCallback((next: Set<string>) => {
    current.current = next;
    setStars(next);
    queue.current = queue.current
      .then(() => cacheStorage.setItem(KEY, JSON.stringify([...next])))
      .catch(() => Alert.alert("Couldn’t save favourites", "Check your storage and try again."));
  }, []);
  const toggle = useCallback(
    (id: string) => {
      const next = new Set(current.current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      save(next);
    },
    [save],
  );
  const forget = useCallback(
    (id: string) => {
      const next = new Set(
        [...current.current].filter((key) => (id === "demo:" ? !key.startsWith("demo:") : key !== id)),
      );
      if (next.size !== current.current.size) save(next);
    },
    [save],
  );
  return { stars, toggle, forget, ready };
}
