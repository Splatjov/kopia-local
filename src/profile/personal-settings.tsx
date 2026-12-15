import { useEffect, useState } from "react";
import { Alert, Image, Linking, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { reloadAppAsync } from "expo";
import { Trash2 } from "@sketchyicons/react-native";
import { cacheStorage } from "@/cache/cache-storage";
import { requestReset } from "@/local/app-data";
import { router } from "expo-router";
import { useSession } from "@/auth/use-session";
import { DrawnButton } from "@/components/drawn-button";
import { useSocial } from "@/social/social-provider";
import { revokeWallet } from "@/wallet/client";
import { useWallet } from "@/wallet/use-wallet";
import { ThemeSettings } from "@/theme/theme-settings";
import { fonts, themed } from "@/theme/tokens";
import { choosePhoto, removePhoto } from "./photo";
import { useProfile } from "./profile-provider";

function splitWalletName(value: string): [string, string] {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized) return ["", ""];
  if (normalized.includes(",")) {
    const [last, ...first] = normalized.split(",");
    return [first.join(",").trim(), last.trim()];
  }
  const parts = normalized.split(" ");
  return parts.length === 1 ? [parts[0] ?? "", ""] : [parts.slice(0, -1).join(" "), parts.at(-1) ?? ""];
}

export function PersonalSettings({ onClose }: { onClose: () => void }) {
  const styles = useStyles();

  const { profile, displayName, save } = useProfile();
  const { isAuthenticated, signOut } = useSession();
  const walletApi = useWallet();
  const social = useSocial();
  const [server, setServer] = useState("");
  const [email, setEmail] = useState("");
  const walletName = walletApi.session?.user.fullName ?? walletApi.wallet?.cards?.[0]?.personName ?? profile.chosenName;
  const [name, setName] = useState(() => splitWalletName(walletName));
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setName(splitWalletName(walletName)), [walletName]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const resetDisabled = resetting || busy || walletApi.isRestoring || walletApi.isBusy || walletApi.isPaying;
  const confirmReset = () => {
    if (resetDisabled) return;
    const message =
      "This permanently removes saved sign-ins, your Social identity and collection, photos, academic data, wallet data and settings from this device. You can’t undo this." +
      (walletApi.session
        ? "\n\nWe’ll disconnect your wallet and revoke outgoing balance shares first. This requires a connection."
        : "");
    const clear = async (localOnly = false) => {
      setResetting(true);
      setResetError(false);
      const session = walletApi.session;
      let needsRevocation = Boolean(session && !localOnly);
      try {
        await requestReset(
          cacheStorage,
          () => reloadAppAsync("Clear local data"),
          session && !localOnly
            ? async () => {
                await revokeWallet(session);
                needsRevocation = false;
              }
            : undefined,
        );
      } catch {
        setResetting(false);
        if (!needsRevocation) return setResetError(true);
        Alert.alert(
          "Balance shares may still be active",
          "The server didn’t confirm revocation. Try again online, or clear this device only. If you clear now, others may still use your balance until you reconnect and revoke access.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Try again", onPress: () => void clear() },
            { text: "Clear device only", style: "destructive", onPress: () => void clear(true) },
          ],
        );
      }
    };
    if (Platform.OS === "web") {
      if (window.confirm("Clear all data?\n\n" + message)) void clear();
      return;
    }
    Alert.alert("Clear all data?", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Clear all data", style: "destructive", onPress: () => void clear() },
    ]);
  };
  const saveName = () =>
    run(async () => {
      const [first, last] = name.map((part) => part.trim());
      if (!first || !last) throw new Error("Enter a first and last name.");
      await walletApi.updateName(first, last);
      await save({ ...profile, chosenName: `${first} ${last}` });
    });
  const photo = () =>
    run(async () => {
      const uri = await choosePhoto();
      if (!uri) return;
      await save({ ...profile, photoUri: uri });
      if (profile.photoUri) removePhoto(profile.photoUri);
    });

  return (
    <View style={styles.settings}>
      <View style={styles.identity}>
        {profile.photoUri ? (
          <Image source={{ uri: profile.photoUri }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.initials]}>
            <Text style={styles.name}>
              {displayName
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")}
            </Text>
          </View>
        )}
        <Text style={[styles.name, styles.fill]}>{displayName}</Text>
      </View>

      <View style={styles.fields}>
        {walletApi.session ? (
          <>
            <Text accessibilityRole="header" style={styles.heading}>
              Name on campus card
            </Text>
            <TextInput
              value={name[0]}
              onChangeText={(first) => setName(([, last]) => [first, last])}
              maxLength={100}
              autoCapitalize="words"
              autoComplete="given-name"
              placeholder="First name"
              accessibilityLabel="First name on campus card"
              editable={!busy}
              style={styles.input}
            />
            <TextInput
              value={name[1]}
              onChangeText={(last) => setName(([first]) => [first, last])}
              maxLength={100}
              autoCapitalize="words"
              autoComplete="family-name"
              placeholder="Last name"
              accessibilityLabel="Last name on campus card"
              editable={!busy}
              style={styles.input}
            />
            <Text style={styles.detail}>This also changes your name with your payment provider.</Text>
            <DrawnButton label="Save name" variant="outline" disabled={busy} onPress={() => void saveName()} />
          </>
        ) : null}
        <DrawnButton
          label={profile.photoUri ? "Change photo" : "Add photo"}
          variant="quiet"
          disabled={busy}
          onPress={() => void photo()}
        />
        {profile.photoUri ? (
          <DrawnButton
            label="Remove photo"
            variant="quiet"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const previousPhoto = profile.photoUri;
                await save({ ...profile, photoUri: undefined });
                if (previousPhoto) removePhoto(previousPhoto);
              })
            }
          />
        ) : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.detail, styles.error]}>
          {error}
        </Text>
      ) : null}

      <ThemeSettings />
      {Platform.OS !== "web" ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>
            Social
          </Text>
          <Setting
            label="Allow Bump"
            detail="Nearby users can see your name over Bluetooth only while Bump is open. Turning it off keeps your cards."
            value={social.allowBump}
            disabled={!social.ready || social.savingBump}
            onValueChange={(enabled) => void social.changeBump(enabled)}
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          Payments
        </Text>
        {walletApi.session ? (
          <>
            <Text selectable style={styles.detail}>
              Connected to {walletApi.session.serverUrl}
            </Text>
            <Setting
              label="Hide wallet activity"
              detail="Hides your balance and transactions."
              value={profile.hideBalance ?? false}
              disabled={busy}
              onValueChange={(hideBalance) => void run(() => save({ ...profile, hideBalance }))}
            />
            <Setting
              label="Instant Scan & Pay"
              detail="Pay as soon as you scan a terminal QR code."
              value={profile.instantPayments !== false}
              disabled={busy}
              onValueChange={(instantPayments) => void run(() => save({ ...profile, instantPayments }))}
            />
          </>
        ) : (
          <>
            <Text style={styles.detail}>
              Payments are off. To enable payments and your digital card, enter the HTTPS address of a server authorized
              to access the dining payment API.
            </Text>
            <TextInput
              autoCorrect={false}
              autoCapitalize="none"
              keyboardType="url"
              autoComplete="off"
              accessibilityLabel="Payment server address"
              placeholder="https://wallet.example.org"
              style={styles.input}
              value={server}
              onChangeText={setServer}
              editable={!walletApi.isBusy}
              maxLength={300}
            />
            <TextInput
              autoCorrect={false}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              accessibilityLabel="Wallet email"
              placeholder="Wallet email"
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              editable={!walletApi.isBusy}
              maxLength={320}
            />
            <Text style={styles.detail}>
              Only connect a server you trust. It will handle your wallet sign-in, balance, card and payment requests.
              Other users of this server can see your wallet name and masked email when sharing a balance. Your
              CampusNet login stays on this device.
            </Text>
            <DrawnButton
              label="Connect payment server"
              variant="outline"
              busy={walletApi.isBusy}
              disabled={walletApi.isRestoring || !server.trim() || !email.trim()}
              onPress={() =>
                void walletApi
                  .link(server, email)
                  .then(() => {
                    setServer("");
                    setEmail("");
                  })
                  .catch(() => undefined)
              }
            />
          </>
        )}
        {walletApi.error ? (
          <Text accessibilityRole="alert" style={[styles.detail, styles.error]}>
            {walletApi.error}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          Accounts
        </Text>
        <DrawnButton
          label={isAuthenticated ? "Disconnect CampusNet" : "Connect CampusNet"}
          variant="quiet"
          onPress={() => {
            if (isAuthenticated) {
              Alert.alert("Disconnect CampusNet?", "Saved academic data will be removed from this device.", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Disconnect",
                  style: "destructive",
                  onPress: () => void signOut(),
                },
              ]);
            } else {
              onClose();
              router.push("/login");
            }
          }}
        />
        {walletApi.session ? (
          <DrawnButton
            label="Disconnect payment server"
            disabled={walletApi.isPaying}
            variant="quiet"
            onPress={() =>
              Alert.alert(
                "Disconnect payment server?",
                "This removes your card and payment tools from the device. The server must confirm sign-out to revoke your outgoing shares.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Unlink",
                    style: "destructive",
                    onPress: () => void walletApi.unlink(),
                  },
                ],
              )
            }
          />
        ) : null}
        <DrawnButton label="System settings" variant="outline" onPress={() => void Linking.openSettings()} />
        <Text style={styles.detail}>
          Academic data stays on this device. Any connected payment server has its own data retention policy.
        </Text>
      </View>
      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: resetDisabled, busy: resetting }}
          disabled={resetDisabled}
          onPress={confirmReset}
          style={({ pressed }) => [styles.reset, { opacity: pressed || resetDisabled ? 0.55 : 1 }]}
        >
          <Trash2 size={20} color={styles.error.color} />
          <Text style={[styles.heading, styles.error]}>{resetting ? "Clearing data…" : "Clear all data"}</Text>
        </Pressable>
        {resetError ? (
          <Text accessibilityRole="alert" style={[styles.detail, styles.error]}>
            Restart KOPIA Local to finish clearing data. If your data is still here, try again.
          </Text>
        ) : null}
        <Text style={styles.detail}>KOPIA Local {Constants.expoConfig?.version}</Text>
      </View>
    </View>
  );
}

function Setting({
  label,
  detail,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  detail: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const styles = useStyles();

  return (
    <View style={styles.setting}>
      <View style={styles.fill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={detail}
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    settings: { gap: 18 },
    identity: { flexDirection: "row", alignItems: "center", gap: 14 },
    avatar: { width: 56, height: 56, borderRadius: 28 },
    initials: {
      backgroundColor: colors.marker,
      alignItems: "center",
      justifyContent: "center",
    },
    name: { fontFamily: fonts.semibold, fontSize: 20, color: colors.ink },
    fields: { gap: 8 },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      minHeight: 44,
      fontFamily: fonts.regular,
      fontSize: 16,
      color: colors.ink,
    },
    section: {
      borderTopWidth: 1,
      borderTopColor: colors.line,
      paddingTop: 16,
      gap: 12,
    },
    heading: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
    setting: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 44,
      gap: 12,
    },
    fill: { flex: 1 },
    label: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
    detail: {
      fontFamily: fonts.regular,
      fontSize: 12,
      lineHeight: 17,
      color: colors.muted,
    },
    reset: {
      minHeight: 48,
      borderRadius: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.errorWash,
    },
    error: { color: colors.error },
  }),
);
