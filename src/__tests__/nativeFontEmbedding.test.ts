import fs from "fs";
import path from "path";

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");

const REQUIRED_POPPINS_FONTS = [
  "Poppins-Regular.ttf",
  "Poppins-Medium.ttf",
  "Poppins-Bold.ttf",
] as const;

describe("Native Poppins font embedding", () => {
  it("declares all three active Poppins font weights in the Expo expo-font config plugin", () => {
    const appJsonPath = path.join(PROJECT_ROOT, "app.json");
    const appConfig = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
    const plugins: unknown[] = appConfig?.expo?.plugins ?? [];

    const expoFontPlugin = plugins.find(
      (plugin): plugin is [string, { fonts?: string[] }] =>
        Array.isArray(plugin) && plugin[0] === "expo-font"
    );

    expect(expoFontPlugin).toBeDefined();

    const configuredFonts = expoFontPlugin?.[1]?.fonts ?? [];
    for (const fontFile of REQUIRED_POPPINS_FONTS) {
      const expectedRelativePath = `./assets/fonts/${fontFile}`;
      expect(configuredFonts).toContain(expectedRelativePath);
      expect(
        fs.existsSync(path.resolve(PROJECT_ROOT, expectedRelativePath))
      ).toBe(true);
    }
  });

  it("registers all three Poppins fonts in iOS Info.plist UIAppFonts", () => {
    const infoPlistPath = path.join(PROJECT_ROOT, "ios", "Interval", "Info.plist");
    const infoPlist = fs.readFileSync(infoPlistPath, "utf8");

    const uiAppFontsMatch = infoPlist.match(
      /<key>UIAppFonts<\/key>\s*<array>([\s\S]*?)<\/array>/
    );
    expect(uiAppFontsMatch).not.toBeNull();

    const uiAppFontsBlock = uiAppFontsMatch?.[1] ?? "";
    for (const fontFile of REQUIRED_POPPINS_FONTS) {
      expect(uiAppFontsBlock).toContain(`<string>${fontFile}</string>`);
    }
  });

  it("includes all three Poppins fonts as iOS Xcode bundle resources", () => {
    const iosRoot = path.join(PROJECT_ROOT, "ios");
    const pbxprojPath = path.join(
      iosRoot,
      "Interval.xcodeproj",
      "project.pbxproj"
    );
    const pbxproj = fs.readFileSync(pbxprojPath, "utf8");

    const resourcesPhaseMatch = pbxproj.match(
      /\/\* Begin PBXResourcesBuildPhase section \*\/([\s\S]*?)\/\* End PBXResourcesBuildPhase section \*\//
    );
    expect(resourcesPhaseMatch).not.toBeNull();
    const resourcesPhase = resourcesPhaseMatch?.[1] ?? "";

    const buildFileSectionMatch = pbxproj.match(
      /\/\* Begin PBXBuildFile section \*\/([\s\S]*?)\/\* End PBXBuildFile section \*\//
    );
    expect(buildFileSectionMatch).not.toBeNull();
    const buildFileSection = buildFileSectionMatch?.[1] ?? "";

    const fileRefSectionMatch = pbxproj.match(
      /\/\* Begin PBXFileReference section \*\/([\s\S]*?)\/\* End PBXFileReference section \*\//
    );
    expect(fileRefSectionMatch).not.toBeNull();
    const fileRefSection = fileRefSectionMatch?.[1] ?? "";

    for (const fontFile of REQUIRED_POPPINS_FONTS) {
      const escapedFont = fontFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const fileRefRegex = new RegExp(
        `([A-F0-9]{24})\\s*/\\*\\s*${escapedFont}\\s*\\*/\\s*=\\s*\\{[^}]*path\\s*=\\s*"?([^";]+)"?;[^}]*\\};`
      );
      const fileRefMatch = fileRefSection.match(fileRefRegex);
      expect(fileRefMatch).not.toBeNull();

      const fileRefId = fileRefMatch?.[1] ?? "";
      const relativeFontPath = fileRefMatch?.[2] ?? "";
      expect(fs.existsSync(path.resolve(iosRoot, relativeFontPath))).toBe(true);

      const buildFileRegex = new RegExp(
        `([A-F0-9]{24})\\s*/\\*\\s*${escapedFont}\\s+in\\s+Resources\\s*\\*/\\s*=\\s*\\{[^}]*fileRef\\s*=\\s*${fileRefId}[^}]*\\};`
      );
      const buildFileMatch = buildFileSection.match(buildFileRegex);
      expect(buildFileMatch).not.toBeNull();

      const buildFileId = buildFileMatch?.[1] ?? "";
      expect(resourcesPhase).toContain(buildFileId);
    }
  });

  it("ships all three Poppins font files in Android native font assets", () => {
    const androidFontsDir = path.join(
      PROJECT_ROOT,
      "android",
      "app",
      "src",
      "main",
      "assets",
      "fonts"
    );

    for (const fontFile of REQUIRED_POPPINS_FONTS) {
      const sourcePath = path.join(PROJECT_ROOT, "assets", "fonts", fontFile);
      const androidAssetPath = path.join(androidFontsDir, fontFile);

      expect(fs.existsSync(androidAssetPath)).toBe(true);
      expect(
        fs.readFileSync(androidAssetPath).equals(fs.readFileSync(sourcePath))
      ).toBe(true);
    }
  });
});
