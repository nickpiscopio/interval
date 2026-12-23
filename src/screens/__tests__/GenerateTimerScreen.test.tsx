import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, act } from "@testing-library/react-native";
import { CommonActions } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { download, createLLMChatSession } from "react-native-executorch";
import GenerateTimerScreen from "../GenerateTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import {
  resetTimerNameServiceForTests,
  warmupTimerNameModel,
} from "../../services/timerNameService";

const mockDownload = download as jest.Mock;
const mockCreateLLMChatSession = createLLMChatSession as jest.Mock;

function renderGenerateTimer(mockNavigation: any = {}) {
  return render(
    <AlertProvider>
      <ToastProvider>
        <GenerateTimerScreen navigation={mockNavigation} route={{} as any} />
      </ToastProvider>
    </AlertProvider>
  );
}

describe("GenerateTimerScreen", () => {
  beforeEach(async () => {
    resetTimerNameServiceForTests();
    await AsyncStorage.clear();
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
    const { getByText, getByTestId, queryByText } = renderGenerateTimer();

    expect(getByText("Workout Generator")).toBeTruthy();
    expect(queryByText("AI Workout Generator")).toBeNull();

    const desc = getByText(/Tell us a little about what you are looking for/);
    expect(desc).toBeTruthy();
    expect(desc.props.children).not.toContain("AI");

    const scroll = getByTestId("generate-timer-scroll");
    const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(contentStyle.padding).toBe(Spacing.md);
  });

  it("renders fitness survey questions, options, unified left-aligned ScreenHeader, and PrimaryButton AI gradient CTA", () => {
    const { getByText, getByTestId, getByRole } = renderGenerateTimer();

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Workout Generator");
    expect(StyleSheet.flatten(headerTitle.props.style).textAlign).toBe("left");
    expect(getByTestId("icon-arrow-back")).toBeTruthy();

    expect(getByText("What is your fitness goal?")).toBeTruthy();
    expect(getByText("Lose weight")).toBeTruthy();
    expect(getByText("Get toned")).toBeTruthy();
    expect(getByText("Bulk up")).toBeTruthy();
    const ctaText = getByText("Generate Timer");
    expect(ctaText).toBeTruthy();
    expect(StyleSheet.flatten(ctaText.props.style).fontSize).toBe(14);
    expect(StyleSheet.flatten(ctaText.props.style).fontFamily).toBe("Poppins-Bold");

    expect(getByTestId("generate-timer-button")).toBeTruthy();

    const gradient = getByTestId("primary-button-surface");
    const gradientStyle = StyleSheet.flatten(gradient.props.style);
    expect(gradient.props.colors).toEqual(Colors.aiGradient);
    expect(gradientStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(gradientStyle.borderRadius).toBe(RADIUS.md);
  });

  it("renders all option chips with shared SelectableChip (Poppins-Bold and 1.5px border across selected and unselected states)", () => {
    const getChipContainerStyle = (node: any) => {
      let current = node.parent;
      while (current) {
        const flat = StyleSheet.flatten(current.props?.style);
        if (flat && flat.borderRadius !== undefined) {
          return flat;
        }
        current = current.parent;
      }
      return {};
    };

    const { getByText } = renderGenerateTimer();

    const selectedLabel = getByText("Total body");
    const unselectedLabel = getByText("Lower body");

    const selectedTextStyle = StyleSheet.flatten(selectedLabel.props.style);
    const unselectedTextStyle = StyleSheet.flatten(unselectedLabel.props.style);
    expect(selectedTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(unselectedTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(selectedTextStyle.color).toBe(Colors.primary);
    expect(unselectedTextStyle.color).toBe(Colors.textScale.primary);
    expect(selectedTextStyle.flexShrink).toBe(0);
    expect(selectedTextStyle.includeFontPadding).toBe(false);
    expect(selectedLabel.props.textBreakStrategy).toBe("simple");
    expect(selectedLabel.props.numberOfLines).toBeUndefined();

    const selectedChipStyle = getChipContainerStyle(selectedLabel);
    const unselectedChipStyle = getChipContainerStyle(unselectedLabel);
    expect(selectedChipStyle.flexShrink).toBe(0);
    expect(unselectedChipStyle.flexShrink).toBe(0);
    expect(selectedChipStyle.borderWidth).toBe(1.5);
    expect(unselectedChipStyle.borderWidth).toBe(1.5);
    expect(selectedChipStyle.borderColor).toBe(Colors.primary);
    expect(selectedChipStyle.backgroundColor).toBe(Colors.surface.tintActive);
    expect(unselectedChipStyle.borderColor).toBe(Colors.borderInput);
    expect(unselectedChipStyle.backgroundColor).toBe(Colors.surface.card);

    // Selecting another multi-word chip preserves bold font and 1.5px border on both chips
    fireEvent.press(unselectedLabel);

    const nextSelectedTextStyle = StyleSheet.flatten(getByText("Lower body").props.style);
    const prevSelectedTextStyle = StyleSheet.flatten(getByText("Total body").props.style);
    expect(nextSelectedTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(nextSelectedTextStyle.color).toBe(Colors.primary);
    expect(prevSelectedTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(prevSelectedTextStyle.color).toBe(Colors.textScale.primary);

    const nextSelectedChipStyle = getChipContainerStyle(getByText("Lower body"));
    const prevSelectedChipStyle = getChipContainerStyle(getByText("Total body"));
    expect(nextSelectedChipStyle.borderWidth).toBe(1.5);
    expect(nextSelectedChipStyle.borderColor).toBe(Colors.primary);
    expect(nextSelectedChipStyle.backgroundColor).toBe(Colors.surface.tintActive);
    expect(prevSelectedChipStyle.borderWidth).toBe(1.5);
    expect(prevSelectedChipStyle.borderColor).toBe(Colors.borderInput);
    expect(prevSelectedChipStyle.backgroundColor).toBe(Colors.surface.card);
  });

  it("selects options, triggers on-device whimsical naming, auto-saves to @hiit_timers with a toast, and resets stack onto CreateTimer in Done mode", async () => {
    jest.useFakeTimers();
    const existingTimer = {
      id: "existing_1",
      name: "Existing Timer",
      rounds: 2,
      intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1ACC6C" }],
      createdAt: 1000,
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([existingTimer]));

    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText } = renderGenerateTimer(mockNavigation);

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

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    const storedRaw = await AsyncStorage.getItem("@hiit_timers");
    const storedTimers = storedRaw ? JSON.parse(storedRaw) : [];
    expect(storedTimers).toHaveLength(2);
    expect(storedTimers[0].id).toBe("existing_1");
    expect(storedTimers[1]).toEqual(
      expect.objectContaining({
        name: "Spaghetti Leg Express",
        isAiGenerated: true,
      })
    );

    expect(getByText("Spaghetti Leg Express saved.")).toBeTruthy();
    expect(mockNavigation.dispatch).toHaveBeenCalledWith(
      CommonActions.reset({
        index: 1,
        routes: [
          { name: "Root" },
          {
            name: "CreateTimer",
            params: { timer: storedTimers[1], doneMode: true },
          },
        ],
      })
    );
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  it("shows loading indicator during generation and falls back cleanly at 2000ms while background warmup continues", async () => {
    jest.useFakeTimers();

    mockDownload.mockImplementationOnce(
      () =>
        new Promise(() => {
          // Simulate slow background download still in flight past 2000ms
        })
    );

    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText } = renderGenerateTimer(mockNavigation);

    fireEvent.press(getByText("Generate Timer"));

    expect(getByText("Coaching Engine Active...")).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    const storedRaw = await AsyncStorage.getItem("@hiit_timers");
    const storedTimers = storedRaw ? JSON.parse(storedRaw) : [];
    expect(storedTimers).toHaveLength(1);
    expect(storedTimers[0].isAiGenerated).toBe(true);
    expect(mockNavigation.dispatch).toHaveBeenCalledWith(
      CommonActions.reset({
        index: 1,
        routes: [
          { name: "Root" },
          {
            name: "CreateTimer",
            params: { timer: storedTimers[0], doneMode: true },
          },
        ],
      })
    );
  });

  it("keeps the loading indicator visible for at least 2000ms when generation resolves immediately", async () => {
    jest.useFakeTimers();

    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText } = renderGenerateTimer(mockNavigation);

    fireEvent.press(getByText("Generate Timer"));

    expect(getByText("Coaching Engine Active...")).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1999);
    });

    expect(getByText("Coaching Engine Active...")).toBeTruthy();
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });

    expect(mockNavigation.dispatch).toHaveBeenCalledWith(
      CommonActions.reset({
        index: 1,
        routes: [
          { name: "Root" },
          {
            name: "CreateTimer",
            params: {
              timer: expect.objectContaining({
                name: "Spaghetti Leg Express",
                isAiGenerated: true,
              }),
              doneMode: true,
            },
          },
        ],
      })
    );
  });

  it("falls back at 2000ms when background warmup is in flight, then reuses cached model on subsequent generation", async () => {
    jest.useFakeTimers();

    let resolveDownload: ((value: unknown) => void) | undefined;
    mockDownload.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );

    const warmup = warmupTimerNameModel();

    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText } = renderGenerateTimer(mockNavigation);

    fireEvent.press(getByText("Generate Timer"));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    // First tap falls back cleanly at 2000ms without stalling
    expect(mockNavigation.dispatch).toHaveBeenCalledTimes(1);
    expect(mockDownload).toHaveBeenCalledTimes(1);

    // Background warmup finishes uninterrupted and caches model/session
    await act(async () => {
      resolveDownload?.({
        modelPath: "/mock/cache/smollm2_135m.pte",
        tokenizerPath: "/mock/cache/tokenizer.json",
        tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
      });
      await warmup;
    });

    // Subsequent generation reuses cached model without re-downloading
    fireEvent.press(getByText("Generate Timer"));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockNavigation.dispatch).toHaveBeenLastCalledWith(
      CommonActions.reset({
        index: 1,
        routes: [
          { name: "Root" },
          {
            name: "CreateTimer",
            params: {
              timer: expect.objectContaining({
                name: "Spaghetti Leg Express",
                isAiGenerated: true,
              }),
              doneMode: true,
            },
          },
        ],
      })
    );
  });

  it("shows an error alert and stays on the questionnaire when auto-saving the generated timer fails", async () => {
    jest.useFakeTimers();
    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText } = renderGenerateTimer(mockNavigation);

    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
      new Error("Storage full")
    );

    fireEvent.press(getByText("Generate Timer"));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    expect(getByText("Failed to save timer. Please try again.")).toBeTruthy();
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();
  });

  it("cancels pending navigation if unmounted during the 2000ms loading floor", async () => {
    jest.useFakeTimers();

    const mockNavigation: any = {
      navigate: jest.fn(),
      dispatch: jest.fn(),
    };

    const { getByText, unmount } = renderGenerateTimer(mockNavigation);

    fireEvent.press(getByText("Generate Timer"));

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    unmount();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });

    expect(mockNavigation.dispatch).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem("@hiit_timers")).toBeNull();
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
      dispatch: jest.fn(),
    };

    const { getByText, unmount } = renderGenerateTimer(mockNavigation);

    fireEvent.press(getByText("Generate Timer"));
    unmount();

    await act(async () => {
      resolveDownload?.({
        modelPath: "/mock/cache/smollm2_135m.pte",
        tokenizerPath: "/mock/cache/tokenizer.json",
        tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
      });
    });

    expect(mockNavigation.dispatch).not.toHaveBeenCalled();
  });

  it("navigates back when header back button is pressed", () => {
    const mockNavigation: any = {
      goBack: jest.fn(),
    };

    const { getByTestId } = renderGenerateTimer(mockNavigation);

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
      jest.useFakeTimers();
      const mockNavigation: any = {
        navigate: jest.fn(),
        dispatch: jest.fn(),
      };

      const { getByText } = renderGenerateTimer(mockNavigation);

      fireEvent.press(getByText("Get toned"));
      fireEvent.press(getByText("Abs"));
      fireEvent.press(getByText("Intermediate"));
      fireEvent.press(getByText("Generate Timer"));

      await act(async () => {
        await jest.advanceTimersByTimeAsync(2000);
      });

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
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("anchors the primary Generate CTA to a bottom footer with safe-area padding and renders dynamic top/bottom scroll shadows", () => {
    const { getByTestId, queryByTestId } = renderGenerateTimer();

    const footer = getByTestId("generate-timer-footer");
    const footerStyle = StyleSheet.flatten(footer.props.style);
    // jest.setup.js provides safe-area bottom inset of 34
    expect(footerStyle.paddingBottom).toBeGreaterThanOrEqual(34);

    // Generate button lives inside the docked footer, not inside the ScrollView
    const scroll = getByTestId("generate-timer-scroll");
    const button = getByTestId("generate-timer-button");
    let current = button.parent;
    let foundFooter = false;
    let foundScroll = false;
    while (current) {
      if (current.props?.testID === "generate-timer-footer") foundFooter = true;
      if (current.props?.testID === "generate-timer-scroll") foundScroll = true;
      current = current.parent;
    }
    expect(foundFooter).toBe(true);
    expect(foundScroll).toBe(false);

    // Scroll content retains generous bottom padding
    const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(Spacing.xl);

    // Scroll shadows toggle dynamically
    expect(queryByTestId("generate-timer-header-shadow")).toBeNull();
    expect(queryByTestId("generate-timer-footer-shadow")).toBeNull();

    // Overflow below at top -> bottom shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1100 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("generate-timer-header-shadow")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("generate-timer-footer-shadow").props.style)
        .height
    ).toBe(1);

    // Mid-scroll -> both top and bottom shadows
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 375, height: 1100 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(
      StyleSheet.flatten(getByTestId("generate-timer-header-shadow").props.style)
        .height
    ).toBe(12);
    expect(getByTestId("generate-timer-footer-shadow")).toBeTruthy();

    // Scrolled to bottom -> top shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 600 },
        contentSize: { width: 375, height: 1100 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("generate-timer-header-shadow")).toBeTruthy();
    expect(queryByTestId("generate-timer-footer-shadow")).toBeNull();
  });
});
