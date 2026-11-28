import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, act, waitFor } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { download, createLLMChatSession } from "react-native-executorch";
import GenerateTimerScreen from "../GenerateTimerScreen";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import {
  LLM_NAME_TIMEOUT_MS,
  resetTimerNameServiceForTests,
} from "../../services/timerNameService";

const mockDownload = download as jest.Mock;
const mockCreateLLMChatSession = createLLMChatSession as jest.Mock;

describe("GenerateTimerScreen", () => {
  beforeEach(() => {
    resetTimerNameServiceForTests();
    jest.clearAllMocks();
    mockDownload.mockResolvedValue({
      modelPath: "/mock/cache/smollm2_135m.pte",
      tokenizerPath: "/mock/cache/tokenizer.json",
      tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
    });
    mockCreateLLMChatSession.mockResolvedValue({
      sendMessage: jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Spaghetti Leg Express" }],
        stats: [],
        finishReason: "stop",
      })),
      stop: jest.fn(),
      dispose: jest.fn(),
    });
  });

  afterEach(() => {
    resetTimerNameServiceForTests();
    jest.useRealTimers();
  });

  it("renders rebranded 'Workout Generator' title, description without AI, and 16px screen padding", () => {
    const { getByText, getByTestId, queryByText } = render(
      <GenerateTimerScreen navigation={{} as any} route={{} as any} />
    );

    expect(getByText("Workout Generator")).toBeTruthy();
    expect(queryByText("AI Workout Generator")).toBeNull();

    const desc = getByText(/Tell us a little about what you are looking for/);
    expect(desc).toBeTruthy();
    expect(desc.props.children).not.toContain("AI");

    const scroll = getByTestId("generate-timer-scroll");
    const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(contentStyle.padding).toBe(Spacing.md);
  });

  it("renders fitness survey questions, options, and 48px/16px AI gradient CTA button", () => {
    const { getByText, getByTestId } = render(
      <GenerateTimerScreen navigation={{} as any} route={{} as any} />
    );

    expect(getByText("What is your fitness goal?")).toBeTruthy();
    expect(getByText("Lose weight")).toBeTruthy();
    expect(getByText("Get toned")).toBeTruthy();
    expect(getByText("Bulk up")).toBeTruthy();
    expect(getByText("Generate Timer")).toBeTruthy();

    const buttonContainer = getByTestId("generate-timer-button");
    const containerStyle = StyleSheet.flatten(buttonContainer.props.style);
    expect(containerStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(containerStyle.borderRadius).toBe(RADIUS.md);

    const gradient = getByTestId("generate-timer-gradient");
    const gradientStyle = StyleSheet.flatten(gradient.props.style);
    expect(gradient.props.colors).toEqual(Colors.aiGradient);
    expect(gradientStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(gradientStyle.borderRadius).toBe(RADIUS.md);
  });

  it("selects options, triggers on-device whimsical naming, and navigates to CreateTimer", async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText } = render(
      <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    fireEvent.press(getByText("Get toned"));
    fireEvent.press(getByText("Bulk up"));
    fireEvent.press(getByText("Lose weight"));
    fireEvent.press(getByText("Abs"));
    fireEvent.press(getByText("Upper body"));
    fireEvent.press(getByText("Lower body"));
    fireEvent.press(getByText("Cardio"));
    fireEvent.press(getByText("Total body"));
    fireEvent.press(getByText("Surprise me!"));
    fireEvent.press(getByText("Intermediate"));
    fireEvent.press(getByText("Advanced"));
    fireEvent.press(getByText("Beginner"));

    fireEvent.press(getByText("Generate Timer"));

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        "CreateTimer",
        expect.objectContaining({
          timer: expect.objectContaining({
            name: "Spaghetti Leg Express",
            isAiGenerated: true,
          }),
        })
      );
    });
  });

  it("shows loading indicator during generation and falls back cleanly after the 6-second timeout", async () => {
    jest.useFakeTimers();

    mockDownload.mockImplementationOnce(
      () =>
        new Promise(() => {
          // Simulate slow network exceeding 6s timeout
        })
    );

    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText } = render(
      <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    fireEvent.press(getByText("Generate Timer"));

    expect(getByText("Coaching Engine Active...")).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(LLM_NAME_TIMEOUT_MS);
    });

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "CreateTimer",
      expect.objectContaining({
        timer: expect.objectContaining({
          name: expect.any(String),
          isAiGenerated: true,
        }),
      })
    );
  });

  it("does not navigate if unmounted while async generation is in flight", async () => {
    let resolveDownload: ((value: unknown) => void) | undefined;
    mockDownload.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );

    const mockNavigation: any = {
      navigate: jest.fn(),
    };

    const { getByText, unmount } = render(
      <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    fireEvent.press(getByText("Generate Timer"));
    unmount();

    await act(async () => {
      resolveDownload?.({
        modelPath: "/mock/cache/smollm2_135m.pte",
        tokenizerPath: "/mock/cache/tokenizer.json",
        tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
      });
    });

    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  it("navigates back when header back button is pressed", () => {
    const mockNavigation: any = {
      goBack: jest.fn(),
    };

    const { getByTestId } = render(
      <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
    );

    const backBtn = getByTestId("header-back-button");
    const style = StyleSheet.flatten(backBtn.props.style);
    expect(style.marginLeft).toBe(-10);
    fireEvent.press(backBtn);

    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it("emits timer_generated with preset parameters when generating a workout", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    jest.clearAllMocks();

    try {
      const mockNavigation: any = {
        navigate: jest.fn(),
      };

      const { getByText } = render(
        <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
      );

      fireEvent.press(getByText("Get toned"));
      fireEvent.press(getByText("Abs"));
      fireEvent.press(getByText("Intermediate"));
      fireEvent.press(getByText("Generate Timer"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "timer_generated",
          expect.objectContaining({
            goal: "tone",
            area: "abs",
            experience: "intermediate",
            interval_count: expect.any(Number),
            rounds: expect.any(Number),
          })
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });
});
