import { Pressable, StyleSheet, Text, View } from "react-native";
import { SketchFrame } from "@/components/drawably-native";
import { SketchChip } from "@/components/sketch-components";
import { accentSwatches } from "./palette";
import { ACCENTS, type Accent, type AppearanceMode } from "./preferences";
import { applyTheme, fonts, themed, useTheme } from "./tokens";

const appearanceOptions: Array<{ value: AppearanceMode; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const accentLabels: Record<Accent, string> = {
  blue: "Blue",
  violet: "Violet",
  green: "Green",
  amber: "Amber",
  rose: "Rose",
  teal: "Teal",
};

export function ThemeSettings() {
  const { activeTheme, colors } = useTheme();
  const styles = useStyles();

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Appearance
      </Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {appearanceOptions.map((option, index) => (
          <SketchChip
            key={option.value}
            label={option.label}
            active={activeTheme.appearance === option.value}
            onPress={() => applyTheme({ accent: activeTheme.accent, appearance: option.value })}
            seed={3301 + index * 37}
            style={styles.chip}
          />
        ))}
      </View>
      <Text style={styles.detail}>Accent colour</Text>
      <View style={styles.swatches} accessibilityRole="radiogroup">
        {ACCENTS.map((accent, index) => {
          const active = activeTheme.accent === accent;
          return (
            <Pressable
              key={accent}
              accessibilityRole="radio"
              accessibilityLabel={accentLabels[accent]}
              accessibilityState={{ selected: active }}
              onPress={() => applyTheme({ accent, appearance: activeTheme.appearance })}
              style={styles.swatch}
            >
              <SketchFrame
                shape="circle"
                fill={accentSwatches[accent]}
                stroke={active ? colors.ink : accentSwatches[accent]}
                strokeWidth={active ? 2 : 1.2}
                treatment={active ? "scribble" : "solid"}
                seed={3401 + index * 41}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    section: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 16, gap: 12 },
    heading: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
    row: { flexDirection: "row", gap: 8 },
    chip: { flex: 1, paddingHorizontal: 8 },
    swatches: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    swatch: { width: 40, height: 40 },
    detail: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  }),
);
