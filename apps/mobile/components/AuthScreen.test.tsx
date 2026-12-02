import { render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import { palette } from "../lib/theme";
import { AuthScreen } from "./AuthScreen";

describe("AuthScreen", () => {
  it("shows the labelled 72 px app logo above the form", async () => {
    await render(
      <AuthScreen>
        <Text>Log in to Money Tracker</Text>
      </AuthScreen>,
    );
    const logo = screen.getByLabelText("Money Tracker");
    expect(logo.props.testID).toBe("app-logo");
    expect(logo.props.accessibilityRole).toBe("image");
    expect(logo.props.style).toMatchObject({ width: 72, height: 72 });
    expect(screen.getByTestId("logo-svg").props.vbWidth).toBe(1024);
    expect(screen.getByTestId("logo-bg")).toBeTruthy();
    expect(screen.getByText("Log in to Money Tracker")).toBeOnTheScreen();
  });

  it("replaces the logo with the given top element", async () => {
    await render(
      <AuthScreen top={<Text>Done</Text>}>
        <Text>Body</Text>
      </AuthScreen>,
    );
    expect(screen.queryByTestId("app-logo")).toBeNull();
    expect(screen.getByText("Done")).toBeOnTheScreen();
  });

  it("stacks logo, heading, muted subtitle, form and links in a centred 420 column on the background token", async () => {
    await render(
      <AuthScreen title={["Log in to", "Money Tracker"]} subtitle="Welcome back." links={<Text>Link</Text>}>
        <Text>Field</Text>
      </AuthScreen>,
    );
    const json = JSON.stringify(screen.toJSON());
    const order = ['"app-logo"', '"Log in to Money Tracker"', '"Welcome back."', '"Field"', '"Link"'].map((x) => json.indexOf(x));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen.getByRole("header", { name: "Log in to Money Tracker" })).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByText("Welcome back.").props.style).color).toBe(palette.light.muted);
    expect(StyleSheet.flatten(screen.getByTestId("auth-inner").props.style)).toMatchObject({ maxWidth: 420, width: "100%", alignSelf: "center" });
    expect(StyleSheet.flatten(screen.getByTestId("auth-screen").props.style).backgroundColor).toBe(palette.light.background);
    expect(screen.getByTestId("auth-form")).toContainElement(screen.getByText("Field"));
  });
});
