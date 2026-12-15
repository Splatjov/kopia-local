import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
  useWindowDimensions,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeading } from "@/components/screen-heading";
import { DrawnButton } from "@/components/drawn-button";
import { SketchUnderline } from "@/components/drawably-native";
import { Mark } from "@/social/book-icons";
import { CardDeck } from "@/social/card-deck";
import { FriendRow } from "@/social/friend-row";
import { ProfileEditor } from "@/social/profile-editor";
import { PortraitSheet, useDemoFriends } from "@/social/collection-profiles";
import { findFriends, indexFriends, type CollectionProfile } from "@/social/directory";
import { useSocial } from "@/social/social-provider";
import { useStars } from "@/social/use-stars";
import { fonts, spacing, themed, useTheme } from "@/theme/tokens";

const keyOf = (profile: CollectionProfile) => profile.id;
export default function SocialRoute() {
  const { colors, isDark } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 390 || fontScale > 1.08;
  const styles = useStyles();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { myCard, portrait, contacts, removeContact, loadFailed, retryLoad } = useSocial();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { friends, hideDemo } = useDemoFriends();
  const { stars, toggle, forget, ready } = useStars();
  const [edit, setEdit] = useState(false);
  const [searching, setSearching] = useState(false);
  const [onlyStars, setOnlyStars] = useState(false);
  const listMoved = useRef(false);
  const [listOnly, setListOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [jump, setJump] = useState<{ id: string } | null>(null);
  const selected = useRef<string | undefined>(undefined);
  const list = useRef<FlatList<CollectionProfile>>(null);
  const reduced = useReducedMotion();
  const people = useMemo<CollectionProfile[]>(
    () => [...contacts.map((item) => item.card), ...friends],
    [contacts, friends],
  );
  const cards = useMemo(() => (myCard ? [myCard, ...people] : []), [myCard, people]);
  const directory = useMemo(() => indexFriends(people), [people]);
  const rows = useMemo(() => findFriends(directory, query, onlyStars, stars), [directory, query, onlyStars, stars]);
  const select = useCallback((id: string) => {
    selected.current = id;
  }, []);
  const choose = useCallback(
    (id: string) => {
      Keyboard.dismiss();
      setSearching(false);
      setListOnly(false);
      setQuery("");
      selected.current = id;
      listMoved.current = false;
      setJump({ id });
      list.current?.scrollToOffset({ offset: 0, animated: !reduced && !searching });
    },
    [reduced, searching],
  );
  useEffect(() => {
    if (focus && people.some((card) => card.id === focus)) {
      router.setParams({ focus: undefined });
      choose(focus);
    }
  }, [choose, focus, people]);
  const manage = useCallback(
    (card: CollectionProfile) => {
      if (card.id === myCard?.id) {
        setEdit(true);
        return;
      }
      if (card.id.startsWith("demo:")) {
        const hide = (id?: string) => {
          forget(id ?? "demo:");
          hideDemo(id);
        };
        return Alert.alert(card.name, "Demo profiles only appear in your collection.", [
          { text: "Remove this demo", onPress: () => hide(card.id) },
          { text: "Remove all demos", style: "destructive", onPress: () => hide() },
          { text: "Cancel", style: "cancel" },
        ]);
      }
      Alert.alert(
        "Remove " + card.name + "?",
        "This removes the profile from your collection. Manage balance shares separately in Wallet.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              forget(card.id);
              removeContact(card.id);
            },
          },
        ],
      );
    },
    [forget, hideDemo, myCard?.id, removeContact],
  );
  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<CollectionProfile>) => (
      <FriendRow card={item} favourite={stars.has(item.id)} onChoose={choose} onStar={toggle} />
    ),
    [choose, stars, toggle],
  );
  const goToMine = () => {
    if (!myCard) return;
    if (!listOnly && !listMoved.current && (!selected.current || selected.current === myCard.id)) setEdit(true);
    else choose(myCard.id);
  };
  const closeSearch = () => {
    Keyboard.dismiss();
    setQuery("");
    setSearching(false);
    if (!listOnly) setJump({ id: selected.current ?? cards[0]?.id ?? "" });
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const changeView = () => {
    if (listOnly) setJump({ id: selected.current ?? cards[0]?.id ?? "" });
    setListOnly(!listOnly);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const startSearch = () => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    setSearching(true);
  };
  if (loadFailed)
    return (
      <View style={[styles.page, styles.empty, { justifyContent: "center", alignItems: "center", gap: 12 }]}>
        <Text accessibilityRole="alert" style={styles.hint}>
          Couldn’t open the cards on this device.
        </Text>
        <DrawnButton label="Try again" onPress={retryLoad} />
      </View>
    );
  if (!myCard || !ready)
    return (
      <View style={[styles.page, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.blue} />
      </View>
    );
  return (
    <PortraitSheet>
      <View style={[styles.page, { paddingTop: top + spacing.screenTop }]}>
        <View
          style={[
            styles.heading,
            { paddingLeft: spacing.screenGutter + left, paddingRight: spacing.screenGutter + right },
          ]}
        >
          {searching ? (
            <View style={styles.search}>
              <Mark name="search" color={colors.muted} />
              <TextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                placeholder={compact ? "Search friends" : "Name, major, college…"}
                accessibilityLabel="Search friends"
                placeholderTextColor={colors.muted}
                style={styles.input}
                onSubmitEditing={() => {
                  if (rows.length === 1) choose(rows[0]!.id);
                }}
              />
              {query ? (
                <Pressable
                  hitSlop={9}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setQuery("")}
                >
                  <Mark name="close" size={18} />
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" hitSlop={6} onPress={closeSearch}>
                <Text style={styles.action}>Cancel</Text>
              </Pressable>
            </View>
          ) : (
            <ScreenHeading
              title="social"
              action={
                <View style={[styles.actions, compact && { gap: 7 }]}>
                  <Pressable accessibilityRole="button" onPress={goToMine} style={styles.mine}>
                    <Text maxFontSizeMultiplier={1.2} style={styles.action}>
                      My card
                    </Text>
                  </Pressable>
                  <DrawnButton
                    label={compact ? "Bump" : "Bump phones"}
                    onPress={() => router.push("/bump")}
                    style={styles.bump}
                  />
                </View>
              }
            />
          )}
        </View>
        <FlatList
          ref={list}
          onScrollEndDrag={(event) => {
            listMoved.current = event.nativeEvent.contentOffset.y > 24;
          }}
          onMomentumScrollEnd={(event) => {
            listMoved.current = event.nativeEvent.contentOffset.y > 24;
          }}
          data={rows}
          keyExtractor={keyOf}
          renderItem={renderRow}
          initialNumToRender={9}
          maxToRenderPerBatch={7}
          windowSize={6}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          contentContainerStyle={{ paddingBottom: Platform.OS === "ios" ? Math.max(115, bottom + 24) : bottom + 32 }}
          ListHeaderComponent={
            <>
              {!searching && !listOnly ? (
                <CardDeck
                  cards={cards}
                  portrait={portrait}
                  stars={stars}
                  jump={jump}
                  onSelect={select}
                  onAction={manage}
                  onStar={toggle}
                />
              ) : null}
              <View style={styles.directory}>
                <View>
                  <Text accessibilityRole="header" maxFontSizeMultiplier={1.25} style={styles.title}>
                    {onlyStars ? "Starred" : "Friends"} <Text style={styles.count}>{rows.length}</Text>
                  </Text>
                  <SketchUnderline style={styles.underline} color={colors.marker} seed={311} />
                </View>
                <View style={{ flex: 1 }} />
                {!searching && people.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Search friends"
                    onPress={startSearch}
                    style={styles.headerIcon}
                  >
                    <Mark name="search" />
                  </Pressable>
                ) : null}
                {people.length ? (
                  <Pressable
                    style={styles.filter}
                    accessibilityRole="button"
                    accessibilityLabel={onlyStars ? "Show all friends" : "Show favourites"}
                    accessibilityState={{ selected: onlyStars }}
                    onPress={() => setOnlyStars((old) => !old)}
                  >
                    <Mark name="star" size={19} color={isDark ? colors.blue : colors.bluePressed} filled={onlyStars} />
                    {!compact ? <Text style={styles.filterText}>{onlyStars ? "All friends" : "Starred"}</Text> : null}
                  </Pressable>
                ) : null}
                {!searching && people.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={listOnly ? "Show card deck" : "Show list only"}
                    onPress={changeView}
                    style={styles.find}
                  >
                    <Mark name={listOnly ? "deck" : "list"} size={23} />
                  </Pressable>
                ) : null}
              </View>
            </>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.hint}>
                {!people.length
                  ? "Open Bump on both phones to exchange your first cards."
                  : query
                    ? "No friends match this search."
                    : "Tap a star to keep a friend here."}
              </Text>
              {people.length ? (
                <Pressable
                  onPress={() => {
                    setOnlyStars(false);
                    setQuery("");
                  }}
                  style={styles.mine}
                  accessibilityRole="button"
                >
                  <Text style={styles.action}>Show all friends</Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
        {edit ? <ProfileEditor card={myCard} close={() => setEdit(false)} /> : null}
      </View>
    </PortraitSheet>
  );
}
const useStyles = themed(({ colors, isDark }) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.paper },
    heading: { paddingBottom: 8 },
    // Center the 44 pt controls on the standard 38 pt tab heading.
    actions: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: -3 },
    headerIcon: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
    action: { fontFamily: fonts.medium, fontSize: 15, color: isDark ? colors.blue : colors.bluePressed },
    mine: { minHeight: 44, justifyContent: "center" },
    bump: { minHeight: 43, paddingHorizontal: 12 },
    directory: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 22,
      minHeight: 52,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    title: { fontFamily: fonts.semibold, fontSize: 23, color: colors.ink, letterSpacing: -0.9 },
    count: { fontSize: 21, fontFamily: fonts.serif, color: isDark ? colors.blue : colors.bluePressed },
    underline: { position: "absolute", width: "auto", left: -1, right: -3, bottom: -4 },
    filter: {
      minWidth: 44,
      justifyContent: "center",
      minHeight: 44,
      alignItems: "center",
      flexDirection: "row",
      gap: 5,
      paddingHorizontal: 7,
    },
    filterText: { fontFamily: fonts.medium, fontSize: 14, color: isDark ? colors.blue : colors.bluePressed },
    find: { width: 44, height: 44, justifyContent: "center", alignItems: "center", marginRight: -9 },
    search: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12 },
    input: { flex: 1, fontSize: 16, fontFamily: fonts.regular, color: colors.ink, paddingVertical: 10 },
    hint: {
      fontFamily: fonts.regular,
      color: colors.muted,
      fontSize: 15,
      lineHeight: 22,
      textAlign: "center",
      marginHorizontal: 26,
    },
    empty: { alignItems: "center", paddingVertical: 23, gap: 4 },
  }),
);
