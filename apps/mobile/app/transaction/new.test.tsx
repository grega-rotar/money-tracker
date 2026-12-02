import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable } from "react-native";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { CelebrationHost } from "../../components/CelebrationSheet";
import { resetCelebrations } from "../../lib/celebrate";
import { MotionOverride } from "../../lib/motion";
import { mockFetch, type FetchCall } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import NewTransactionScreen from "./new";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const hidden = { includeHiddenElements: true } as const;

const ACCOUNTS = [{ id: "acc-cash", name: "Cash", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }];
const CATEGORIES = [{ id: "cat-eat", name: "Eating out", icon: "restaurant", color: "#EF6C00" }];
const CREATED = {
  id: "tx-new",
  accountId: "acc-cash",
  date: "2026-11-20",
  amount: -450,
  currency: "EUR",
  description: "Coffee",
  categoryId: "cat-eat",
  note: null,
  source: "manual",
};

type StreakBody = { current: number; todayLogged: boolean; today: string; days: typeof STREAK_DAYS };
const streak = (current: number, todayLogged: boolean): StreakBody => ({ current, todayLogged, today: "2026-11-20", days: STREAK_DAYS });

/** GET /api/streak answers `before` until the POST lands, then `after`. */
function mockApi(before: StreakBody, after: StreakBody): FetchCall[] {
  let posted = false;
  return mockFetch({
    "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
    "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
    "GET /api/streak": () => ({ status: 200, body: posted ? after : before }),
    "POST /api/transactions": () => {
      posted = true;
      return { status: 201, body: CREATED };
    },
  });
}

async function renderScreen(motion?: boolean) {
  const ui = (
    <>
      <NewTransactionScreen />
      <CelebrationHost />
    </>
  );
  await renderWithClient(motion === undefined ? ui : <MotionOverride value={motion}>{ui}</MotionOverride>);
}

async function addCoffee() {
  await fireEvent.changeText(await screen.findByLabelText("Amount"), "4.50");
  await fireEvent.changeText(screen.getByLabelText("Description"), "Coffee");
  await fireEvent.press(screen.getByRole("radio", { name: "Eating out" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
}

const streakGets = (calls: FetchCall[]) => calls.filter((c) => c.method === "GET" && c.path.startsWith("/api/streak"));

describe("New transaction", () => {
  beforeEach(() => {
    resetCelebrations();
    jest.clearAllMocks();
  });

  it("on a successful POST: one success haptic, the toast Transaction added, and summary, budgets and streak invalidated", async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, "invalidateQueries");
    const calls = mockApi(streak(1, true), streak(1, true));
    await renderScreen();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();

    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/transactions");
    expect(post.body).toMatchObject({ amount: -450, description: "Coffee", categoryId: "cat-eat", accountId: "acc-cash" });
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    const toast = within(screen.getByTestId("toast"));
    expect(toast.getByText("Transaction added")).toBeOnTheScreen();
    expect(toast.getByTestId("toast-icon-success")).toBeOnTheScreen();
    const keys = invalidate.mock.calls.map(([f]) => JSON.stringify(f?.queryKey));
    expect(keys).toEqual(expect.arrayContaining(['["summary"]', '["budgets"]', '["streak"]']));
    // The streak is fetched again after the POST.
    const postIndex = calls.indexOf(post);
    expect(calls.slice(postIndex + 1).filter((c) => c.method === "GET" && c.path.startsWith("/api/streak"))).toHaveLength(1);
    expect(streakGets(calls)).toHaveLength(2);
    expect(screen.queryByTestId("celebration")).toBeNull();
    invalidate.mockRestore();
  });

  it("no success haptic and no toast when the POST fails", async () => {
    mockFetch({
      "GET /api/accounts": { status: 200, body: { items: ACCOUNTS } },
      "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
      "GET /api/streak": { status: 200, body: streak(1, true) },
      "POST /api/transactions": { status: 500, body: { error: "Boom" } },
    });
    await renderScreen();
    await fireEvent.changeText(await screen.findByLabelText("Amount"), "4.50");
    await fireEvent.changeText(screen.getByLabelText("Description"), "Coffee");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Boom");
    expect(Haptics.notificationAsync).not.toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("2 → 3 opens the celebration: clink-cheer, 3-day streak!, the body and one Nice button", async () => {
    const calls = mockApi(streak(2, false), streak(3, true));
    await renderScreen();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    const sheet = within(await screen.findByTestId("celebration"));
    expect(sheet.getByTestId("clink-cheer", hidden)).toBeOnTheScreen();
    expect(sheet.getByText("3-day streak!")).toBeOnTheScreen();
    expect(sheet.getByText("You've logged something 3 days in a row.")).toBeOnTheScreen();
    expect(sheet.getAllByRole("button")).toHaveLength(1);
    expect(sheet.getByRole("button", { name: "Nice" })).toBeOnTheScreen();
    expect(sheet.queryByTestId("confetti", hidden)).toBeNull();
  });

  it("with motion on the celebration renders 60 confetti particles", async () => {
    const calls = mockApi(streak(2, false), streak(3, true));
    await renderScreen(true);
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    await screen.findByTestId("celebration");
    expect(screen.getByTestId("confetti", hidden).children).toHaveLength(60);
  });

  it("3 → 4 opens no celebration (4 is not a milestone)", async () => {
    const calls = mockApi(streak(3, true), streak(4, true));
    await renderScreen();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(2));
    expect(screen.queryByTestId("celebration")).toBeNull();
  });

  it("3 (logged today) → 3 opens no celebration", async () => {
    const calls = mockApi(streak(3, true), streak(3, true));
    await renderScreen();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(2));
    expect(screen.queryByTestId("celebration")).toBeNull();
  });

  it("the same 2 → 3 change twice in one session opens the sheet once", async () => {
    // Two visits to the screen in one app session: the second starts from a fresh streak fetch.
    function TwoVisits() {
      const client = useQueryClient();
      const [visit, setVisit] = useState(1);
      return (
        <>
          <NewTransactionScreen key={visit} />
          <CelebrationHost />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next visit"
            onPress={() => {
              client.removeQueries({ queryKey: ["streak"] });
              setVisit((v) => v + 1);
            }}
          />
        </>
      );
    }
    let calls = mockApi(streak(2, false), streak(3, true));
    await renderWithClient(<TwoVisits />);
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    await fireEvent.press(within(await screen.findByTestId("celebration")).getByRole("button", { name: "Nice" }));
    expect(screen.queryByTestId("celebration")).toBeNull();

    jest.mocked(router.back).mockClear();
    calls = mockApi(streak(2, false), streak(3, true));
    await fireEvent.press(screen.getByRole("button", { name: "Next visit" }));
    await waitFor(() => expect(streakGets(calls)).toHaveLength(1));
    await addCoffee();
    await waitFor(() => expect(streakGets(calls)).toHaveLength(2));
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(screen.queryByTestId("celebration")).toBeNull();
  });
});
