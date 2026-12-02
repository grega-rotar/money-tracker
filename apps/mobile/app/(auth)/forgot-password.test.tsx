import { fireEvent, render, screen } from "@testing-library/react-native";
import { mockFetch } from "../../test/mock-fetch";
import ForgotPasswordScreen from "./forgot-password";
import LoginScreen from "./login";
import ResetPasswordScreen from "../reset-password";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: (...a: unknown[]) => mockPush(...a) },
  useLocalSearchParams: () => ({ token: "reset-token-123" }),
}));

const SENT = "If an account exists for that email, we sent a reset link.";

describe("Forgot password", () => {
  it("is linked from the Log in screen", async () => {
    mockFetch({});
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByText("Forgot password?"));
    expect(mockPush).toHaveBeenCalledWith("/forgot-password");
  });

  it("has one email field and always shows the same message after submit", async () => {
    for (const [email, status] of [
      ["ana@example.test", 200],
      ["nobody@example.test", 200],
      ["ana@example.test", 429],
    ] as const) {
      const calls = mockFetch({ "POST /api/auth/request-password-reset": { status, body: { status: true } } });
      const view = await render(<ForgotPasswordScreen />);
      expect(screen.getAllByLabelText(/./).filter((n) => n.type === "TextInput")).toHaveLength(1);
      await fireEvent.changeText(screen.getByLabelText("Email"), email);
      await fireEvent.press(screen.getByRole("button", { name: "Send reset link" }));
      expect(await screen.findByText(SENT)).toBeOnTheScreen();
      expect(screen.getByTestId("clink-cheer", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
      expect(calls.find((c) => c.path === "/api/auth/request-password-reset")?.body).toMatchObject({ email });
      await view.unmount();
    }
  });
});

describe("Reset password", () => {
  it("shows Passwords don't match for two different passwords and sends no request", async () => {
    const calls = mockFetch({});
    await render(<ResetPasswordScreen />);
    await fireEvent.changeText(screen.getByLabelText("New password"), "new-horse-battery-7");
    await fireEvent.changeText(screen.getByLabelText("Confirm password"), "new-horse-battery-8");
    await fireEvent.press(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Passwords don't match")).toBeOnTheScreen();
    expect(calls.filter((c) => c.path.includes("reset-password"))).toHaveLength(0);
  });

  it("sends the token and shows Password changed", async () => {
    const calls = mockFetch({
      "POST /api/auth/reset-password": { status: 200, body: { status: true } },
      "POST /api/auth/sign-out": { status: 200, body: { success: true } },
    });
    await render(<ResetPasswordScreen />);
    await fireEvent.changeText(screen.getByLabelText("New password"), "new-horse-battery-7");
    await fireEvent.changeText(screen.getByLabelText("Confirm password"), "new-horse-battery-7");
    await fireEvent.press(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Password changed")).toBeOnTheScreen();
    expect(screen.getByText("You can now log in with your new password.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-cheer", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
    expect(calls.find((c) => c.path === "/api/auth/reset-password")?.body).toEqual({
      newPassword: "new-horse-battery-7",
      token: "reset-token-123",
    });
    // The server ends every session on reset; the app signs out too so Log in is reachable.
    expect(calls.some((c) => c.path === "/api/auth/sign-out")).toBe(true);
  });
});

describe("Forgot password layout (UI-014)", () => {
  it("uses the auth layout and fires the error haptic on an invalid email", async () => {
    const calls = mockFetch({});
    const Haptics = jest.requireMock("expo-haptics");
    jest.mocked(Haptics.notificationAsync).mockClear();
    await render(<ForgotPasswordScreen />);
    expect(screen.getByTestId("app-logo")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Reset your password" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Enter a valid email address")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith("error");
    expect(calls).toHaveLength(0);
  });
});
