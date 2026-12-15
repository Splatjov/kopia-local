import { Image, Text, View } from "react-native";
import { SketchFrame } from "@/components/drawably-native";
import { accentSwatches } from "@/theme/palette";
import { ACCENTS, type Accent } from "@/theme/preferences";
import { fonts, useTheme } from "@/theme/tokens";
import type { CollectionProfile } from "./collection-profiles";

export function initials(name: string): string {
  return (
    name
      .split(/\s+/u)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0]!.toUpperCase())
      .join("") || "?"
  );
}

function seedOf(id: string): number {
  let value = 0;
  for (const character of id.slice(0, 12)) value = (value * 31 + character.charCodeAt(0)) % 9_973;
  return value + 101;
}

function cardColor(card: Pick<CollectionProfile, "accent">, fallback: string): string {
  return ACCENTS.includes(card.accent as Accent) ? accentSwatches[card.accent as Accent] : fallback;
}

export function ContactAvatar({
  card,
  size = 44,
  nearby = false,
}: {
  card: CollectionProfile;
  size?: number;
  nearby?: boolean;
}) {
  const { colors } = useTheme();

  const tint = cardColor(card, colors.blue);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <SketchFrame
        shape="circle"
        fill={colors.surface}
        inset={2}
        seed={seedOf(card.id)}
        stroke={tint}
        strokeWidth={1.6}
      />
      {card.photo ? (
        <Image
          source={{ uri: "data:image/jpeg;base64," + card.photo }}
          style={{ width: size - 5, height: size - 5, borderRadius: size }}
        />
      ) : (
        <Text style={{ fontFamily: fonts.semibold, fontSize: size * 0.34, color: tint }}>{initials(card.name)}</Text>
      )}
      {nearby ? (
        <View
          accessibilityLabel="Nearby now"
          style={{
            position: "absolute",
            right: 0,
            bottom: 1,
            width: size * 0.26,
            height: size * 0.26,
            borderRadius: size,
            backgroundColor: colors.success,
            borderWidth: 2,
            borderColor: colors.paper,
          }}
        />
      ) : null}
    </View>
  );
}
