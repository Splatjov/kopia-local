import { HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { LectureWidgetData } from "@/widgets/types";

const LectureWidgetLayout = (props: LectureWidgetData, environment: WidgetEnvironment) => {
  "widget";
  const fallback = { background: "#FFFFFF", ink: "#111C33", muted: "#5B6B82", accent: "#2F6BFF" };
  const p = props.theme ? (environment.colorScheme === "dark" ? props.theme.dark : props.theme.light) : fallback;
  const family = environment.widgetFamily;
  const later = (props.later ?? []).slice(0, family === "systemLarge" ? 4 : family === "systemMedium" ? 1 : 0);
  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }),
        widgetURL("kopia-local://study?mode=today"),
        containerBackground(p.background, "widget"),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="graduationcap.fill" size={12} color={p.accent} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.muted)]}>NEXT LECTURE</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.accent)]}>
          {props.countdown ?? props.day}
        </Text>
      </HStack>
      {props.time ? (
        <Text modifiers={[font({ size: 22, weight: "bold", design: "rounded" }), foregroundStyle(p.accent)]}>
          {props.time}
        </Text>
      ) : null}
      <Text modifiers={[font({ size: 16, weight: "semibold" }), foregroundStyle(p.ink), lineLimit(2)]}>
        {props.title}
      </Text>
      {props.detail ? (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(p.muted), lineLimit(1)]}>{props.detail}</Text>
      ) : null}
      <Spacer />
      {later.map((item, index) => (
        <HStack key={`${item.time}-${index}`} spacing={8}>
          <Text modifiers={[font({ size: 12, weight: "bold" }), foregroundStyle(p.accent)]}>{item.time}</Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(p.ink), lineLimit(1)]}>{item.title}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 11 }), foregroundStyle(p.muted)]}>{item.room}</Text>
        </HStack>
      ))}
    </VStack>
  );
};

const LectureWidget = createWidget<LectureWidgetData>("LectureWidget", LectureWidgetLayout);
export default LectureWidget;
