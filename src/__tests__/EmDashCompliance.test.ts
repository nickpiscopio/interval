import fs from "fs";
import path from "path";
import { BADGE_CATALOG } from "../constants/badges";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const WEB_ROOT = path.join(PROJECT_ROOT, "web");
const I18N_ROOT = path.join(PROJECT_ROOT, "src", "i18n");

const EM_DASH_PATTERN = /\u2014|&mdash;|&#8212;|&#x2014;/i;

const APP_LOCALE_FILES = [
  path.join(I18N_ROOT, "en.json"),
  path.join(I18N_ROOT, "es.json"),
  path.join(I18N_ROOT, "fr.json"),
];

function collectWebsiteUserFacingFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) {
        continue;
      }
      results.push(...collectWebsiteUserFacingFiles(fullPath));
    } else if (
      entry.name.endsWith(".html") ||
      (entry.name.endsWith(".js") && !entry.name.endsWith(".min.js"))
    ) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function toRelPath(filePath: string): string {
  return path.relative(PROJECT_ROOT, filePath).split(path.sep).join("/");
}

function collectJsonStringViolations(
  node: unknown,
  relPath: string,
  keyPath: string,
  violations: string[]
): void {
  if (typeof node === "string") {
    if (EM_DASH_PATTERN.test(node)) {
      violations.push(`${relPath} [${keyPath}]: ${JSON.stringify(node)}`);
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, index) => {
      collectJsonStringViolations(item, relPath, `${keyPath}[${index}]`, violations);
    });
    return;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = keyPath ? `${keyPath}.${key}` : key;
      collectJsonStringViolations(value, relPath, nextPath, violations);
    }
  }
}

describe("Em-Dash Prohibition Compliance", () => {
  it("forbids em-dashes (— and &mdash;) in all website user-facing HTML and JS files", () => {
    const files = collectWebsiteUserFacingFiles(WEB_ROOT);
    const relPaths = files.map(toRelPath);

    expect(relPaths).toEqual(
      expect.arrayContaining([
        "web/index.html",
        "web/404.html",
        "web/timer/index.html",
        "web/workout/index.html",
        "web/routine/index.html",
        "web/assets/i18n.js",
        "web/assets/share-page.js",
        "web/assets/landing.js",
        "web/assets/codec.js",
      ])
    );
    expect(relPaths).not.toContain("web/assets/fflate.min.js");

    const violations: string[] = [];

    for (const filePath of files) {
      const relPath = toRelPath(filePath);
      const lines = fs.readFileSync(filePath, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (EM_DASH_PATTERN.test(line)) {
          violations.push(`${relPath}:${index + 1}: ${line.trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it("forbids em-dashes (— and &mdash;) in all app localization dictionaries (EN, ES, FR)", () => {
    const violations: string[] = [];

    for (const filePath of APP_LOCALE_FILES) {
      expect(fs.existsSync(filePath)).toBe(true);
      const relPath = toRelPath(filePath);
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      collectJsonStringViolations(parsed, relPath, "", violations);
    }

    expect(violations).toEqual([]);
  });

  it("forbids em-dashes (—) in fallback badge catalog user-facing copy", () => {
    const violations: string[] = [];

    for (const badge of BADGE_CATALOG) {
      for (const field of ["name", "tagline", "description"] as const) {
        const value = badge[field];
        if (EM_DASH_PATTERN.test(value)) {
          violations.push(`src/constants/badges.ts [${badge.id}.${field}]: ${JSON.stringify(value)}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
