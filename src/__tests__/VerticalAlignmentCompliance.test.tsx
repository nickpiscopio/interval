import fs from "fs";
import path from "path";
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BandColorPicker } from "../components/BandColorPicker";
import { CustomAlertModal } from "../components/CustomAlertModal";
import { EditorKebabMenu } from "../components/EditorKebabMenu";
import { Input } from "../components/Input";
import { IntervalInput } from "../components/IntervalInput";
import {
  KeyboardViewport,
  KeyboardViewportTextInput,
} from "../components/KeyboardViewport";
import { PrimaryButton } from "../components/PrimaryButton";
import { MetadataPill } from "../components/MetadataPill";
import { SelectableChip } from "../components/SelectableChip";
import {
  EDITOR_NAME_INPUT_MAX_HEIGHT,
  editorHeaderStyles,
} from "../hooks/useCollapsibleEditorHeader";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const SRC_ROOT = path.join(PROJECT_ROOT, "src");

/**
 * Explicit allowlist of tall multiline notes inputs that intentionally align
 * text to the top (`textAlignVertical: "top"`) instead of vertically centering.
 */
const TALL_MULTILINE_NOTES_ALLOWLIST = new Map<string, Set<string>>([
  ["src/components/ExerciseDetailsBottomSheet.tsx", new Set(["notesInput"])],
]);

const INTERACTIVE_LABEL_STYLE_KEY_RE =
  /^(?:.*(?:Button|Btn|Chip|Pill|Segment|ShowAll|AddSet|Menu)Text|deleteText|bandColorLabel|dateFieldText|calendarDayText)$/i;

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithSafeArea(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>{ui}</SafeAreaProvider>
  );
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") {
        continue;
      }
      results.push(...collectSourceFiles(fullPath));
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function getAllAppSourceFiles(): string[] {
  const files = collectSourceFiles(SRC_ROOT);
  const appTsx = path.join(PROJECT_ROOT, "App.tsx");
  if (fs.existsSync(appTsx)) {
    files.push(appTsx);
  }
  return files;
}

function toRelPath(filePath: string): string {
  return path.relative(PROJECT_ROOT, filePath).split(path.sep).join("/");
}

/**
 * Extracts top-level named style objects inside every `StyleSheet.create({ ... })`
 * call in a file.
 */
