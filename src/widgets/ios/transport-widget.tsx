import { HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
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
import type { TransportWidgetData } from "@/widgets/types";

const TransportWidgetLayout = (props: TransportWidgetData, environment: WidgetEnvironment) => {
  "widget";
  const fallback = {
    background: "#FFFFFF",
    ink: "#111C33",
    muted: "#5B6B82",
    accent: "#2F6BFF",
    onAccent: "#FFFFFF",
    marker: "#BBD5FF",
    warning: "#C2410C",
  };
  const p = props.theme ? (environment.colorScheme === "dark" ? props.theme.dark : props.theme.light) : fallback;
  const family = environment.widgetFamily;
  const rows = props.rows.slice(0, family === "systemSmall" ? 2 : family === "systemLarge" ? 6 : 3);
  return (
    <VStack
      alignment="leading"
      spacing={7}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }),
        widgetURL("kopia-local://campus-resource?id=transport"),
        containerBackground(p.background, "widget"),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="bus.fill" size={12} color={p.accent} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.muted)]}>LEAVING CAMPUS</Text>
        <Spacer />
        {props.updated ? <Text modifiers={[font({ size: 10 }), foregroundStyle(p.muted)]}>{props.updated}</Text> : null}
      </HStack>
      {rows.length === 0 ? (
        <Text modifiers={[font({ size: 14 }), foregroundStyle(p.muted)]}>No upcoming departures</Text>
      ) : (
        rows.map((row, index) => (
          <HStack key={`${row.line}-${index}`} spacing={8}>
            <Text
              modifiers={[
                font({ size: 12, weight: "bold", design: "rounded" }),
                foregroundStyle(row.kind === "train" ? p.onAccent : p.ink),
                padding({ horizontal: 8, vertical: 3 }),
                background(row.kind === "train" ? p.accent : p.marker, shapes.capsule()),
              ]}
            >
              {row.line}
            </Text>
            <Text modifiers={[font({ size: 14 }), foregroundStyle(p.ink), lineLimit(1)]}>{row.destination}</Text>
            <Spacer />
            <Text
              modifiers={[
                font({ size: 14, weight: "semibold", design: "rounded" }),
                foregroundStyle(row.late ? p.warning : p.ink),
              ]}
            >
              {row.due}
            </Text>
          </HStack>
        ))
      )}
      <Spacer />
    </VStack>
  );
};

const TransportWidget = createWidget<TransportWidgetData>("TransportWidget", TransportWidgetLayout);
export default TransportWidget;
