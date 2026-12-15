import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DrawnButton } from "@/components/drawn-button";
import { fonts, themed, useTheme } from "@/theme/tokens";
import { ContactAvatar } from "./components";
import { PHOTO_LIMIT, type CardDetails, type ProfileCard } from "./protocol";
import { useSocial } from "./social-provider";

const inputs = [
  ["name", "Name", "Your name", 60],
  ["year", "Year", "e.g. 2028 or Year 2", 16],
  ["major", "Major", "Your programme", 60],
  ["college", "College", "Your college", 40],
  ["instagram", "Instagram", "@username", 32],
  ["telegram", "Telegram", "@username", 32],
  ["linkedin", "LinkedIn", "linkedin.com/in/username", 64],
] as const;

async function preparePortrait(asset: ImagePicker.ImagePickerAsset) {
  const context = ImageManipulator.manipulate(asset.uri);
  const side = Math.min(asset.width, asset.height);
  if (asset.width !== asset.height)
    context.crop({
      originX: Math.floor((asset.width - side) / 2),
      originY: Math.floor((asset.height - side) / 2),
      width: side,
      height: side,
    });
  if (side > 1280) context.resize({ width: 1280 });
  const source = await context.renderAsync();
  const full = await source.saveAsync({ format: SaveFormat.JPEG, compress: 0.93, base64: true });
  if (!full.base64) throw new Error("Choose another photo.");
  // Resample from the HD source, never from an already compressed preview.
  for (const [size, compress] of [
    [720, 0.84],
    [640, 0.76],
    [540, 0.72],
    [448, 0.68],
    [352, 0.63],
    [256, 0.6],
  ] as const) {
    const output = await ImageManipulator.manipulate(source)
      .resize({ width: Math.min(side, size) })
      .renderAsync();
    const preview = await output.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    if (preview.base64 && preview.base64.length <= PHOTO_LIMIT) return { jpeg: full.base64, photo: preview.base64 };
  }
  throw new Error("Try a different photo.");
}
export function ProfileEditor({ card, close }: { card: ProfileCard; close: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const { saveProfile, portrait } = useSocial();
  const [jpeg, setJpeg] = useState(portrait);
  const [details, set] = useState<CardDetails>(card);
  const [busy, setBusy] = useState(false);
  const photo = async () => {
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (!result.canceled) {
        const { photo, jpeg } = await preparePortrait(result.assets[0]);
        setJpeg(jpeg);
        set((current) => ({ ...current, photo }));
      }
    } catch {
      Alert.alert("Photo unavailable", "Choose another photo or check photo access in Settings.");
    } finally {
      setBusy(false);
    }
  };
  async function save() {
    if (busy) return;
    if (!details.name.trim()) return Alert.alert("Enter a name");
    try {
      const handle = (value?: string) =>
        value
          ?.trim()
          .replace(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/|t\.me\/|linkedin\.com\/in\/)|^@/iu, "")
          .split(/[/?#]/u)[0];
      setBusy(true);
      await saveProfile(
        {
          ...details,
          instagram: handle(details.instagram),
          telegram: handle(details.telegram),
          linkedin: handle(details.linkedin),
        },
        jpeg,
      );
      close();
    } catch (error) {
      setBusy(false);
      Alert.alert("Check your card", error instanceof Error ? error.message : "Try again.");
    }
  }
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={10}>
            <Text style={styles.action}>Cancel</Text>
          </Pressable>
          <Text style={styles.title}>My profile</Text>
          <Pressable accessibilityRole="button" onPress={save} disabled={busy} hitSlop={10}>
            <Text style={styles.action}>Save</Text>
          </Pressable>
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Pressable accessibilityRole="button" onPress={photo} disabled={busy} style={styles.photo}>
              <ContactAvatar card={{ ...card, ...details, photo: jpeg ?? details.photo }} size={132} />
              <Text style={styles.action}>{busy ? "Preparing…" : details.photo ? "Change photo" : "Choose photo"}</Text>
            </Pressable>
            {details.photo ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setJpeg(undefined);
                  set({ ...details, photo: undefined });
                }}
                style={styles.photo}
              >
                <Text style={styles.meta}>Remove photo</Text>
              </Pressable>
            ) : null}
            {inputs.map(([key, label, placeholder, limit], index) => (
              <View key={key} style={{ gap: 6 }}>
                <Text style={styles.label}>{label}</Text>
                <TextInput
                  value={details[key] ?? ""}
                  accessibilityLabel={label}
                  autoCapitalize={index > 3 ? "none" : "words"}
                  autoCorrect={false}
                  maxLength={index > 3 ? 160 : limit}
                  style={styles.input}
                  placeholder={placeholder}
                  placeholderTextColor={colors.muted}
                  onChangeText={(value) => set((current) => ({ ...current, [key]: value }))}
                />
              </View>
            ))}
            <Text style={styles.meta}>
              Open Bump on both phones to swap profiles. Bump again to send changes. Your full-size photo stays on this
              device.
            </Text>
            <DrawnButton label="Save profile" onPress={save} disabled={busy} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.paper },
    body: { padding: 22, gap: 16, paddingBottom: 40 },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 18 },
    title: { fontFamily: fonts.semibold, fontSize: 19, color: colors.ink },
    photo: { alignItems: "center", gap: 6 },
    action: { fontFamily: fonts.semibold, fontSize: 16, color: colors.blue },
    label: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    meta: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
    input: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 14,
      color: colors.ink,
      fontFamily: fonts.regular,
      fontSize: 16,
    },
  }),
);
