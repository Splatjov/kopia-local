import { useWallet } from "@/wallet/use-wallet";
import { usePathname } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { TabList, TabSlot, Tabs, TabTrigger } from "expo-router/ui";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookOpen, House, Users, University, type SketchyIcon } from "@sketchyicons/react-native";
import { CampusNetOutageBanner } from "@/components/campusnet-outage-banner";
import { fonts, useTheme } from "@/theme/tokens";

export default function TabsLayout() {
  const { session } = useWallet();
  const { colors, isDark } = useTheme();

  const insets = useSafeAreaInsets();
  if (Platform.OS === "web") return <WebTabs />;
  return (
    <>
      <NativeTabs
        backgroundColor={Platform.OS === "android" ? colors.surface : "transparent"}
        blurEffect={isDark ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight"}
        disableIndicator={Platform.OS === "android"}
        iconColor={{ default: colors.muted, selected: colors.blue }}
        labelStyle={{
          default: {
            color: colors.muted,
            fontFamily: fonts.medium,
            fontSize: 10.5,
            fontWeight: "500",
          },
          selected: {
            color: colors.blue,
            fontFamily: fonts.semibold,
            fontSize: 10.5,
            fontWeight: "600",
          },
        }}
        labelVisibilityMode="labeled"
        shadowColor="transparent"
        rippleColor="transparent"
        tintColor={colors.blue}
      >
        <NativeTabs.Trigger name="home">
          <NativeTabs.Trigger.Icon
            renderingMode="template"
            src={require("../../../assets/images/tab-icons/home.png")}
          />
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="wallet" hidden={!session}>
          <NativeTabs.Trigger.Icon
            renderingMode="template"
            src={require("../../../assets/images/tab-icons/wallet.png")}
          />
          <NativeTabs.Trigger.Label>Wallet</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger
          name="study"
          contentStyle={{ backgroundColor: colors.paper }}
          disableAutomaticContentInsets={Platform.OS === "ios"}
        >
          <NativeTabs.Trigger.Icon
            renderingMode="template"
            src={require("../../../assets/images/tab-icons/study.png")}
          />
          <NativeTabs.Trigger.Label>Study</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="social">
          <NativeTabs.Trigger.Icon
            renderingMode="template"
            src={require("../../../assets/images/tab-icons/social.png")}
          />
          <NativeTabs.Trigger.Label>Social</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="campus">
          <NativeTabs.Trigger.Icon
            renderingMode="template"
            src={require("../../../assets/images/tab-icons/campus.png")}
          />
          <NativeTabs.Trigger.Label>Campus</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      {/* Android draws edge-to-edge with a transparent status bar, so scrolled content ran under the clock. */}
      {Platform.OS === "android" ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: colors.paper,
          }}
        />
      ) : null}
      <CampusNetOutageBanner />
    </>
  );
}

const webTabs: Array<{
  name: string;
  href: "/home" | "/wallet" | "/study" | "/social" | "/campus";
  label: string;
  Icon: SketchyIcon;
}> = [
  { name: "home", href: "/home", label: "Home", Icon: House },
  { name: "study", href: "/study", label: "Study", Icon: BookOpen },
  { name: "social", href: "/social", label: "Social", Icon: Users },
  { name: "campus", href: "/campus", label: "Campus", Icon: University },
];

function WebTabs() {
  const { colors } = useTheme();

  const pathname = usePathname();
  return (
    <Tabs style={{ flex: 1, minHeight: 0, backgroundColor: colors.paper }}>
      {/* expo-router/ui's TabSlot defaults to flexShrink: 0, so on web it grows past the
          viewport instead of clipping to it — that leaves the active screen's own ScrollView
          with no bounded height to scroll within, and the whole page becomes unscrollable
          since the web root has overflow: hidden. Forcing it to shrink restores that bound. */}
      <TabSlot style={{ flex: 1, flexShrink: 1, minHeight: 0 }} />
      <TabList asChild>
        <View
          style={{
            flexDirection: "row",
            gap: 4,
            backgroundColor: colors.tabBar,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderTopWidth: 1,
            borderTopColor: colors.line,
          }}
        >
          {webTabs.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
                <Pressable
                  accessibilityLabel={tab.label}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    borderRadius: 13,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1,
                    backgroundColor: active ? colors.blueWash : "transparent",
                  }}
                >
                  <tab.Icon color={active ? colors.blue : colors.muted} size={20} strokeWidth={2.1} />
                  <Text
                    style={{
                      color: active ? colors.blue : colors.muted,
                      fontFamily: fonts.semibold,
                      fontSize: 10.5,
                    }}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              </TabTrigger>
            );
          })}
        </View>
      </TabList>
      <CampusNetOutageBanner />
    </Tabs>
  );
}
