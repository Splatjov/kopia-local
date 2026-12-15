import { HStack, Image, Link, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  shapes,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { BalanceWidgetData } from "@/widgets/types";

const BalanceWidgetLayout = (props: BalanceWidgetData, environment: WidgetEnvironment) => {
  "widget";
  const fallback = {
    background: "#FFFFFF",
    ink: "#111C33",
    muted: "#5B6B82",
    accent: "#2F6BFF",
    onAccent: "#FFFFFF",
    marker: "#BBD5FF",
  };
  const p = props.theme ? (environment.colorScheme === "dark" ? props.theme.dark : props.theme.light) : fallback;
  if (!props.connected)
    return (
      <VStack
        alignment="leading"
        spacing={8}
        modifiers={[padding({ all: 16 }), widgetURL("kopia-local://home"), containerBackground(p.background, "widget")]}
      >
        <Text modifiers={[font({ size: 16, weight: "semibold" }), foregroundStyle(p.ink)]}>Payments off</Text>
        <Text modifiers={[font({ size: 13 }), foregroundStyle(p.muted)]}>Connect a server in Settings</Text>
      </VStack>
    );
  const family = environment.widgetFamily;
  const small = family === "systemSmall";
  const recent = props.hidden ? [] : (props.recent ?? []).slice(0, family === "systemLarge" ? 4 : small ? 0 : 2);
  return (
    <VStack
      alignment="leading"
      spacing={small ? 4 : 6}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }),
        widgetURL("kopia-local://wallet"),
        containerBackground(p.background, "widget"),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="creditcard.fill" size={12} color={p.accent} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.muted)]}>
          {props.label.toUpperCase()}
        </Text>
      </HStack>
      <Text
        modifiers={[
          font({ size: small ? 30 : 36, weight: "bold", design: "rounded" }),
          foregroundStyle(p.ink),
          lineLimit(1),
        ]}
      >
        {props.hidden ? "Hidden" : props.amount}
      </Text>
      {props.spent && !props.hidden ? (
        <Text modifiers={[font({ size: 12, weight: "medium" }), foregroundStyle(p.muted)]}>{props.spent}</Text>
      ) : null}
      {recent.map((item, index) => (
        <HStack key={`${item.title}-${index}`} spacing={8}>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(p.ink), lineLimit(1)]}>{item.title}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(item.credit ? p.accent : p.ink)]}>
            {item.amount}
          </Text>
        </HStack>
      ))}
      <Spacer />
      <Link
        label="Scan & pay"
        destination="kopia-local://scan"
        modifiers={[
          font({ size: 14, weight: "semibold" }),
          foregroundStyle(p.onAccent),
          padding({ horizontal: 14, vertical: 8 }),
          background(p.accent, shapes.capsule()),
        ]}
      />
    </VStack>
  );
};

const BalanceWidget = createWidget<BalanceWidgetData>("BalanceWidget", BalanceWidgetLayout);
export default BalanceWidget;
