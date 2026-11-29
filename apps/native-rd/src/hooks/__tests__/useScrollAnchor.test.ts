import { renderHook, act } from "@testing-library/react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { useScrollAnchor } from "../useScrollAnchor";

const scrollEvent = (y: number) =>
  ({
    nativeEvent: { contentOffset: { x: 0, y } },
  }) as unknown as NativeSyntheticEvent<NativeScrollEvent>;

function setup() {
  const { result } = renderHook(() => useScrollAnchor());
  const scrollTo = jest.fn();
  (result.current.scrollRef as { current: unknown }).current = { scrollTo };
  return { result, scrollTo };
}

describe("useScrollAnchor (#875)", () => {
  it("scrolls by the element's move from the current offset", () => {
    const { result, scrollTo } = setup();
    act(() => result.current.onScroll(scrollEvent(200)));
    act(() => result.current.keepInPlace(150));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 350, animated: false });
    // The new offset is the base for the next tap, even before onScroll fires.
    act(() => result.current.keepInPlace(-100));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 250, animated: false });
  });

  it("never scrolls above the top", () => {
    const { result, scrollTo } = setup();
    act(() => result.current.onScroll(scrollEvent(40)));
    act(() => result.current.keepInPlace(-100));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
  });

  it("does nothing when the element didn't move", () => {
    const { result, scrollTo } = setup();
    act(() => result.current.keepInPlace(0));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
