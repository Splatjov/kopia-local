import { FlexWidget, TextWidget } from "react-native-android-widget";
import { c, paletteOf } from "./kit";

export function AndroidPlaceholderWidget() {
  const palette = paletteOf(undefined);
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: "match_parent",
        width: "match_parent",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c(palette.background),
        borderRadius: 24,
        padding: 16,
      }}
    >
      <TextWidget text="KOPIA." style={{ color: c(palette.ink), fontSize: 20, fontWeight: "700" }} />
      <TextWidget text="Open KOPIA Local to sync" style={{ color: c(palette.muted), fontSize: 12, marginTop: 4 }} />
    </FlexWidget>
  );
}
