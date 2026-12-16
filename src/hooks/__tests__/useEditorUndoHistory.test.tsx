import React from "react";
import { Text, TouchableOpacity } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

import {
  DEFAULT_UNDO_COALESCE_MS,
  useEditorUndoHistory,
} from "../useEditorUndoHistory";

interface Draft {
  name: string;
  items: string[];
}

function UndoHarness({
  initial,
  maxHistory,
}: {
  initial: Draft;
  maxHistory?: number;
}) {
  const [draft, setDraft] = React.useState<Draft>(initial);
  const [lastUndoneLabel, setLastUndoneLabel] = React.useState<string>("");
  const { canUndo, pushSnapshot, popSnapshot, resetHistory } =
    useEditorUndoHistory<Draft>({ maxHistory });

  const handleRename = (nextName: string) => {
    pushSnapshot(draft, {
      coalesceKey: "name",
      actionLabel: "Name change undone",
    });
    setDraft((prev) => ({ ...prev, name: nextName }));
  };

  const handleAddItem = (item: string) => {
    pushSnapshot(draft, { actionLabel: "Add undone" });
    setDraft((prev) => ({ ...prev, items: [...prev.items, item] }));
  };

  const handleUnlabeledEdit = (item: string) => {
    pushSnapshot(draft);
    setDraft((prev) => ({ ...prev, items: [...prev.items, item] }));
  };

  const handleUndo = () => {
    const popped = popSnapshot();
    if (popped) {
      setDraft(popped.snapshot);
      setLastUndoneLabel(popped.actionLabel ?? "NONE");
    }
  };

  return (
    <>
      <Text testID="draft-name">{draft.name}</Text>
      <Text testID="draft-items">{draft.items.join(",")}</Text>
      <Text testID="can-undo">{String(canUndo)}</Text>
      <Text testID="last-undone-label">{lastUndoneLabel}</Text>
      <TouchableOpacity
        testID="rename-a"
        onPress={() => handleRename(`${draft.name}A`)}
      />
      <TouchableOpacity
        testID="add-item"
        onPress={() => handleAddItem(`item-${draft.items.length + 1}`)}
      />
      <TouchableOpacity
        testID="unlabeled-edit"
        onPress={() => handleUnlabeledEdit(`raw-${draft.items.length + 1}`)}
      />
      <TouchableOpacity testID="undo" onPress={handleUndo} />
      <TouchableOpacity testID="reset" onPress={resetHistory} />
    </>
  );
}

describe("useEditorUndoHistory", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("records discrete edits and reverts one change at a time back to the initial state", () => {
    const { getByTestId } = render(
      <UndoHarness initial={{ name: "Initial", items: [] }} />
    );

    expect(getByTestId("can-undo").props.children).toBe("false");

    fireEvent.press(getByTestId("add-item"));
    expect(getByTestId("draft-items").props.children).toBe("item-1");
    expect(getByTestId("can-undo").props.children).toBe("true");

    fireEvent.press(getByTestId("add-item"));
    expect(getByTestId("draft-items").props.children).toBe("item-1,item-2");

    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-items").props.children).toBe("item-1");
    expect(getByTestId("can-undo").props.children).toBe("true");

    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-items").props.children).toBe("");
    expect(getByTestId("can-undo").props.children).toBe("false");
  });

  it("coalesces continuous edits with the same coalesceKey within the window and separates after a pause or different edit", () => {
    const { getByTestId } = render(
      <UndoHarness initial={{ name: "", items: [] }} />
    );

    // Rapid typing burst: "" -> "A" -> "AA" -> "AAA"
    fireEvent.press(getByTestId("rename-a"));
    act(() => {
      jest.advanceTimersByTime(100);
    });
    fireEvent.press(getByTestId("rename-a"));
    act(() => {
      jest.advanceTimersByTime(100);
    });
    fireEvent.press(getByTestId("rename-a"));
    expect(getByTestId("draft-name").props.children).toBe("AAA");

    // Pause longer than coalesce window, then type again -> new undo step
    act(() => {
      jest.advanceTimersByTime(DEFAULT_UNDO_COALESCE_MS + 50);
    });
    fireEvent.press(getByTestId("rename-a"));
    expect(getByTestId("draft-name").props.children).toBe("AAAA");

    // First undo reverts second typing burst ("AAAA" -> "AAA")
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-name").props.children).toBe("AAA");

    // Second undo reverts entire first typing burst ("AAA" -> "")
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-name").props.children).toBe("");
    expect(getByTestId("can-undo").props.children).toBe("false");
  });

  it("clears history on resetHistory and enforces maxHistory cap", () => {
    const { getByTestId } = render(
      <UndoHarness initial={{ name: "", items: [] }} maxHistory={2} />
    );

    fireEvent.press(getByTestId("add-item"));
    fireEvent.press(getByTestId("add-item"));
    fireEvent.press(getByTestId("add-item"));
    expect(getByTestId("draft-items").props.children).toBe(
      "item-1,item-2,item-3"
    );

    // Only 2 snapshots kept
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-items").props.children).toBe("item-1,item-2");
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("draft-items").props.children).toBe("item-1");
    expect(getByTestId("can-undo").props.children).toBe("false");

    // Reset clears pending history
    fireEvent.press(getByTestId("add-item"));
    expect(getByTestId("can-undo").props.children).toBe("true");
    fireEvent.press(getByTestId("reset"));
    expect(getByTestId("can-undo").props.children).toBe("false");
  });

  it("preserves optional actionLabel on discrete, coalesced, and unlabeled snapshots", () => {
    const { getByTestId } = render(
      <UndoHarness initial={{ name: "", items: [] }} />
    );

    // Unlabeled edit
    fireEvent.press(getByTestId("unlabeled-edit"));

    // Coalesced typing burst with actionLabel
    fireEvent.press(getByTestId("rename-a"));
    act(() => {
      jest.advanceTimersByTime(100);
    });
    fireEvent.press(getByTestId("rename-a"));

    // Discrete labeled edit
    fireEvent.press(getByTestId("add-item"));

    // Pop discrete labeled edit
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("last-undone-label").props.children).toBe("Add undone");

    // Pop coalesced burst — preserves its actionLabel
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("last-undone-label").props.children).toBe(
      "Name change undone"
    );
    expect(getByTestId("draft-name").props.children).toBe("");

    // Pop unlabeled edit — actionLabel is undefined
    fireEvent.press(getByTestId("undo"));
    expect(getByTestId("last-undone-label").props.children).toBe("NONE");
    expect(getByTestId("draft-items").props.children).toBe("");
  });
});
