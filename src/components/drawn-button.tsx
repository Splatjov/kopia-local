import * as Haptics from "expo-haptics";
import { Platform, Pressable, StyleSheet, Text, type PressableProps } from "react-native";
import { SketchFrame } from "@/components/drawably-native";
import { fonts, radii, spacing, themed, useTheme } from "@/theme/tokens";

type DrawnButtonProps = PressableProps & {
  label: string;
  variant?: "hatched" | "outline" | "quiet";
  busy?: boolean;
};

export function DrawnButton({
  label,
  variant = "hatched",
  busy = false,
  disabled,
  accessibilityState,
  onPress,
  style,
  ...props
}: DrawnButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();

  const isDisabled = Boolean(disabled || busy);
  const primary = variant === "hatched" && !isDisabled;
  const handlePress: NonNullable<PressableProps["onPress"]> = (event) => {
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => undefined);
    onPress?.(event);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled: isDisabled, busy }}
      disabled={isDisabled}
      onPress={handlePress}
      style={(state) => [
        styles.button,
        primary && styles.primary,
        variant === "outline" && styles.outline,
        isDisabled && styles.disabled,
        state.pressed && primary && styles.pressedPrimary,
        state.pressed && !primary && styles.pressed,
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      {variant === "quiet" ? null : (
        <SketchFrame
          fill={colors.surface}
          fillOpacity={0.12}
          radius={radii.button - 2}
          seed={13}
          stroke={primary ? "none" : colors.lineStrong}
          strokeWidth={1.25}
          treatment={primary ? "scribble" : "outline"}
        />
      )}
      <Text
        style={[styles.label, primary && styles.primaryLabel, (isDisabled || variant === "quiet") && styles.quietLabel]}
      >
        {busy ? "Working…" : label}
      </Text>
    </Pressable>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    button: {
      minHeight: spacing.touchTarget,
      paddingHorizontal: 12,
      paddingVertical: 8,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.button,
    },
    primary: { backgroundColor: colors.bluePressed },
    outline: { backgroundColor: colors.surface },
    disabled: { backgroundColor: colors.divider },
    pressedPrimary: { backgroundColor: colors.blueDeep },
    pressed: { backgroundColor: colors.divider },
    label: {
      color: colors.ink,
      fontFamily: fonts.semibold,
      fontSize: 15,
      lineHeight: 20,
      textAlign: "center",
    },
    primaryLabel: { color: colors.onAccent },
    quietLabel: { color: colors.muted },
  }),
);
