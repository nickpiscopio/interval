import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as Font from "expo-font";
import {
  log as firebaseLog,
  recordError as firebaseRecordError,
} from "@react-native-firebase/crashlytics";
import useCachedResources, {
  FONT_LOAD_TIMEOUT_MS,
} from "../useCachedResources";

describe("useCachedResources", () => {
  const originalDev = (global as any).__DEV__;

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).__DEV__ = false;
  });

  afterEach(() => {
    jest.useRealTimers();
    (global as any).__DEV__ = originalDev;
  });

  it("loads only the three active Poppins weights and resolves without recording non-fatal errors", async () => {
    const { result } = renderHook(() => useCachedResources());

    await waitFor(() => {
      expect(result.current).toBe(true);
    });

    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
    const requestedFonts = (Font.loadAsync as jest.Mock).mock.calls[0][0];
    expect(Object.keys(requestedFonts).sort()).toEqual([
      "Poppins-Bold",
      "Poppins-Medium",
      "Poppins-Regular",
    ]);
    expect(firebaseRecordError).not.toHaveBeenCalled();
    expect(firebaseLog).not.toHaveBeenCalled();
  });

  it("resolves via hard timeout fallback and records Crashlytics breadcrumb and non-fatal error when font loading stalls", () => {
    jest.useFakeTimers();
    (Font.loadAsync as jest.Mock).mockImplementationOnce(
      () => new Promise(() => {})
    );

    const { result } = renderHook(() => useCachedResources());
    expect(result.current).toBe(false);

    act(() => {
      jest.advanceTimersByTime(FONT_LOAD_TIMEOUT_MS);
    });

    expect(result.current).toBe(true);
    expect(firebaseLog).toHaveBeenCalledWith(
      expect.anything(),
      "startup:font_load_timeout"
    );
    expect(firebaseRecordError).toHaveBeenCalledTimes(1);
    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Error),
      "resources.loadCachedResources.timeout"
    );
  });

  it("records a non-fatal Crashlytics error without throwing or blocking when font loading fails, and cancels the timeout", async () => {
    jest.useFakeTimers();
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const loadError = new Error("font load failed");
    (Font.loadAsync as jest.Mock).mockRejectedValueOnce(loadError);

    const { result } = renderHook(() => useCachedResources());

    await waitFor(() => {
      expect(result.current).toBe(true);
    });

    expect(firebaseRecordError).toHaveBeenCalledTimes(1);
    expect(firebaseRecordError).toHaveBeenCalledWith(
      expect.anything(),
      loadError,
      "resources.loadCachedResources"
    );

    act(() => {
      jest.advanceTimersByTime(FONT_LOAD_TIMEOUT_MS);
    });

    expect(firebaseRecordError).toHaveBeenCalledTimes(1);
    expect(firebaseLog).not.toHaveBeenCalledWith(
      expect.anything(),
      "startup:font_load_timeout"
    );
    warnSpy.mockRestore();
  });

  it("does not double-report if a stalled font load rejects after timeout", async () => {
    jest.useFakeTimers();
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    let rejectFontLoad!: (error: Error) => void;
    (Font.loadAsync as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectFontLoad = reject;
        })
    );

    const { result } = renderHook(() => useCachedResources());

    act(() => {
      jest.advanceTimersByTime(FONT_LOAD_TIMEOUT_MS);
    });

    expect(result.current).toBe(true);
    expect(firebaseRecordError).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectFontLoad(new Error("late font failure"));
      await Promise.resolve();
    });

    expect(firebaseRecordError).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("cleans up the timeout timer on unmount while font loading is pending", () => {
    jest.useFakeTimers();
    const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");
    (Font.loadAsync as jest.Mock).mockImplementationOnce(
      () => new Promise(() => {})
    );

    const { unmount } = renderHook(() => useCachedResources());
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(FONT_LOAD_TIMEOUT_MS * 2);
    });

    expect(firebaseLog).not.toHaveBeenCalled();
    expect(firebaseRecordError).not.toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });
});
