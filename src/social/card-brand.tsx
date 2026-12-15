import { Image, Text, View } from "react-native";
import { fonts } from "@/theme/tokens";

const mark = require("../../assets/design/brand-mark.png");

// The ring sits at (86, 75) in the 164 × 164 artwork. Clip the paper
// outside it so the same badge works on dark stock and the foil sleeve.
export function CardBrand({ size, color }: { size: number; color: string }) {
  const scale = size / 150;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel="KOPIA"
      accessibilityRole="image"
      style={{ flexDirection: "row", alignItems: "center", gap: size * 0.21 }}
    >
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
        <Image source={mark} style={{ width: 164 * scale, height: 164 * scale, left: -11 * scale }} />
      </View>
      <Text
        maxFontSizeMultiplier={1}
        style={{
          fontFamily: fonts.semibold,
          fontSize: size * 0.8,
          lineHeight: size,
          letterSpacing: -0.03 * size,
          color,
        }}
      >
        KOPIA.
      </Text>
    </View>
  );
}
