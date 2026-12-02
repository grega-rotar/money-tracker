import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as Reanimated from "react-native-reanimated";
import { StyleSheet } from "react-native";
import { MotionOverride } from "../../lib/motion";
import { palette } from "../../lib/theme";
import { mockFetch } from "../../test/mock-fetch";
import LoginScreen from "./login";

jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn() },
}));

async function logIn(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText("Email"), email);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
}

const WRONG = { "POST /api/auth/sign-in/email": { status: 401, body: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" } } };

afterEach(() => jest.restoreAllMocks());

describe("Log in screen (UI-014)", () => {
  it("keeps the v1 copy", async () => {
    mockFetch({});
    await render(<LoginScreen />);
    for (const text of ["Log in to Money Tracker", "Welcome back. Your money, at a glance.", "Email", "Password", "Forgot password?", "Log in", "New here? Sign up"]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByRole("header", { name: "Log in to Money Tracker" })).toBeOnTheScreen();
    await logIn("", "correct-horse-9");
    expect(await screen.findByText("Enter a valid email address")).toBeOnTheScreen();
  });

  it("lays out logo, heading, muted body, fields, a full-width lg button, then the links", async () => {
    mockFetch({});
    await render(<LoginScreen />);
    const json = JSON.stringify(screen.toJSON());
    const order = ['"app-logo"', '"Log in to Money Tracker"', '"Welcome back. Your money, at a glance."', '"Email"', '"Password"', '"auth-submit"', '"Forgot password?"', '"New here? Sign up"'].map((s) => json.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen.getByTestId("app-logo").props.style).toMatchObject({ width: 72, height: 72 });
    const heading = screen.getByRole("header", { name: "Log in to Money Tracker" });
    expect(StyleSheet.flatten(heading.props.style)).toMatchObject({ fontSize: 28, lineHeight: 34 });
    expect(StyleSheet.flatten(screen.getByText("Welcome back. Your money, at a glance.").props.style).color).toBe(palette.light.muted);
    expect(StyleSheet.flatten(screen.getByTestId("auth-submit-face").props.style).minHeight).toBe(52);
    expect(StyleSheet.flatten(screen.getByTestId("auth-submit").props.style)?.alignSelf).toBeUndefined();
  });

  it("shows Wrong email or password, fires the error haptic and keeps the form static with motion off", async () => {
    const calls = mockFetch(WRONG);
    jest.mocked(Haptics.notificationAsync).mockClear();
    await render(<LoginScreen />);
    await logIn("ana@example.test", "wrong-password-1");
    expect(await screen.findByText("Wrong email or password")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(calls.find((c) => c.path === "/api/auth/sign-in/email")?.body).toMatchObject({ email: "ana@example.test", password: "wrong-password-1" });
    expect(StyleSheet.flatten(screen.getByTestId("auth-form").props.style).transform).toBeUndefined();
  });

  it("shakes the form ±6 px over 400 ms on a wrong password with motion on", async () => {
    mockFetch(WRONG);
    const seq = jest.spyOn(Reanimated, "withSequence");
    const timing = jest.spyOn(Reanimated, "withTiming");
    await render(
      <MotionOverride value={true}>
        <LoginScreen />
      </MotionOverride>,
    );
    seq.mockClear();
    timing.mockClear();
    await logIn("ana@example.test", "wrong-password-1");
    expect(await screen.findByText("Wrong email or password")).toBeOnTheScreen();
    expect(seq).toHaveBeenCalledTimes(1);
    const steps = timing.mock.calls.filter((c) => c[1]?.duration === 400 / 6);
    expect(steps.map((c) => c[0])).toEqual([-6, 6, -6, 6, -3, 0]);
    expect(steps.reduce((ms, c) => ms + (c[1]?.duration ?? 0), 0)).toBeCloseTo(400);
    expect(StyleSheet.flatten(screen.getByTestId("auth-form").props.style).transform).toEqual([{ translateX: 0 }]);
  });

  it("runs the masked line-rise on the heading with motion on", async () => {
    mockFetch({});
    const shared = jest.spyOn(Reanimated, "useSharedValue");
    const delay = jest.spyOn(Reanimated, "withDelay");
    const timing = jest.spyOn(Reanimated, "withTiming");
    const { easings } = jest.requireActual("../../lib/motion") as typeof import("../../lib/motion");
    await render(
      <MotionOverride value={true}>
        <LoginScreen />
      </MotionOverride>,
    );
    const heading = screen.getByRole("header", { name: "Log in to Money Tracker" });
    expect(heading.props.testID).toBe("rise-heading");
    const lines = screen.getAllByTestId("rise-line");
    expect(lines.map((l) => l.props.children)).toEqual(["Log in to", "Money Tracker"]);
    for (const mask of screen.getAllByTestId("rise-mask")) expect(StyleSheet.flatten(mask.props.style).overflow).toBe("hidden");
    // Each line starts 135% of the 34 px line height down…
    expect(shared.mock.calls.filter((c) => c[0] === 34 * 1.35)).toHaveLength(2);
    // …and rises to 0 over 1050 ms on bezier(.16,1,.3,1), the second line 120 ms later.
    const rises = timing.mock.calls.filter((c) => c[1]?.duration === 1050);
    expect(rises).toHaveLength(2);
    for (const [to, cfg] of rises) {
      expect(to).toBe(0);
      expect(cfg?.easing).toBe(easings.rise);
    }
    expect(delay.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining([0, 120]));
    // The mock renders the first frame: each line sits 135% of its line height down, clipped.
    for (const line of lines) expect(StyleSheet.flatten(line.props.style)).toMatchObject({ fontSize: 28, transform: [{ translateY: 34 * 1.35 }] });
  });

  it("renders the heading static with motion off", async () => {
    mockFetch({});
    const timing = jest.spyOn(Reanimated, "withTiming");
    await render(<LoginScreen />);
    expect(screen.queryByTestId("rise-heading")).toBeNull();
    expect(screen.queryAllByTestId("rise-line")).toHaveLength(0);
    expect(screen.getByRole("header", { name: "Log in to Money Tracker" })).toBeOnTheScreen();
    expect(timing.mock.calls.filter((c) => c[1]?.duration === 1050)).toHaveLength(0);
    await act(async () => undefined);
  });
});
