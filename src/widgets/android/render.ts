import type { JSX } from "react";
import type { WidgetInfo } from "react-native-android-widget";
import { AndroidBalanceWidget } from "@/widgets/android/balance-widget";
import { AndroidLectureWidget } from "@/widgets/android/lecture-widget";
import { AndroidTransportWidget } from "@/widgets/android/transport-widget";
import { AndroidFoodWidget } from "@/widgets/android/food-widget";
import { AndroidHomeworkWidget } from "@/widgets/android/homework-widget";
import { AndroidPlaceholderWidget } from "@/widgets/android/placeholder-widget";
import type { WidgetData } from "@/widgets/types";

export const ANDROID_WIDGET_NAMES = [
  "BalanceWidget",
  "LectureWidget",
  "TransportWidget",
  "FoodWidget",
  "HomeworkWidget",
] as const;
export type AndroidWidgetName = (typeof ANDROID_WIDGET_NAMES)[number];

export function renderAndroidWidget(
  name: string,
  data: WidgetData,
  info?: Pick<WidgetInfo, "width" | "height">,
): JSX.Element {
  const size = info ? { width: info.width, height: info.height } : undefined;
  switch (name) {
    case "BalanceWidget":
      return data.balance ? AndroidBalanceWidget(data.balance, size) : AndroidPlaceholderWidget();
    case "LectureWidget":
      return data.lecture ? AndroidLectureWidget(data.lecture, size) : AndroidPlaceholderWidget();
    case "TransportWidget":
      return data.transport ? AndroidTransportWidget(data.transport, size) : AndroidPlaceholderWidget();
    case "FoodWidget":
      return data.food ? AndroidFoodWidget(data.food) : AndroidPlaceholderWidget();
    case "HomeworkWidget":
      return data.homework ? AndroidHomeworkWidget(data.homework, size) : AndroidPlaceholderWidget();
    default:
      return AndroidPlaceholderWidget();
  }
}
