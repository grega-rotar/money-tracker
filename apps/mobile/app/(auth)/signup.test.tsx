import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { authErrorMessage } from "../../lib/auth-errors";
import { mockFetch } from "../../test/mock-fetch";
import SignupScreen from "./signup";

jest.mock("expo-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  router: { replace: jest.fn(), push: jest.fn() },
}));

async function fillAndSubmit(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText("Email"), email);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getByRole("button", { name: "Sign up" }));
}

describe("Sign up form", () => {
  it("shows an inline error for an empty email and makes no network request", async () => {
    const calls = mockFetch({});
    await render(<SignupScreen />);
    jest.mocked(Haptics.notificationAsync).mockClear();
    await fillAndSubmit("", "correct-horse-9");
    expect(await screen.findByText("Enter a valid email address")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(screen.getByRole("header", { name: "Create your account" })).toBeOnTheScreen();
    expect(screen.getByTestId("app-logo")).toBeOnTheScreen();
    expect(calls.filter((c) => c.path.includes("/sign-up"))).toHaveLength(0);
  });

  it("maps PASSWORD_TOO_SHORT from the server", async () => {
    mockFetch({
      "POST /api/auth/sign-up/email": { status: 400, body: { code: "PASSWORD_TOO_SHORT", message: "Password too short" } },
    });
    await render(<SignupScreen />);
    await fillAndSubmit("new@example.test", "short-pw");
    expect(await screen.findByText("Password must be at least 10 characters")).toBeOnTheScreen();
  });

  it("maps the user-already-exists code to Email already registered", async () => {
    mockFetch({
      "POST /api/auth/sign-up/email": {
        status: 422,
        body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", message: "User already exists. Use another email." },
      },
    });
    jest.mocked(Haptics.notificationAsync).mockClear();
    await render(<SignupScreen />);
    await fillAndSubmit("ana@example.test", "correct-horse-9");
    expect(await screen.findByText("Email already registered")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  });

  it("maps 429 to the rate-limit message", async () => {
    mockFetch({ "POST /api/auth/sign-up/email": { status: 429, body: { message: "Too many requests" } } });
    await render(<SignupScreen />);
    await fillAndSubmit("new@example.test", "correct-horse-9");
    expect(await screen.findByText("Too many attempts. Try again in 15 minutes.")).toBeOnTheScreen();
  });

  it("shows Check your email after a successful sign-up", async () => {
    const calls = mockFetch({
      "POST /api/auth/sign-up/email": { status: 200, body: { token: null, user: { email: "new@example.test" } } },
    });
    await render(<SignupScreen />);
    await fillAndSubmit("new@example.test", "correct-horse-9");
    expect(await screen.findByText("Check your email")).toBeOnTheScreen();
    expect(screen.getByText("We sent a link to new@example.test")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-cheer", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
    expect(calls.find((c) => c.path === "/api/auth/sign-up/email")?.body).toMatchObject({
      email: "new@example.test",
      password: "correct-horse-9",
    });
  });

  it("maps every Better Auth code the PRD lists", () => {
    expect(authErrorMessage({ code: "PASSWORD_TOO_SHORT", status: 400 })).toBe("Password must be at least 10 characters");
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 })).toBe("Wrong email or password");
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS", status: 422 })).toBe("Email already registered");
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", status: 422 })).toBe("Email already registered");
    expect(authErrorMessage({ status: 429 })).toBe("Too many attempts. Try again in 15 minutes.");
  });
});
