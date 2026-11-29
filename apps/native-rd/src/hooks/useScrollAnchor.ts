import { useCallback, useRef } from "react";
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from "react-native";

/**
 * Keeps a tapped element in place when a change above it (a theme preview
 * growing the header or intro copy) pushes it down the screen (#875).
 *
 * Wire `scrollRef` + `onScroll` onto the ScrollView and hand `keepInPlace` to
 * the child that measured how far its element moved; the scroll offset absorbs
 * the move so the element stays under the finger.
 */
export function useScrollAnchor() {
  const scrollRef = useRef<ScrollView>(null);
  const offsetY = useRef(0);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetY.current = e.nativeEvent.contentOffset.y;
  }, []);

  const keepInPlace = useCallback((dy: number) => {
    if (!Number.isFinite(dy) || dy === 0) return;
    const y = Math.max(0, offsetY.current + dy);
    offsetY.current = y;
    scrollRef.current?.scrollTo({ y, animated: false });
  }, []);

  return { scrollRef, onScroll, keepInPlace };
}
