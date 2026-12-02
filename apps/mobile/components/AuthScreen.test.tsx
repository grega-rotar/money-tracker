import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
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
});
