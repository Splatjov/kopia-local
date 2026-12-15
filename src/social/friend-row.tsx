import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { fonts, themed, useTheme } from "@/theme/tokens";
import { accentSwatches, mix } from "@/theme/palette";
import { type Accent, ACCENTS } from "@/theme/preferences";
import { DemoPortrait, type CollectionProfile } from "./collection-profiles";
import { initials } from "./components";
import { Mark } from "./book-icons";

type RowProps = {
  card: CollectionProfile;
  favourite: boolean;
  onChoose: (id: string) => void;
  onStar: (id: string) => void;
};
export const FriendRow = memo(function FriendRow({ card, favourite, onChoose, onStar }: RowProps) {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const demo = card.id.startsWith("demo:");
  const key = card.accent as Accent;
  const color = ACCENTS.includes(key) ? accentSwatches[key] : colors.blue;
  const detail = [card.major, card.year].filter(Boolean).join("  ·  ") || card.college || card.about;
  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.55 : 1 }]}
        onPress={() => onChoose(card.id)}
        accessibilityRole="button"
        accessibilityLabel={"View " + card.name + (demo ? ", demo profile" : "")}
      >
        {demo && card.tile !== undefined ? (
          <DemoPortrait tile={card.tile} size={46} />
        ) : card.photo ? (
          <Image source={{ uri: "data:image/jpeg;base64," + card.photo }} style={styles.avatar} cachePolicy="memory" />
        ) : (
          <View style={[styles.avatar, { backgroundColor: mix(color, colors.surface, isDark ? 0.77 : 0.87) }]}>
            <Text
              style={[styles.initials, { color: mix(color, isDark ? "#FFFFFF" : "#000000", isDark ? 0.55 : 0.22) }]}
            >
              {initials(card.name)}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={1} style={styles.name}>
            {card.name}
          </Text>
          {detail ? (
            <Text numberOfLines={1} style={styles.detail}>
              {detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        style={styles.star}
        accessibilityRole="button"
        accessibilityLabel={(favourite ? "Remove from favourites: " : "Add to favourites: ") + card.name}
        accessibilityState={{ selected: favourite }}
        onPress={() => onStar(card.id)}
      >
        <Mark name="star" color={colors.faint} size={21} filled={favourite} />
      </Pressable>
    </View>
  );
});
const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 22,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    main: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 72, gap: 13, paddingVertical: 9 },
    avatar: { height: 46, width: 46, borderRadius: 24, justifyContent: "center", alignItems: "center" },
    initials: { fontFamily: fonts.semibold, fontSize: 15, letterSpacing: -0.45 },
    name: { fontFamily: fonts.medium, fontSize: 17, letterSpacing: -0.4, color: colors.ink },
    detail: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.muted },
    star: { width: 46, height: 52, alignItems: "center", justifyContent: "center", marginRight: -9 },
  }),
);
