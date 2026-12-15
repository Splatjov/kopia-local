import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  completeWalletPayment,
  fetchWallet,
  linkWallet,
  recoverWalletPaymentDetail,
  revokeWallet,
  updateWalletName,
  WalletAuthorizationExpiredError,
} from "./client";
import {
  clearWalletSession,
  loadWalletOwner,
  loadWalletSession,
  saveWalletOwner,
  saveWalletSession,
} from "./session-storage";
import { Alert } from "react-native";
import { cacheStorage } from "@/cache/cache-storage";
import type { PaymentReceipt, WalletSession, WalletSnapshot } from "./types";
import { useSession } from "@/auth/use-session";
type WalletContextValue = {
  session: WalletSession | null;
  wallet: WalletSnapshot | null;
  updatedAt: number | null;
  cardRevision: number;
  isRestoring: boolean;
  isBusy: boolean;
  isPaying: boolean;
  error: string | null;
  link: (serverUrl: string, email: string) => Promise<void>;
  refresh: () => Promise<void>;
  unlink: () => Promise<void>;
  updateName: (firstName: string, lastName: string) => Promise<void>;
  selectAccount: (id: string) => void;
  pay: (
    payload: string,
    signal?: AbortSignal,
    onLateReceipt?: (receipt: PaymentReceipt) => void,
  ) => Promise<PaymentReceipt>;
};
export const WalletContext = createContext<WalletContextValue | null>(null);
const cacheKey = (id: string) => `kopia.wallet.v2.${id}`;
async function clearCache(id: string) {
  const prefix = "kopia.card-layout.v5." + id + ".";
  const keys = await cacheStorage.getAllKeys();
  await Promise.all([
    cacheStorage.removeItem(cacheKey(id)),
    ...keys.filter((key) => key.startsWith(prefix)).map((key) => cacheStorage.removeItem(key)),
  ]);
}
export function WalletProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const campusUser = user?.username?.trim().toLocaleLowerCase("en") ?? null;
  // The owner is unknown until a CampusNet account is associated with this session.
  const [owner, setOwner] = useState<string | null>(null);
  const [session, setSession] = useState<WalletSession | null>(null);
  const [wallet, setWallet] = useState<WalletSnapshot | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [cardRevision, setCardRevision] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paying = useRef(false);
  const currentConnection = useRef(session?.connectionId);
  currentConnection.current = session?.connectionId;
  const generation = useRef(0);
  const writes = useRef(Promise.resolve());
  const write = useCallback((action: () => Promise<void>) => {
    const next = writes.current.catch(() => undefined).then(action);
    writes.current = next.catch(() => undefined);
    return next;
  }, []);
  const apply = useCallback(
    async (result: { session: WalletSession; wallet: WalletSnapshot }, stamp: number) => {
      if (generation.current !== stamp) return;
      const now = Date.now();
      setSession(result.session);
      setWallet((current) => ({
        ...result.wallet,
        selectedAccountId: result.wallet.accounts.some((item) => item.id === current?.selectedAccountId)
          ? current?.selectedAccountId
          : result.wallet.selectedAccountId,
      }));
      setUpdatedAt(now);
      await write(async () => {
        if (generation.current !== stamp) return;
        await saveWalletSession(result.session);
        await cacheStorage.setItem(
          cacheKey(result.session.connectionId),
          JSON.stringify({ wallet: result.wallet, updatedAt: now }),
        );
      });
    },
    [write],
  );
  const readWallet = useCallback(
    async (walletSession: WalletSession, stamp: number, isActive: () => boolean = () => true) => {
      try {
        const result = await fetchWallet(walletSession);
        if (isActive()) await apply(result, stamp);
      } catch (cause) {
        if (!(cause instanceof WalletAuthorizationExpiredError)) throw cause;
        if (!isActive() || stamp !== generation.current) return;
        currentConnection.current = undefined;

        ++generation.current;
        setSession(null);
        setOwner(null);
        setWallet(null);
        setUpdatedAt(null);
        setIsRestoring(false);
        setIsBusy(false);
        setIsPaying(false);
        setError(cause.message);
        await write(async () => {
          await clearWalletSession();
          await clearCache(walletSession.connectionId);
        }).catch(() => undefined);
      }
    },
    [apply, write],
  );
  useEffect(() => {
    let active = true;
    const stamp = generation.current;
    void (async () => {
      try {
        const stored = await loadWalletSession();
        if (!active || stamp !== generation.current || !stored) return;
        const storedOwner = await loadWalletOwner();
        if (!active || stamp !== generation.current) return;
        setSession(stored);
        setOwner(storedOwner);
        try {
          const raw = await cacheStorage.getItem(cacheKey(stored.connectionId));
          const saved = JSON.parse(raw ?? "null");
          if (
            active &&
            stamp === generation.current &&
            Array.isArray(saved?.wallet?.accounts) &&
            typeof saved.updatedAt === "number"
          ) {
            setWallet(saved.wallet);
            setUpdatedAt(saved.updatedAt);
          }
        } catch {
          /* Continue with a fresh read if the cache is corrupt. */
        }
        if (!active || stamp !== generation.current) return;
        setIsRestoring(false);
        setIsBusy(true);
        await readWallet(stored, stamp, () => active);
      } catch (cause) {
        if (active && stamp === generation.current)
          setError(
            cause instanceof Error
              ? cause.message
              : "Wallet could not be refreshed. Saved card details remain available.",
          );
      } finally {
        if (active && stamp === generation.current) {
          setIsRestoring(false);
          setIsBusy(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [readWallet, write]);
  // Keep the linked session across CampusNet sign-outs and expiry. Clear it on account switch.
  // Associate older sessions without an owner with the first account seen.
  useEffect(() => {
    if (isRestoring || !session || !campusUser || owner === campusUser) return;
    if (owner === null) {
      setOwner(campusUser);
      void write(() => saveWalletOwner(campusUser));
      return;
    }
    const stale = session;
    currentConnection.current = undefined;
    void revokeWallet(stale).catch(() => undefined);
    ++generation.current;
    setSession(null);
    setOwner(null);
    setWallet(null);
    setUpdatedAt(null);
    setIsBusy(false);
    setIsPaying(false);
    setError(null);
    void write(async () => {
      await clearWalletSession();
      await clearCache(stale.connectionId);
    });
  }, [campusUser, isRestoring, owner, session, write]);
  const link = useCallback(
    async (serverUrl: string, email: string) => {
      if (session || isRestoring || isBusy) return;
      const stamp = ++generation.current;
      setIsBusy(true);
      setError(null);
      try {
        const linked = await linkWallet(serverUrl, email);
        if (stamp !== generation.current) {
          await revokeWallet(linked);
          return;
        }
        // Check for an accessible account before saving the session.
        try {
          const result = await fetchWallet(linked);
          if (!result.wallet.accounts.length) throw new Error("No dining account is available for this login.");
          if (stamp !== generation.current) {
            await revokeWallet(linked);
            return;
          }
          await write(async () => {
            if (stamp !== generation.current) return;
            if (campusUser) await saveWalletOwner(campusUser);
            await saveWalletSession(result.session);
          });
          if (stamp !== generation.current) {
            await revokeWallet(linked);
            return;
          }
          setOwner(campusUser);
          await apply(result, stamp);
        } catch (cause) {
          void revokeWallet(linked).catch(() => undefined);
          if (stamp === generation.current) {
            setSession(null);
            setOwner(null);
            setWallet(null);
            setUpdatedAt(null);
            await write(async () => {
              await clearWalletSession();
              await clearCache(linked.connectionId);
            }).catch(() => undefined);
          }
          throw cause;
        }
      } catch (cause) {
        if (stamp === generation.current)
          setError(cause instanceof Error ? cause.message : "Wallet could not be linked.");
        throw cause;
      } finally {
        if (stamp === generation.current) {
          setIsBusy(false);
          setIsRestoring(false);
        }
      }
    },
    [session, isRestoring, isBusy, apply, campusUser, write],
  );
  const refresh = useCallback(async () => {
    if (!session) return;
    const stamp = generation.current;
    setIsBusy(true);
    setError(null);
    try {
      await readWallet(session, stamp);
    } catch (cause) {
      if (stamp === generation.current)
        setError(cause instanceof Error ? cause.message : "Wallet could not be refreshed.");
    } finally {
      if (stamp === generation.current) setIsBusy(false);
    }
  }, [session, readWallet]);
  const updateName = useCallback(
    async (firstName: string, lastName: string) => {
      if (!session) throw new Error("Link Wallet before changing your card name.");
      const stamp = generation.current;
      setIsBusy(true);
      setError(null);
      try {
        const result = await updateWalletName(session, firstName, lastName);
        await Promise.all(
          (result.wallet.cards ?? []).map((card) =>
            cacheStorage.removeItem(`kopia.card-layout.v5.${result.session.connectionId}.${card.id}`),
          ),
        );
        await apply(result, stamp);
        if (stamp === generation.current) setCardRevision((value) => value + 1);
      } catch (cause) {
        if (stamp === generation.current)
          setError(cause instanceof Error ? cause.message : "Wallet could not update your name.");
        throw cause;
      } finally {
        if (stamp === generation.current) setIsBusy(false);
      }
    },
    [session, apply],
  );
  const unlink = useCallback(async () => {
    if (paying.current) return;
    const active = session;
    currentConnection.current = undefined;
    ++generation.current;
    setSession(null);
    setOwner(null);
    setWallet(null);
    setUpdatedAt(null);
    setIsBusy(false);
    setIsPaying(false);
    setError(null);
    const results = await Promise.allSettled([
      write(async () => {
        await clearWalletSession();
        if (active) await clearCache(active.connectionId);
      }),
      ...(active ? [revokeWallet(active)] : []),
    ]);
    if (results[0]?.status === "rejected") {
      setError("Local wallet data could not be fully cleared.");
      Alert.alert("Check device storage", "Some wallet data may still be saved on this device.");
    }
    const remote = results[1];
    if (remote?.status === "rejected" && !(remote.reason instanceof WalletAuthorizationExpiredError)) {
      const message =
        "The server could not confirm sign-out. Shared balances may remain active. Reconnect and revoke them, or contact the server operator.";
      setError(message);
      Alert.alert("Check your balance shares", message);
    }
  }, [session, write]);
  const selectAccount = useCallback((id: string) => {
    setWallet((value) => (value ? { ...value, selectedAccountId: id } : value));
  }, []);
  const pay = useCallback(
    async (payload: string, signal?: AbortSignal, onLateReceipt?: (receipt: PaymentReceipt) => void) => {
      if (!session || session.connectionId !== currentConnection.current)
        throw new Error("Connect a payment server before paying.");
      if (paying.current) throw new Error("Payment already in progress.");
      paying.current = true;
      const stamp = generation.current;
      setIsPaying(true);
      setError(null);
      try {
        const result = await completeWalletPayment(session, payload, signal);
        if (stamp === generation.current) {
          setSession(result.session);
          // Keep the confirmed result visible if the next refresh fails.
          setWallet(
            (current) =>
              current && {
                ...current,
                terminalPayments: [
                  result.receipt,
                  ...(current.terminalPayments ?? []).filter((item) => item.paymentId !== result.receipt.paymentId),
                ].slice(0, 500),
              },
          );
          await write(async () => {
            if (stamp === generation.current) await saveWalletSession(result.session);
          }).catch(() => undefined);
          void readWallet(result.session, stamp).catch(() => undefined);
        }
        // Show the confirmed result immediately. Load any missing details in the background.
        if (result.receipt.outcome === "paid" && result.receipt.amount === undefined && onLateReceipt) {
          void (async () => {
            try {
              const settled = await recoverWalletPaymentDetail(result.session, result.receipt.paymentId, signal);
              if (stamp !== generation.current || signal?.aborted) return;
              setSession(settled.session);
              if (settled.receipt.detailAvailable) {
                onLateReceipt(settled.receipt);
                void readWallet(settled.session, stamp).catch(() => undefined);
              }
            } catch {
              /* A failed detail lookup does not change the confirmed result. */
            }
          })();
        }
        return result.receipt;
      } catch (cause) {
        if (stamp === generation.current) setError(cause instanceof Error ? cause.message : "Payment failed.");
        throw cause;
      } finally {
        paying.current = false;
        if (stamp === generation.current) setIsPaying(false);
      }
    },
    [session, readWallet, write],
  );
  const value = useMemo(
    () => ({
      session,
      wallet,
      updatedAt,
      cardRevision,
      isRestoring,
      isBusy,
      isPaying,
      error,
      link,
      refresh,
      unlink,
      updateName,
      selectAccount,
      pay,
    }),
    [
      session,
      wallet,
      updatedAt,
      cardRevision,
      isRestoring,
      isBusy,
      isPaying,
      error,
      link,
      refresh,
      unlink,
      updateName,
      selectAccount,
      pay,
    ],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
