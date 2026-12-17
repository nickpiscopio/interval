import fs from "fs";
import path from "path";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const SRC_ROOT = path.join(PROJECT_ROOT, "src");

/**
 * Explicit allowlist for the 6-dot drag grip (`MaterialIcons` `drag-indicator`).
 * All other app icons must use `Ionicons`, except for the documented allowlisted
 * edit pencil (`MaterialCommunityIcons` `pencil-outline`) and custom SVGs
 * (`ResistanceBandIcon` and `WorkoutsTabIcon`).
 */
const DRAG_GRIP_MATERIAL_ICONS_ALLOWLIST = new Set([
  "src/screens/CreateRoutineScreen.tsx",
  "src/screens/CreateTimerScreen.tsx",
  "src/screens/CreateLiftingWorkoutScreen.tsx",
  "src/screens/SelectTimerScreen.tsx",
]);

/**
 * Explicit user-authorized allowlist for the edit pencil icon
 * (`MaterialCommunityIcons` `pencil-outline`) per ADR 0016 Section 8.
 */
const EDIT_PENCIL_MATERIAL_COMMUNITY_ICONS_ALLOWLIST = new Set([
  "src/components/AnalyticsTabView.tsx",
  "src/screens/GenerateLiftingWorkoutScreen.tsx",
  "src/screens/RoutineDetailScreen.tsx",
]);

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

describe("App-Wide Icon Library Standardization Compliance", () => {
  const sourceFiles = getAllAppSourceFiles();

  it("forbids importing non-allowlisted icon libraries across all source files", () => {
    const violations: string[] = [];

    const namedExpoVectorIconsRe =
      /import\s*\{([^}]+)\}\s*from\s*["']@expo\/vector-icons["']/g;
    const subpathExpoVectorIconsRe =
      /from\s*["']@expo\/vector-icons\/([^"']+)["']/g;
    const directRnVectorIconsRe =
      /from\s*["']react-native-vector-icons(?:\/[^"']*)?["']/g;

    for (const filePath of sourceFiles) {
      const relPath = toRelPath(filePath);
      const content = fs.readFileSync(filePath, "utf8");

      let match: RegExpExecArray | null;
      while ((match = namedExpoVectorIconsRe.exec(content)) !== null) {
        const specifiers = match[1]
          .split(",")
          .map((s) => s.trim().split(/\s+as\s+/)[0].trim())
          .filter(Boolean);

        for (const spec of specifiers) {
          if (spec === "Ionicons") {
            continue;
          }
          if (
            spec === "MaterialIcons" &&
            DRAG_GRIP_MATERIAL_ICONS_ALLOWLIST.has(relPath)
          ) {
            continue;
          }
          if (
            spec === "MaterialCommunityIcons" &&
            EDIT_PENCIL_MATERIAL_COMMUNITY_ICONS_ALLOWLIST.has(relPath)
          ) {
            continue;
          }
          violations.push(`${relPath}: disallowed @expo/vector-icons import "${spec}"`);
        }
      }

      while ((match = subpathExpoVectorIconsRe.exec(content)) !== null) {
        const subpath = match[1];
        if (subpath !== "Ionicons") {
          violations.push(
            `${relPath}: disallowed @expo/vector-icons subpath "${subpath}"`
          );
        }
      }

      if (directRnVectorIconsRe.test(content)) {
        violations.push(`${relPath}: disallowed react-native-vector-icons import`);
      }
      directRnVectorIconsRe.lastIndex = 0;
    }

    expect(violations).toEqual([]);
  });

  it("restricts allowlisted MaterialIcons usages strictly to the 6-dot drag-indicator grip", () => {
    const violations: string[] = [];
    const materialIconTagRe = /<MaterialIcons\b([\s\S]*?)\/>/g;

    for (const relPath of DRAG_GRIP_MATERIAL_ICONS_ALLOWLIST) {
      const fullPath = path.join(PROJECT_ROOT, relPath);
      const content = fs.readFileSync(fullPath, "utf8");

      const matches = Array.from(content.matchAll(materialIconTagRe));
      expect(matches.length).toBeGreaterThan(0);

      for (const m of matches) {
        const attrs = m[1];
        const nameMatch = attrs.match(/\bname\s*=\s*["']([^"']+)["']/);
        const iconName = nameMatch ? nameMatch[1] : "<dynamic>";
        if (iconName !== "drag-indicator") {
          violations.push(
            `${relPath}: MaterialIcons used with non-grip name "${iconName}"`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("restricts allowlisted MaterialCommunityIcons usages strictly to the pencil-outline edit icon", () => {
    const violations: string[] = [];
    const materialCommunityIconTagRe = /<MaterialCommunityIcons\b([\s\S]*?)\/>/g;

    for (const relPath of EDIT_PENCIL_MATERIAL_COMMUNITY_ICONS_ALLOWLIST) {
      const fullPath = path.join(PROJECT_ROOT, relPath);
      const content = fs.readFileSync(fullPath, "utf8");

      const matches = Array.from(content.matchAll(materialCommunityIconTagRe));
      expect(matches.length).toBeGreaterThan(0);

      for (const m of matches) {
        const attrs = m[1];
        const nameMatch = attrs.match(/\bname\s*=\s*["']([^"']+)["']/);
        const iconName = nameMatch ? nameMatch[1] : "<dynamic>";
        if (iconName !== "pencil-outline") {
          violations.push(
            `${relPath}: MaterialCommunityIcons used with non-pencil name "${iconName}"`
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("preserves documented custom SVG icon exceptions (ResistanceBandIcon and WorkoutsTabIcon)", () => {
    const resistanceBandIconPath = path.join(
      SRC_ROOT,
      "components",
      "ResistanceBandIcon.tsx"
    );
    const setResistanceRowPath = path.join(
      SRC_ROOT,
      "components",
      "SetResistanceRow.tsx"
    );
    const workoutsTabIconPath = path.join(
      SRC_ROOT,
      "components",
      "WorkoutsTabIcon.tsx"
    );
    const selectTimerScreenPath = path.join(
      SRC_ROOT,
      "screens",
      "SelectTimerScreen.tsx"
    );

    expect(fs.existsSync(resistanceBandIconPath)).toBe(true);
    expect(fs.readFileSync(setResistanceRowPath, "utf8")).toContain(
      "ResistanceBandIcon"
    );
    expect(fs.existsSync(workoutsTabIconPath)).toBe(true);
    expect(fs.readFileSync(selectTimerScreenPath, "utf8")).toContain(
      "WorkoutsTabIcon"
    );
  });
});
