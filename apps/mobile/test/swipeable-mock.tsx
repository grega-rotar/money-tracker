// A stand-in for gesture handler's ReanimatedSwipeable. The real one keeps its action
// panes at `pointerEvents: "none"` until a pan opens them, and Jest cannot drive the pan,
// so tests that press a pane render both panes open next to the row instead. Every
// render's props are recorded so tests can assert the swipe configuration.
import { createElement, useImperativeHandle, type ReactNode, type Ref } from "react";
import { View } from "react-native";

type Render = (progress: unknown, translation: unknown, methods: unknown) => ReactNode;
type Props = { ref?: Ref<unknown>; testID?: string; children?: ReactNode; renderLeftActions?: Render; renderRightActions?: Render } & Record<string, unknown>;

export const swipeableProps: Props[] = [];
export const swipeableMethods = { close: jest.fn(), openLeft: jest.fn(), openRight: jest.fn(), reset: jest.fn() };

const sv = (value: number) => ({ value, get: () => value, set: () => undefined, addListener: () => undefined, removeListener: () => undefined });

export function MockSwipeable({ ref, ...props }: Props) {
  swipeableProps.push(props);
  useImperativeHandle(ref, () => swipeableMethods);
  const { testID, children, renderLeftActions, renderRightActions } = props;
  return createElement(
    View,
    { testID },
    renderLeftActions?.(sv(1), sv(80), swipeableMethods),
    children,
    renderRightActions?.(sv(1), sv(-80), swipeableMethods),
  );
}
