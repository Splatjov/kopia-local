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
import type { FoodWidgetData } from "@/widgets/types";

const FoodWidgetLayout = (props: FoodWidgetData, environment: WidgetEnvironment) => {
  "widget";
  const fallback = { background: "#FFFFFF", ink: "#111C33", muted: "#5B6B82", accent: "#2F6BFF", marker: "#BBD5FF" };
  const p = props.theme ? (environment.colorScheme === "dark" ? props.theme.dark : props.theme.light) : fallback;
  return (
    <VStack
      alignment="leading"
      spacing={7}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }),
        widgetURL("kopia-local://campus-resource?id=food"),
        containerBackground(p.background, "widget"),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="fork.knife" size={12} color={p.accent} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.muted)]}>CAMPUS MENU</Text>
        <Spacer />
        {props.week ? <Text modifiers={[font({ size: 11 }), foregroundStyle(p.muted)]}>{props.week}</Text> : null}
      </HStack>
      {props.rows.length ? (
        props.rows.map((row, index) => (
          <HStack key={`${row.venue}-${index}`} spacing={8}>
            <Text
              modifiers={[
                font({ size: 11, weight: "bold" }),
                foregroundStyle(p.ink),
                padding({ horizontal: 7, vertical: 3 }),
                background(p.marker, shapes.capsule()),
              ]}
            >
              {row.venue}
            </Text>
            <Text modifiers={[font({ size: 13 }), foregroundStyle(p.ink), lineLimit(2)]}>{row.title}</Text>
            <Spacer />
            <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(p.ink)]}>{row.price}</Text>
          </HStack>
        ))
      ) : (
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[font({ size: 17, weight: "semibold" }), foregroundStyle(p.ink)]}>
            {props.week ? "This week's menu" : "No menu published yet"}
          </Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(p.muted), lineLimit(2)]}>
            {(props.venues ?? []).join(" · ") || "College 3 · Nordmetall & Green Hub"}
          </Text>
          <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.accent)]}>
            Tap to open the menu
          </Text>
        </VStack>
      )}
      <Spacer />
    </VStack>
  );
};

const FoodWidget = createWidget<FoodWidgetData>("FoodWidget", FoodWidgetLayout);
export default FoodWidget;
