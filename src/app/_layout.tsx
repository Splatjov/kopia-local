import { isCampusNetUnavailable } from "@/api/campusnet-availability";
import { AcademicWarmup } from "@/cache/academic-warmup";
import { ProfileProvider } from "@/profile/profile-provider";

import { SocialProvider } from "@/social/social-provider";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { useFonts, WorkSans_400Regular, WorkSans_500Medium, WorkSans_600SemiBold } from "@expo-google-fonts/work-sans";
import { Spectral_400Regular_Italic } from "@expo-google-fonts/spectral";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SessionProvider } from "@/auth/session-provider";
import { WalletProvider } from "@/wallet/session-provider";
import { useWallet } from "@/wallet/use-wallet";
import { useSession } from "@/auth/use-session";
import { AcademicCacheProvider } from "@/cache/academic-cache-provider";
import { ScheduleProvider } from "@/schedule/schedule-provider";
import { watchAppearance, useTheme } from "@/theme/tokens";
import { AppErrorBoundary } from "@/components/error-boundary";

import { FirstRunNotice, useNoticeAccepted } from "@/local/first-run-notice";
import { watchTimetables } from "@/local/timetable-sync";
import { installTransport } from "@/local/transport";
import { WidgetSyncProvider } from "@/widgets/sync-provider";
import { Platform, View } from "react-native";
import { ErrorState } from "@/components/feedback";

if (Platform.OS === "android") require("@/widgets/android/task-handler");

installTransport();
// On the web a link arrives as the page address; keep it before the router redirects.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(Boolean(state.isConnected))),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (failureCount, error) =>
        isCampusNetUnavailable(error) ||
        (typeof error === "object" && error !== null && "status" in error && error.status === 401)
          ? false
          : failureCount < 2,
    },
  },
});

void SplashScreen.preventAutoHideAsync();

function AppStack() {
  const { colors } = useTheme();

  const { isAuthenticated, isGuest } = useSession();
  const { session: walletSession } = useWallet();
  const walletLinked = Boolean(walletSession);
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated || isGuest}>
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={walletLinked}>
          <Stack.Screen name="scan" options={{ headerShown: false, gestureEnabled: true }} />
        </Stack.Protected>
        <Stack.Screen name="campus-resource" options={{ gestureEnabled: true }} />
        <Stack.Screen name="bump" options={{ gestureEnabled: true }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const { colors, isDark } = useTheme();

  const [fontsLoaded, fontError] = useFonts({
    WorkSans_400Regular,
    WorkSans_500Medium,
    WorkSans_600SemiBold,
    Spectral_400Regular_Italic,
    RobotoOriginal: require("../../assets/fonts/Roboto-Regular.ttf"),
    RobotoMonoOriginal: require("../../assets/fonts/RobotoMono-Regular.ttf"),
  });

  const notice = useNoticeAccepted();
  useEffect(() => {
    if (!notice.accepted) return;
    return watchTimetables(() => {
      void queryClient.invalidateQueries({ queryKey: ["transit"] });
    });
  }, [notice.accepted]);

  useEffect(watchAppearance, []);
  const ready = (fontsLoaded || Boolean(fontError)) && (notice.accepted !== null || notice.failed);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Native text can retain its fallback font if mounted before registration.
  // Keep the splash up until every screen can use the actual design fonts.
  if (!ready) return null;
  if (notice.failed) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: colors.paper }}>
        <ErrorState
          message="Couldn’t open or clear local data. Unlock this device and try again."
          retry={notice.retry}
        />
      </View>
    );
  }

  // Nothing starts — no sign-in, no network request — until the notice is accepted.
  if (!notice.accepted) {
    return (
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <FirstRunNotice onAccept={notice.accept} />
      </GestureHandlerRootView>
    );
  }

  return (
    <AppErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <AcademicCacheProvider>
              <AcademicWarmup />
              <ScheduleProvider>
                <WalletProvider>
                  <ProfileProvider>
                    <SocialProvider>
                      <WidgetSyncProvider />
                      <StatusBar style={isDark ? "light" : "dark"} />
                      <AppStack />
                    </SocialProvider>
                  </ProfileProvider>
                </WalletProvider>
              </ScheduleProvider>
            </AcademicCacheProvider>
          </SessionProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    </AppErrorBoundary>
  );
}
