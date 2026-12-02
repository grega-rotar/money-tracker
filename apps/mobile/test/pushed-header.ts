import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { palettes } from "../lib/theme";
import { type } from "../lib/tokens";

/** Scrolls the Screen's ScrollView to `y`. */
export async function scrollScreenTo(y: number) {
  await fireEvent.scroll(screen.getByTestId("screen-scroll"), {
    nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: 2000 }, layoutMeasurement: { width: 390, height: 700 } },
  });
}

/**
 * PRD UI-006: a pushed screen's in-body title is a `header` in title1, and a 2 px `outline`
 * divider (`header-divider`) shows under the header only while scrolled past 8.
 */
export async function expectPushedHeader(title: string) {
  const heading = screen.getByRole("header", { name: title });
  expect(StyleSheet.flatten(heading.props.style)).toMatchObject({
    fontFamily: type.title1.fontFamily,
    fontSize: 28,
    lineHeight: 34,
  });
  expect(screen.queryByTestId("header-divider")).toBeNull();
  await scrollScreenTo(20);
  expect(StyleSheet.flatten(screen.getByTestId("header-divider").props.style)).toMatchObject({
    height: 2,
    backgroundColor: palettes.light.outline,
  });
  await scrollScreenTo(8);
  expect(screen.queryByTestId("header-divider")).toBeNull();
  await scrollScreenTo(20);
  await scrollScreenTo(0);
  expect(screen.queryByTestId("header-divider")).toBeNull();
}
