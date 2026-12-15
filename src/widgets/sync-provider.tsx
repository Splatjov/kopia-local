import { useTheme } from "@/theme/tokens";
import { useEffect, useMemo } from "react";
import { Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { requestWidgetUpdate } from "react-native-android-widget";
import { campusNetApi } from "@/api/client";
import { useSession } from "@/auth/use-session";
import { useSchedule } from "@/schedule/schedule-provider";
import { useHomework } from "@/homework/use-homework";
import { useWallet } from "@/wallet/use-wallet";
import { useProfile } from "@/profile/profile-provider";
import { actualTransitDate, nearestTransit, transitDisplayDestination, transitDue } from "@/campus/transit-model";
import { currentMenuSheet, nextDiningPreview } from "@/campus/home-menu";
import { formatTime } from "@/utils/dates";
import { formatMoney, relativeDay, relativeDue } from "@/utils/format";
import { clearWidgetData, writeWidgetData } from "@/widgets/store";
import { renderAndroidWidget, type AndroidWidgetName } from "@/widgets/android/render";
import { widgetTheme } from "@/widgets/theme";
import type { WidgetData } from "@/widgets/types";

// `@/widgets/ios` pulls in @expo/ui/swift-ui, which touches native view
// managers at module-evaluation time. Requiring it only on iOS keeps web
// (including static export SSR) and Android from ever loading it.
function iosWidgets(): typeof import("@/widgets/ios") | null {
  if (Platform.OS !== "ios") return null;
  return require("@/widgets/ios") as typeof import("@/widgets/ios");
}

const ANDROID_WIDGET_NAME_BY_KEY: Record<keyof WidgetData, AndroidWidgetName> = {
  balance: "BalanceWidget",
  lecture: "LectureWidget",
  transport: "TransportWidget",
  food: "FoodWidget",
  homework: "HomeworkWidget",
};

function pushWidgetUpdate(patch: WidgetData) {
  void publishWidgets(patch, writeWidgetData(patch)).catch(() => undefined);
}

async function publishWidgets(patch: WidgetData, merged: WidgetData) {
  const ios = iosWidgets();
  if (ios) {
    if (patch.balance) ios.BalanceWidget.updateSnapshot(merged.balance!);
    if (patch.lecture) ios.LectureWidget.updateSnapshot(merged.lecture!);
    if (patch.transport) ios.TransportWidget.updateSnapshot(merged.transport!);
    if (patch.food) ios.FoodWidget.updateSnapshot(merged.food!);
    if (patch.homework) ios.HomeworkWidget.updateSnapshot(merged.homework!);
    return;
  }
  if (Platform.OS !== "android") return;
  for (const key of Object.keys(patch) as Array<keyof WidgetData>) {
    const name = ANDROID_WIDGET_NAME_BY_KEY[key];
    await requestWidgetUpdate({
      widgetName: name,
      renderWidget: (info) => renderAndroidWidget(name, merged, info),
    });
  }
}

const SIGNED_OUT_TEXT = "Sign in to KOPIA Local";

export function resetWidgets() {
  const placeholders: WidgetData = {
    balance: { amount: "—", label: "Payments off", hidden: true, connected: false },
    lecture: { day: "", time: "", title: SIGNED_OUT_TEXT, detail: "" },
    homework: { title: SIGNED_OUT_TEXT, due: "" },
    food: { rows: [] },
    transport: { mode: "Bus · RS1", rows: [] },
  };
  return publishWidgets(placeholders, placeholders);
}

function clearWidgets(theme: ReturnType<typeof widgetTheme>, keys: Array<keyof WidgetData>) {
  clearWidgetData(keys);
  const placeholders: WidgetData = {
    ...(keys.includes("balance")
      ? { balance: { amount: "—", label: "Payments off", hidden: false, connected: false, theme } }
      : {}),
    ...(keys.includes("lecture") ? { lecture: { day: "", time: "", title: SIGNED_OUT_TEXT, detail: "", theme } } : {}),
    ...(keys.includes("homework") ? { homework: { title: SIGNED_OUT_TEXT, due: "", theme } } : {}),
  };
  pushWidgetUpdate(placeholders);
}

function updatedLabel(): string {
  return `updated ${formatTime(new Date().toISOString())}`;
}

/** Mounted once near the app root; keeps home-screen widgets in sync with live data. */
export function WidgetSyncProvider() {
  const { activeTheme } = useTheme();
  const theme = useMemo(() => widgetTheme(activeTheme), [activeTheme]);
  const { sessionToken, isBootstrapping } = useSession();
  const walletApi = useWallet();
  const { query: scheduleQuery } = useSchedule();
  const { query: homeworkQuery } = useHomework(0, 2);
  const { profile } = useProfile();

  useEffect(() => {
    if (isBootstrapping || sessionToken) return;
    clearWidgets(theme, ["lecture", "homework"]);
  }, [theme, isBootstrapping, sessionToken]);

  useEffect(() => {
    if (walletApi.isRestoring || walletApi.session) return;
    clearWidgets(theme, ["balance"]);
  }, [theme, walletApi.isRestoring, walletApi.session]);
  const transitQuery = useQuery({
    queryKey: ["transit", "all"],
    queryFn: async () => (await campusNetApi.transit()).data,
    refetchInterval: 120_000,
    staleTime: 90_000,
  });
  const diningQuery = useQuery({
    queryKey: ["dining"],
    queryFn: async () => (await campusNetApi.dining()).data,
    staleTime: 10 * 60_000,
  });

  const account =
    walletApi.wallet?.accounts.find((item) => item.id === walletApi.wallet?.selectedAccountId) ??
    walletApi.wallet?.accounts[0];
  useEffect(() => {
    if (!account) return;
    const weekAgo = Date.now() - 7 * 86_400_000;
    const spent = account.activities
      .filter((item) => item.amount < 0 && item.date >= weekAgo)
      .reduce((total, item) => total - item.amount, 0);
    pushWidgetUpdate({
      balance: {
        connected: true,
        amount: formatMoney(account.balance, account.currency),
        label: "printer balance",
        hidden: (profile.hideBalance ?? false) || account.hidesBalance,
        spent: spent > 0 ? `${formatMoney(spent, account.currency)} this week` : undefined,
        recent: account.activities.slice(0, 3).map((item) => ({
          title: item.title,
          amount: `${item.amount > 0 ? "+" : ""}${formatMoney(item.amount, account.currency)}`,
          when: item.date ? relativeDay(new Date(item.date)) : "",
          credit: item.amount > 0,
        })),
        updated: updatedLabel(),
        theme,
      },
    });
  }, [theme, account, profile.hideBalance]);

  const upcomingClasses = useMemo(
    () =>
      (scheduleQuery.data ?? [])
        .filter((event) => new Date(event.endsAt ?? event.startsAt).getTime() >= Date.now())
        .sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime()),
    [scheduleQuery.data],
  );
  useEffect(() => {
    if (scheduleQuery.data === undefined) return;
    const [next, ...later] = upcomingClasses;
    if (!next) {
      pushWidgetUpdate({
        lecture: {
          day: "",
          time: "",
          title: "No upcoming lectures",
          detail: "Enjoy the free time",
          theme,
        },
      });
      return;
    }
    const start = new Date(next.startsAt);
    const minutes = Math.round((start.getTime() - Date.now()) / 60_000);
    const countdown =
      minutes <= 0
        ? "now"
        : minutes < 60
          ? `in ${minutes} min`
          : minutes < 24 * 60
            ? `in ${Math.round(minutes / 60)} h`
            : undefined;
    const sameDay = later.filter((event) => new Date(event.startsAt).toDateString() === start.toDateString());
    pushWidgetUpdate({
      lecture: {
        day: relativeDay(start),
        time: [formatTime(next.startsAt), next.endsAt ? formatTime(next.endsAt) : ""].filter(Boolean).join("–"),
        title: next.title,
        detail: [next.location, next.lecturer].filter(Boolean).join(" · ") || "Room not listed",
        countdown,
        later: sameDay.slice(0, 3).map((event) => ({
          time: formatTime(event.startsAt),
          title: event.title,
          room: event.location ?? "",
        })),
        theme,
      },
    });
  }, [theme, upcomingClasses, scheduleQuery.data]);

  const rideRows = useMemo(() => {
    const departures = transitQuery.data?.departures ?? [];
    const bus = nearestTransit(departures, "Bus", 6);
    const train = nearestTransit(departures, "Train", 6);
    return [...bus, ...train]
      .sort((left, right) => actualTransitDate(left).getTime() - actualTransitDate(right).getTime())
      .slice(0, 6);
  }, [transitQuery.data?.departures]);
  useEffect(() => {
    if (!transitQuery.data) return;
    pushWidgetUpdate({
      transport: {
        mode: "Bus · RS1",
        rows: rideRows.map((row) => ({
          line: row.line,
          destination: transitDisplayDestination(row),
          due: transitDue(row),
          kind: row.kind,
          late: row.delayMinutes > 0 || row.cancelled,
        })),
        updated: updatedLabel(),
        theme,
      },
    });
  }, [theme, transitQuery.data, rideRows]);

  const menuC3 = nextDiningPreview(diningQuery.data, "College 3");
  const menuNord = nextDiningPreview(diningQuery.data, "Nordmetall");
  useEffect(() => {
    if (diningQuery.data === undefined) return;
    const rows = [
      menuC3?.rows[0]
        ? { venue: "C3", title: menuC3.rows[0].title, price: menuC3.rows[0].price, when: menuC3.hours ?? "" }
        : null,
      menuNord?.rows[0]
        ? { venue: "Nord", title: menuNord.rows[0].title, price: menuNord.rows[0].price, when: menuNord.hours ?? "" }
        : null,
    ].filter((row): row is NonNullable<typeof row> => row !== null);
    const sheet = currentMenuSheet(diningQuery.data, "College 3") ?? currentMenuSheet(diningQuery.data, "Nordmetall");
    pushWidgetUpdate({
      food: {
        rows,
        week: sheet?.week.label,
        venues: diningQuery.data.venues.map((venue) => venue.name),
        theme,
      },
    });
  }, [theme, menuC3, menuNord, diningQuery.data]);

  const upcomingHomework = useMemo(
    () =>
      (homeworkQuery.data ?? [])
        .filter((item) => Date.parse(item.dueAt) >= Date.now())
        .sort((left, right) => left.dueAt.localeCompare(right.dueAt)),
    [homeworkQuery.data],
  );
  useEffect(() => {
    if (homeworkQuery.data === undefined) return;
    const [next] = upcomingHomework;
    if (!next) {
      pushWidgetUpdate({
        homework: {
          title: homeworkQuery.sourceErrors.length ? "Homework is unavailable" : "Nothing due soon",
          due: "",
          theme,
        },
      });
      return;
    }
    pushWidgetUpdate({
      homework: {
        title: next.title,
        course: next.course,
        due: relativeDue(next.dueAt),
        items: upcomingHomework.slice(0, 4).map((item) => ({
          title: item.title,
          course: item.course,
          due: relativeDue(item.dueAt),
          urgent: Date.parse(item.dueAt) - Date.now() < 24 * 3_600_000,
        })),
        theme,
      },
    });
  }, [theme, upcomingHomework, homeworkQuery.data, homeworkQuery.sourceErrors.length]);

  return null;
}
