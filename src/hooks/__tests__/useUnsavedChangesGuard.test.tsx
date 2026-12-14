import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AlertProvider } from "../../context/AlertContext";
import {
  BeforeRemoveEventLike,
  NavigationGuardLike,
  SaveOnBackContext,
  useUnsavedChangesGuard,
} from "../useUnsavedChangesGuard";

function createMockNavigation() {
  let beforeRemoveListener: ((event: BeforeRemoveEventLike) => void) | null =
    null;

  const navigation: NavigationGuardLike = {
    addListener: jest.fn((event, callback) => {
      if (event === "beforeRemove") {
        beforeRemoveListener = callback;
      }
      return () => {
        if (beforeRemoveListener === callback) {
          beforeRemoveListener = null;
        }
      };
    }),
    dispatch: jest.fn(),
    goBack: jest.fn(),
  };

  function emitBeforeRemove(action: any = { type: "GO_BACK" }) {
    const event: BeforeRemoveEventLike = {
      preventDefault: jest.fn(),
      data: { action },
    };
    act(() => {
      beforeRemoveListener?.(event);
    });
    return event;
  }

  return { navigation, emitBeforeRemove };
}

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AlertProvider>{children}</AlertProvider>
);

describe("useUnsavedChangesGuard", () => {
  it("passes an onDiscard callback to onSave in autoSaveOnBack mode that exits without saving", async () => {
    const { navigation, emitBeforeRemove } = createMockNavigation();
    let capturedContext: SaveOnBackContext | undefined;
    const onSave = jest.fn((context?: SaveOnBackContext) => {
      capturedContext = context;
      return false;
    });

    renderHook(
      () =>
        useUnsavedChangesGuard({
          navigation,
          hasUnsavedChanges: true,
          onSave,
          autoSaveOnBack: true,
        }),
      { wrapper }
    );

    const action = { type: "GO_BACK" };
    const firstEvent = emitBeforeRemove(action);
    expect(firstEvent.preventDefault).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect(capturedContext?.onDiscard).toBeInstanceOf(Function);

    // Invoking onDiscard dispatches the pending back action and allows the next exit
    act(() => {
      capturedContext!.onDiscard();
    });
    expect(navigation.dispatch).toHaveBeenCalledWith(action);

    // The next beforeRemove triggered by the dispatched action is allowed through
    const followUpEvent = emitBeforeRemove(action);
    expect(followUpEvent.preventDefault).not.toHaveBeenCalled();
  });

  it("falls back to navigation.goBack when dispatch is unavailable and onDiscard is invoked", async () => {
    let beforeRemoveListener: ((event: BeforeRemoveEventLike) => void) | null =
      null;
    const navigation: NavigationGuardLike = {
      addListener: jest.fn((event, callback) => {
        if (event === "beforeRemove") {
          beforeRemoveListener = callback;
        }
        return () => {};
      }),
      goBack: jest.fn(),
    };

    let capturedContext: SaveOnBackContext | undefined;
    const onSave = jest.fn((context?: SaveOnBackContext) => {
      capturedContext = context;
      return false;
    });

    renderHook(
      () =>
        useUnsavedChangesGuard({
          navigation,
          hasUnsavedChanges: true,
          onSave,
          autoSaveOnBack: true,
        }),
      { wrapper }
    );

    act(() => {
      beforeRemoveListener?.({
        preventDefault: jest.fn(),
        data: { action: { type: "GO_BACK" } },
      });
    });

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    act(() => {
      capturedContext!.onDiscard();
    });
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("auto-exits when onSave resolves to true in autoSaveOnBack mode", async () => {
    const { navigation, emitBeforeRemove } = createMockNavigation();
    const onSave = jest.fn().mockResolvedValue(true);

    renderHook(
      () =>
        useUnsavedChangesGuard({
          navigation,
          hasUnsavedChanges: true,
          onSave,
          autoSaveOnBack: true,
        }),
      { wrapper }
    );

    const action = { type: "GO_BACK" };
    const event = emitBeforeRemove(action);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(navigation.dispatch).toHaveBeenCalledWith(action);
    });
  });

  it("exits immediately without calling onSave when hasUnsavedChanges is false", () => {
    const { navigation, emitBeforeRemove } = createMockNavigation();
    const onSave = jest.fn().mockResolvedValue(true);

    renderHook(
      () =>
        useUnsavedChangesGuard({
          navigation,
          hasUnsavedChanges: false,
          onSave,
          autoSaveOnBack: true,
        }),
      { wrapper }
    );

    const event = emitBeforeRemove({ type: "GO_BACK" });
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