function extractStyleSheetEntries(content: string): Map<string, string> {
  const entries = new Map<string, string>();
  const createRe = /StyleSheet\.create\s*\(\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = createRe.exec(content)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    const blockStart = idx;

    while (idx < content.length && depth > 0) {
      const ch = content[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      idx += 1;
    }

    const sheetBody = content.slice(blockStart, idx - 1);
    let pos = 0;
    while (pos < sheetBody.length) {
      const keyMatch = sheetBody
        .slice(pos)
        .match(/^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*([A-Za-z0-9_]+)\s*:\s*\{/);
      if (!keyMatch) {
        const nextNewline = sheetBody.indexOf("\n", pos);
        if (nextNewline === -1) break;
        pos = nextNewline + 1;
        continue;
      }

      const keyName = keyMatch[1];
      let innerIdx = pos + keyMatch[0].length;
      let innerDepth = 1;
      const bodyStart = innerIdx;

      while (innerIdx < sheetBody.length && innerDepth > 0) {
        const ch = sheetBody[innerIdx];
        if (ch === "{") innerDepth += 1;
        else if (ch === "}") innerDepth -= 1;
        innerIdx += 1;
      }

      entries.set(keyName, sheetBody.slice(bodyStart, innerIdx - 1));
      pos = innerIdx;
      while (pos < sheetBody.length && (sheetBody[pos] === "," || /\s/.test(sheetBody[pos]))) {
        pos += 1;
      }
    }
  }

  return entries;
}

function hasVerticalCentering(styleBody: string): boolean {
  if (
    styleBody.includes("VERTICAL_CENTER_TEXT_STYLE") ||
    styleBody.includes("FontSize.verticalCenter")
  ) {
    return true;
  }
  const hasAlignCenter = /textAlignVertical\s*:\s*["']center["']/.test(styleBody);
  const hasNoFontPadding = /includeFontPadding\s*:\s*false/.test(styleBody);
  return hasAlignCenter && hasNoFontPadding;
}

function hasTopAlignment(styleBody: string): boolean {
  return /textAlignVertical\s*:\s*["']top["']/.test(styleBody);
}

describe("App-Wide Vertical Text Alignment Compliance", () => {
  const sourceFiles = getAllAppSourceFiles();
  const headerHookContent = fs.readFileSync(
    path.join(SRC_ROOT, "hooks", "useCollapsibleEditorHeader.ts"),
    "utf8"
  );
  const headerHookStyles = extractStyleSheetEntries(headerHookContent);

  it("enforces vertical text centering on every non-allowlisted TextInput, BottomSheetTextInput, and *TextInput* wrapper across src/", () => {
    const violations: string[] = [];
    const inputTagRe = /<([A-Za-z0-9_]*TextInput[A-Za-z0-9_]*)(?=\s|\/?>)([\s\S]*?)\/>/g;

    for (const filePath of sourceFiles) {
      const relPath = toRelPath(filePath);
      const content = fs.readFileSync(filePath, "utf8");
      const fileStyles = extractStyleSheetEntries(content);
      const allowlistedKeys = TALL_MULTILINE_NOTES_ALLOWLIST.get(relPath);

      let match: RegExpExecArray | null;
      while ((match = inputTagRe.exec(content)) !== null) {
        const tagName = match[1];
        const attrs = match[2];

        // KeyboardViewportTextInput injects VERTICAL_CENTER_TEXT_STYLE directly
        if (
          tagName === "KeyboardViewportTextInput" ||
          (relPath === "src/components/KeyboardViewport.tsx" &&
            attrs.includes("VERTICAL_CENTER_TEXT_STYLE"))
        ) {
          continue;
        }

        const styleRefs = Array.from(
          attrs.matchAll(/\b(?:styles|componentStyles|editorHeaderStyles)\.([A-Za-z0-9_]+)/g)
        ).map((m) => ({
          source: m[0].split(".")[0],
          key: m[1],
        }));

        if (styleRefs.length === 0) {
          if (!hasVerticalCentering(attrs)) {
            violations.push(
              `${relPath}: <${tagName}> has no vertically centered style`
            );
          }
          continue;
        }

        const isAllowlistedNotes = styleRefs.some(
          (ref) => allowlistedKeys?.has(ref.key)
        );

        const resolvedBodies = styleRefs
          .map((ref) => {
            if (ref.source === "editorHeaderStyles") {
              return headerHookStyles.get(ref.key) ?? "";
            }
            return fileStyles.get(ref.key) ?? "";
          })
          .join("\n");

        if (isAllowlistedNotes) {
          if (!hasTopAlignment(resolvedBodies)) {
            violations.push(
              `${relPath}: allowlisted multiline notes <${tagName}> must explicitly set textAlignVertical: "top"`
            );
          }
          continue;
        }

        if (!hasVerticalCentering(resolvedBodies)) {
          const refNames = styleRefs.map((r) => `${r.source}.${r.key}`).join(", ");
          violations.push(
            `${relPath}: <${tagName}> (${refNames}) omits vertical centering (VERTICAL_CENTER_TEXT_STYLE or textAlignVertical: "center" + includeFontPadding: false)`
          );
        }

        // Multiline collapsible header inputs must not set minHeight on TextInput itself (prevents iOS UITextView top-pinning)
        if (
          styleRefs.some(
            (r) =>
              r.source === "editorHeaderStyles" && r.key === "headerTextInput"
          ) &&
          /\bminHeight\s*:/.test(resolvedBodies)
        ) {
          violations.push(
            `${relPath}: multiline editorHeaderStyles.headerTextInput must not set minHeight directly on TextInput`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("enforces vertical text centering on interactive button, chip, pill, segment, and menu label styles across src/", () => {
    const violations: string[] = [];

    for (const filePath of sourceFiles) {
      const relPath = toRelPath(filePath);
      const content = fs.readFileSync(filePath, "utf8");
      const fileStyles = extractStyleSheetEntries(content);

      for (const [styleKey, styleBody] of fileStyles.entries()) {
        if (!INTERACTIVE_LABEL_STYLE_KEY_RE.test(styleKey)) {
          continue;
        }

        // Skip color/weight-only state modifiers (e.g. defaultButtonText: { color: Colors.white })
        const definesTypography =
          /\bfontSize\s*:/.test(styleBody) || /\bfontFamily\s*:/.test(styleBody);
        if (!definesTypography) {
          continue;
        }

        if (!hasVerticalCentering(styleBody)) {
          violations.push(
            `${relPath}: StyleSheet "${styleKey}" omits vertical centering (VERTICAL_CENTER_TEXT_STYLE or textAlignVertical: "center" + includeFontPadding: false)`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("runtime-verifies vertical centering across shared input, button, chip, modal, and menu primitives", () => {
    const { getByLabelText, getByTestId, getByText } = renderWithSafeArea(
      <>
        <PrimaryButton title="Save Changes" onPress={jest.fn()} />
        <PrimaryButton
          title="Compact Action"
          size="compact"
          onPress={jest.fn()}
        />
        <SelectableChip label="Strength" selected={false} onPress={jest.fn()} />
        <SelectableChip
          label="Shoulders"
          variant="accent"
          size="sm"
          selected
          onPress={jest.fn()}
        />
        <SelectableChip
          label="Dumbbells"
          variant="neutral"
          size="sm"
          selected
          onPress={jest.fn()}
        />
        <MetadataPill label="Category Tag" variant="primary" />
        <MetadataPill label="Focus Tag" variant="accent" />
        <MetadataPill label="Equipment Tag" variant="neutral" />
        <Input title="Workout Title" />
        <IntervalInput defaultText="Warmup" />
        <KeyboardViewport testID="compliance-kv">
          <KeyboardViewportTextInput testID="compliance-kv-input" />
          <KeyboardViewportTextInput
            testID="compliance-kv-notes"
            multiline
            style={{ textAlignVertical: "top" }}
          />
        </KeyboardViewport>
        <EditorKebabMenu
          onShare={jest.fn()}
          shareLabel="Share Item"
          onDelete={jest.fn()}
          deleteLabel="Delete Item"
          triggerTestID="compliance-kebab-trigger"
          menuTestID="compliance-kebab-card"
        />
        <BandColorPicker
          usedBand={true}
          bandColor="red"
          onToggleBand={jest.fn()}
          onSelectColor={jest.fn()}
          toggleTestID="compliance-band-toggle"
          colorTestIDPrefix="compliance-band-color"
        />
        <CustomAlertModal
          visible={true}
          options={{
            title: "Confirm",
            message: "Proceed?",
            buttons: [
              { text: "Cancel Action", style: "cancel" },
              { text: "Discard Action", style: "destructive" },
              { text: "Delete Action", style: "destructive", emphasis: "primary" },
              { text: "Confirm Action", style: "default" },
            ],
          }}
          onDismiss={jest.fn()}
        />
      </>
    );

    const expectVerticallyCentered = (styleProp: unknown) => {
      const flat = StyleSheet.flatten(styleProp as any);
      expect(flat.textAlignVertical).toBe("center");
      expect(flat.includeFontPadding).toBe(false);
    };

    expectVerticallyCentered(getByText("Save Changes").props.style);
    expectVerticallyCentered(getByText("Compact Action").props.style);
    expectVerticallyCentered(getByText("Strength").props.style);
    expectVerticallyCentered(getByText("Shoulders").props.style);
    expectVerticallyCentered(getByText("Dumbbells").props.style);
    expectVerticallyCentered(getByText("Category Tag").props.style);
    expectVerticallyCentered(getByText("Focus Tag").props.style);
    expectVerticallyCentered(getByText("Equipment Tag").props.style);
    expectVerticallyCentered(getByLabelText("Workout Title").props.style);
    expectVerticallyCentered(getByText("Red").props.style);
    expectVerticallyCentered(getByText("Cancel Action").props.style);
    expectVerticallyCentered(getByText("Discard Action").props.style);
    expectVerticallyCentered(getByText("Delete Action").props.style);
    expectVerticallyCentered(getByText("Confirm Action").props.style);
    expectVerticallyCentered(getByTestId("compliance-kv-input").props.style);

    // Tall multiline notes opt-out preserves textAlignVertical: "top"
    const notesStyle = StyleSheet.flatten(
      getByTestId("compliance-kv-notes").props.style
    );
    expect(notesStyle.textAlignVertical).toBe("top");
    expect(notesStyle.includeFontPadding).toBe(false);

    // EditorKebabMenu opens with vertically centered Share and Delete labels and content-hugging card
    fireEvent.press(getByTestId("compliance-kebab-trigger"));
    expectVerticallyCentered(getByText("Share Item").props.style);
    expectVerticallyCentered(getByText("Delete Item").props.style);
    const kebabCardStyle = StyleSheet.flatten(
      getByTestId("compliance-kebab-card").props.style
    );
    expect(kebabCardStyle.minWidth).toBeUndefined();

    // Collapsible editor header input centers 1-line and 2-line text naturally on iOS & Android
    const headerInputStyle = StyleSheet.flatten(
      editorHeaderStyles.headerTextInput
    );
    expectVerticallyCentered(headerInputStyle);
    expect(headerInputStyle.minHeight).toBeUndefined();
    expect(headerInputStyle.maxHeight).toBe(EDITOR_NAME_INPUT_MAX_HEIGHT);
  });
});
