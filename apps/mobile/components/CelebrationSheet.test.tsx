import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Platform } from "react-native";
import { celebrate, resetCelebrations, streakCelebration } from "../lib/celebrate";
import { MotionOverride } from "../lib/motion";
import { CelebrationHost, CelebrationSheet } from "./CelebrationSheet";

const hidden = { includeHiddenElements: true } as const;

const STREAK_3 = streakCelebration(3);

describe("CelebrationSheet", () => {
  beforeEach(() => resetCelebrations());

  it("shows Clink cheering, the title, the body and one Nice button, with no title bar", async () => {
    const onClose = jest.fn();
    await render(<CelebrationSheet visible title={STREAK_3.title} body={STREAK_3.body} onClose={onClose} />);
    const sheet = within(screen.getByTestId("celebration"));
    expect(sheet.getByTestId("clink-cheer", hidden)).toBeOnTheScreen();
    expect(sheet.getByText("3-day streak!")).toBeOnTheScreen();
    expect(sheet.getByText("You've logged something 3 days in a row.")).toBeOnTheScreen();
    expect(sheet.getAllByRole("button")).toHaveLength(1);
    expect(sheet.queryByRole("button", { name: "Close" })).toBeNull();
    await fireEvent.press(sheet.getByRole("button", { name: "Nice" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("draws Clink at 140", async () => {
    await render(<CelebrationSheet visible title="t" body="b" onClose={jest.fn()} />);
    expect(screen.getByTestId("clink-cheer", hidden).props.style).toEqual(expect.arrayContaining([{ width: 140, height: 140 }]));
  });

  it("renders confetti over the sheet with motion on: 60 particles on iOS", async () => {
    await render(
      <MotionOverride value={true}>
        <CelebrationSheet visible title="t" body="b" onClose={jest.fn()} />
      </MotionOverride>,
    );
    expect(screen.getByTestId("confetti", hidden).children).toHaveLength(60);
  });

  it("renders 40 particles on web", async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
    try {
      await render(
        <MotionOverride value={true}>
          <CelebrationSheet visible title="t" body="b" onClose={jest.fn()} />
        </MotionOverride>,
      );
      expect(screen.getByTestId("confetti", hidden).children).toHaveLength(40);
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });

  it("opens without confetti when motion is off, still with clink-cheer", async () => {
    await render(<CelebrationSheet visible title="t" body="b" onClose={jest.fn()} />);
    expect(screen.getByTestId("celebration")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-cheer", hidden)).toBeOnTheScreen();
    expect(screen.queryByTestId("confetti", hidden)).toBeNull();
  });

  it("is not rendered while not visible", async () => {
    await render(<CelebrationSheet visible={false} title="t" body="b" onClose={jest.fn()} />);
    expect(screen.queryByTestId("celebration")).toBeNull();
  });
});

describe("CelebrationHost", () => {
  beforeEach(() => resetCelebrations());

  it("opens on celebrate() and closes on Nice", async () => {
    await render(<CelebrationHost />);
    expect(screen.queryByTestId("celebration")).toBeNull();
    await act(async () => {
      celebrate(STREAK_3);
    });
    expect(screen.getByText("3-day streak!")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Nice" }));
    expect(screen.queryByTestId("celebration")).toBeNull();
  });

  it("celebrates each milestone at most once per session", async () => {
    await render(<CelebrationHost />);
    let opened = false;
    await act(async () => {
      opened = celebrate(STREAK_3);
    });
    expect(opened).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Nice" }));
    await act(async () => {
      opened = celebrate(streakCelebration(3));
    });
    expect(opened).toBe(false);
    expect(screen.queryByTestId("celebration")).toBeNull();
    await act(async () => {
      opened = celebrate(streakCelebration(7));
    });
    expect(opened).toBe(true);
    expect(screen.getByText("7-day streak!")).toBeOnTheScreen();
  });
});
