import { useProfile } from "@/profile/profile-provider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { BalanceShareSheet } from "@/components/balance-share-sheet";
import { DrawnButton } from "@/components/drawn-button";
import { ScanPayButton } from "@/components/scan-pay-button";
import { SketchFrame } from "@/components/drawably-native";
import { ErrorState, LoadingState } from "@/components/feedback";
import { PaperScreen } from "@/components/paper-screen";
import { ScreenHeading } from "@/components/screen-heading";
import { SketchChip } from "@/components/sketch-components";
import { useWallet } from "@/wallet/use-wallet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createBalanceShare, fetchBalanceShares, fetchWalletFriends, revokeBalanceShare } from "@/wallet/client";
import type { BalanceShareMode } from "@/wallet/types";
import { transactions, type Transaction } from "@/wallet/transactions";
import type { WalletActivity } from "@/wallet/types";
import { fonts, spacing, themed, useTheme } from "@/theme/tokens";
import { addDays, startOfDay } from "@/utils/dates";

type ActivityFilter = "all" | "print" | "qr";

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`.trim();
  }
}

function signedMoney(value: number, currency: string): string {
  return value > 0 ? `+${money(value, currency)}` : money(value, currency);
}

function activityKind(activity: Transaction): Exclude<ActivityFilter, "all"> | "other" {
  if (activity.paymentId) return "qr";
  const source = `${activity.title} ${activity.category ?? ""}`.toLocaleLowerCase("en");
  if (/\b(?:print|copy|pages?)\b/u.test(source)) return "print";
  if (/\b(?:epurse|terminal|cafe|coffee|servery|cash desk|kasse)\b/u.test(source)) return "qr";
  return "other";
}

function activityDate(value: number): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function recentSpend(activities: WalletActivity[]) {
  const today = startOfDay(new Date());
  const from = addDays(today, -6).getTime();
  const until = addDays(today, 1).getTime();
  return activities.reduce(
    (total, item) => (item.amount < 0 && item.date >= from && item.date < until ? total - item.amount : total),
    0,
  );
}

export default function WalletRoute() {
  const { colors } = useTheme();
  const previewStyles = usePreviewStyles();
  const styles = useStyles();

  const walletApi = useWallet();
  const { profile } = useProfile();
  const walletRef = useRef(walletApi);
  walletRef.current = walletApi;
  // Refresh on focus because other devices can change the data.
  useFocusEffect(
    useCallback(() => {
      const current = walletRef.current;
      if (current.session && !current.isBusy && !current.isPaying && Date.now() - (current.updatedAt ?? 0) > 15_000)
        void current.refresh();
    }, []),
  );
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ share?: string }>();
  const [shareOpen, setShareOpen] = useState(false);
  const handledShareLink = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (params.share && params.share !== handledShareLink.current) {
      handledShareLink.current = params.share;
      setShareOpen(true);
    }
  }, [params.share]);
  const friends = useQuery({
    gcTime: 0,
    staleTime: 0,
    queryKey: ["wallet", "friends", walletApi.session?.connectionId],
    enabled: Boolean(walletApi.session && shareOpen),
    queryFn: () => fetchWalletFriends(walletApi.session!),
  });
  const outgoingShares = useQuery({
    gcTime: 0,
    staleTime: 0,
    queryKey: ["wallet", "balance-shares", "outgoing", walletApi.session?.connectionId],
    enabled: Boolean(walletApi.session && shareOpen),
    refetchInterval: 5_000,
    queryFn: () => fetchBalanceShares(walletApi.session!, "outgoing"),
  });
  const createShare = useMutation({
    mutationFn: async ({ recipientId, mode }: { recipientId: string; mode: BalanceShareMode }) => {
      if (!walletApi.session) throw new Error("Connect a wallet first.");
      return createBalanceShare(walletApi.session, recipientId, mode);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wallet", "balance-shares"] });
    },
  });
  const revokeShare = useMutation({
    mutationFn: async (id: string) => {
      if (!walletApi.session) throw new Error("Connect a wallet first.");
      await revokeBalanceShare(walletApi.session, id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wallet", "balance-shares"] });
    },
  });

  const account =
    walletApi.wallet?.accounts.find((candidate) => candidate.id === walletApi.wallet?.selectedAccountId) ??
    walletApi.wallet?.accounts[0];
  const terminalPayments = walletApi.wallet?.terminalPayments;
  const activities = useMemo(
    () => (account ? transactions(account, terminalPayments) : []),
    [account, terminalPayments],
  );
  const filteredActivities = useMemo(
    () => (filter === "all" ? activities : activities.filter((activity) => activityKind(activity) === filter)),
    [activities, filter],
  );
  const weekSpend = recentSpend(account?.activities ?? []);

  if (!walletApi.session) return <Redirect href="/home" />;

  if (!account) {
    return (
      <PaperScreen layout="tab">
        <ScreenHeading title="wallet" />
        {walletApi.error && !walletApi.isBusy ? (
          <ErrorState message={walletApi.error} retry={() => void walletApi.refresh()} />
        ) : (
          <LoadingState label="Loading wallet…" />
        )}
      </PaperScreen>
    );
  }

  const balanceHidden = profile.hideBalance || account.hidesBalance;
  return (
    <PaperScreen
      layout="tab"
      refreshControl={
        <RefreshControl
          refreshing={walletApi.isBusy}
          onRefresh={() => {
            if (!walletApi.isBusy && !walletApi.isPaying) void walletApi.refresh();
          }}
        />
      }
    >
      <ScreenHeading title="wallet" />

      <View style={previewStyles.balanceCard}>
        <SketchFrame inset={4} radius={20} seed={211} stroke={colors.blue} strokeWidth={1.65} />
        <View>
          <Text style={[previewStyles.eyebrow, previewStyles.balanceLabel]}>Printer balance</Text>
          <Text selectable style={previewStyles.balance}>
            {balanceHidden ? "Hidden" : money(account.balance, account.currency)}
          </Text>
          {!balanceHidden && weekSpend > 0 ? (
            <Text style={previewStyles.meta}>{money(weekSpend, account.currency)} spent · last 7 days</Text>
          ) : null}
        </View>
        <View style={previewStyles.actions}>
          <ScanPayButton onPress={() => router.push("/scan")} style={{ flex: 1 }} />
          <DrawnButton label="Share balance" variant="outline" onPress={() => setShareOpen(true)} style={{ flex: 1 }} />
        </View>
      </View>

      <>
        {!profile.hideBalance ? (
          <>
            <View style={previewStyles.filters}>
              <FilterButton active={filter === "all"} label="All" onPress={() => setFilter("all")} />
              <FilterButton active={filter === "qr"} label="QR pay" onPress={() => setFilter("qr")} />
              <FilterButton active={filter === "print"} label="Printing" onPress={() => setFilter("print")} />
            </View>

            <View style={previewStyles.transactionCard}>
              <SketchFrame
                fill={colors.surface}
                inset={4}
                radius={20}
                seed={457}
                stroke={colors.line}
                strokeWidth={1.25}
              />
              <View style={previewStyles.transactionTop}>
                <Text accessibilityRole="header" style={previewStyles.eyebrow}>
                  Transactions
                </Text>
              </View>
              {filteredActivities.length === 0 ? (
                <Text selectable style={styles.emptyActivity}>
                  {activities.length === 0 ? "No recent transactions." : "No transactions in this category."}
                </Text>
              ) : (
                filteredActivities.map((activity) => (
                  <View key={activity.id} style={previewStyles.transactionRow}>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text selectable numberOfLines={2} style={previewStyles.transactionTitle}>
                        {activity.title}
                      </Text>
                      <Text selectable style={previewStyles.transactionDate}>
                        {activityDate(activity.date)}
                        {activity.outcome ? " · QR" : ""}
                      </Text>
                    </View>
                    <Text
                      selectable
                      style={[
                        previewStyles.transactionAmount,
                        activity.amount !== undefined && activity.amount > 0 ? { color: colors.blue } : null,
                      ]}
                    >
                      {activity.amount !== undefined
                        ? signedMoney(activity.amount, activity.currency)
                        : activity.outcome === "paid"
                          ? "Paid"
                          : "Completed"}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}

        {walletApi.wallet && walletApi.wallet.accounts.length > 1 ? (
          <View style={styles.accountList}>
            {walletApi.wallet.accounts.map((candidate, index) => {
              const active = candidate.id === account.id;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  key={candidate.id}
                  onPress={() => walletApi.selectAccount(candidate.id)}
                  style={styles.accountChip}
                >
                  <SketchFrame
                    fill={colors.marker}
                    radius={15}
                    seed={index * 61 + 37}
                    stroke={active ? colors.blue : colors.lineStrong}
                    treatment={active ? "scribble" : "outline"}
                  />
                  <Text
                    selectable
                    style={{
                      color: active ? colors.ink : colors.muted,
                      fontFamily: active ? fonts.semibold : fonts.regular,
                      fontSize: 12,
                    }}
                  >
                    Account {index + 1}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {walletApi.error ? (
          <Text selectable style={styles.error}>
            {walletApi.error}
          </Text>
        ) : null}
      </>

      <BalanceShareSheet
        busy={createShare.isPending || revokeShare.isPending}
        error={
          (createShare.error instanceof Error ? createShare.error.message : undefined) ??
          (revokeShare.error instanceof Error ? revokeShare.error.message : undefined) ??
          (friends.error instanceof Error ? friends.error.message : undefined) ??
          (outgoingShares.error instanceof Error ? outgoingShares.error.message : undefined)
        }
        friends={friends.data ?? []}
        grants={outgoingShares.data ?? []}
        onClose={() => setShareOpen(false)}
        onCreate={(recipientId, mode) => createShare.mutate({ recipientId, mode })}
        onRevoke={(id) => revokeShare.mutate(id)}
        visible={shareOpen}
      />
    </PaperScreen>
  );
}

function FilterButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <SketchChip
      active={active}
      label={label}
      onPress={onPress}
      seed={label.length * 41}
      style={{ paddingHorizontal: 16 }}
    />
  );
}

const useStyles = themed(({ colors }) => ({
  eyebrowNoMargin: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12.5,
  },
  emptyActivity: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    paddingVertical: 12,
  },
  accountList: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 8,
  },
  accountChip: {
    minHeight: spacing.touchTarget,
    justifyContent: "center" as const,
    paddingHorizontal: 12,
    position: "relative" as const,
  },
  error: {
    color: colors.error,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
}));

const usePreviewStyles = themed(({ colors }) => ({
  balanceCard: {
    paddingHorizontal: 18,
    paddingVertical: 15,
    gap: 12,
    backgroundColor: colors.blueWash,
    borderRadius: 23,
    position: "relative" as const,
  },
  balanceLabel: { color: colors.bluePressed },
  balance: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 44,
    fontWeight: "600" as const,
    letterSpacing: -2,
    lineHeight: 46,
  },
  meta: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: { flexDirection: "row" as const, gap: 10 },
  filters: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
  transactionCard: {
    paddingHorizontal: 18,
    paddingVertical: 4,
    backgroundColor: colors.surface,
    borderRadius: 23,
    position: "relative" as const,
  },
  transactionTop: { paddingTop: 12, paddingBottom: 8 },
  eyebrow: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    letterSpacing: 1.3,
    textTransform: "uppercase" as const,
  },
  transactionRow: {
    minHeight: 61,
    paddingVertical: 13,
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 14,
  },
  transactionTitle: {
    color: colors.ink,
    fontFamily: fonts.medium,
    fontSize: 16,
    fontWeight: "500" as const,
  },
  transactionDate: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 13.5,
  },
  transactionAmount: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 16,
    fontWeight: "600" as const,
  },
}));
