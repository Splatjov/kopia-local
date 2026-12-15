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
import type { HomeworkWidgetData } from "@/widgets/types";

const HomeworkWidgetLayout = (props: HomeworkWidgetData, environment: WidgetEnvironment) => {
  "widget";
  const fallback = { background: "#FFFFFF", ink: "#111C33", muted: "#5B6B82", accent: "#2F6BFF", warning: "#C2410C" };
  const p = props.theme ? (environment.colorScheme === "dark" ? props.theme.dark : props.theme.light) : fallback;
  const family = environment.widgetFamily;
  const items = (props.items ?? []).slice(0, family === "systemSmall" ? 1 : family === "systemLarge" ? 5 : 2);
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }),
        widgetURL("kopia-local://study?view=homework"),
        containerBackground(p.background, "widget"),
      ]}
    >
      <HStack spacing={6}>
        <Image systemName="checklist" size={12} color={p.accent} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(p.muted)]}>HOMEWORK DUE</Text>
      </HStack>
      {items.length ? (
        items.map((item, index) => (
          <VStack key={`${item.title}-${index}`} alignment="leading" spacing={1}>
            <Text
              modifiers={[
                font({ size: 14, weight: "semibold" }),
                foregroundStyle(p.ink),
                lineLimit(family === "systemSmall" ? 3 : 1),
              ]}
            >
              {item.title}
            </Text>
            <HStack spacing={6}>
              {item.course ? (
                <Text modifiers={[font({ size: 11 }), foregroundStyle(p.muted), lineLimit(1)]}>{item.course}</Text>
              ) : null}
              <Spacer />
              <Text
                modifiers={[font({ size: 12, weight: "bold" }), foregroundStyle(item.urgent ? p.warning : p.accent)]}
              >
                {item.due}
              </Text>
            </HStack>
          </VStack>
        ))
      ) : (
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[font({ size: 16, weight: "semibold" }), foregroundStyle(p.ink), lineLimit(3)]}>
            {props.title}
          </Text>
          {props.due ? <Text modifiers={[font({ size: 13 }), foregroundStyle(p.accent)]}>{props.due}</Text> : null}
        </VStack>
      )}
      <Spacer />
    </VStack>
  );
};

const HomeworkWidget = createWidget<HomeworkWidgetData>("HomeworkWidget", HomeworkWidgetLayout);
export default HomeworkWidget;
