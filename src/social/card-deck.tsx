import * as Haptics from "expo-haptics";
import { memo, useEffect, useRef, useCallback } from "react";
import { type FlatList, Platform, useWindowDimensions, type ListRenderItemInfo } from "react-native";
import Animated, { useSharedValue, useAnimatedScrollHandler, useReducedMotion } from "react-native-reanimated";
import { CollectionCard } from "./collection-card";
import type { CollectionProfile } from "./directory";
type DeckProps = {
  cards: CollectionProfile[];
  portrait?: string;
  stars: ReadonlySet<string>;
  jump: { id: string } | null;
  onAction: (card: CollectionProfile) => void;
  onStar: (id: string) => void;
  onSelect: (id: string) => void;
};
const keyOf = (item: CollectionProfile) => item.id;
export const CardDeck = memo(function CardDeck({
  cards,
  portrait,
  stars,
  jump,
  onAction,
  onStar,
  onSelect,
}: DeckProps) {
  const { width, height } = useWindowDimensions();
  // Keep the 63 × 88 trading card format, with a peek at the next print.
  const step = Math.round(Math.min(width * 0.79, Math.max(266, height * 0.35), 350)) + 14;
  const deck = useRef<FlatList<CollectionProfile>>(null);
  const reduced = useReducedMotion();
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scroll.value = event.contentOffset.x;
  });
  const index = useRef(0);
  const current = useRef<string | undefined>(undefined);
  const previousJump = useRef<DeckProps["jump"]>(null);
  const lastStep = useRef(step);
  // Native snapping decides the page. Only external jumps or a changed order need a command.
  useEffect(() => {
    const requested = jump !== previousJump.current;
    const id = requested ? jump?.id : current.current;
    const next = id
      ? Math.max(
          0,
          cards.findIndex((c) => c.id === id),
        )
      : 0;
    const distance = Math.abs(next - index.current);
    if (distance || lastStep.current !== step) {
      const animated = !reduced && requested && distance <= 2 && lastStep.current === step;
      deck.current?.scrollToOffset({ offset: next * step, animated });
      if (!animated) scroll.value = next * step;
    }
    index.current = next;
    current.current = cards[next]?.id;
    if (current.current) onSelect(current.current);
    lastStep.current = step;
    previousJump.current = jump;
  }, [cards, jump, step, reduced, scroll, onSelect]);
  const render = useCallback(
    ({ item, index: i }: ListRenderItemInfo<CollectionProfile>) => (
      <CollectionCard
        card={item}
        index={i}
        scroll={scroll}
        step={step}
        portrait={i === 0 ? portrait : undefined}
        favourite={stars.has(item.id)}
        onStar={onStar}
        onAction={onAction}
      />
    ),
    [onAction, onStar, portrait, scroll, stars, step],
  );
  return (
    <Animated.FlatList
      ref={deck}
      horizontal
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      data={cards}
      style={{ flexGrow: 0 }}
      keyExtractor={keyOf}
      contentContainerStyle={{ paddingHorizontal: (width - step) / 2 }}
      snapToInterval={step}
      decelerationRate="fast"
      directionalLockEnabled
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={onScroll}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={5}
      removeClippedSubviews={false}
      getItemLayout={(_, i) => ({ length: step, offset: i * step, index: i })}
      onMomentumScrollEnd={(event) => {
        const next = Math.round(event.nativeEvent.contentOffset.x / step);
        const card = cards[next];
        if (!card || index.current === next) return;
        index.current = next;
        current.current = card.id;
        onSelect(card.id);
        if (!reduced && Platform.OS !== "web") void Haptics.selectionAsync().catch(() => undefined);
      }}
      renderItem={render}
    />
  );
});
