---
name: test-and-verify
description: Run the full test suite (unit, UI, localization, and coverage thresholds) to enforce the Definition of Done (DoD) before completing any task or feature.
---

# Test and Verify Skill

Use this skill whenever verifying functionality, running regression checks, or verifying the Definition of Done before declaring any task complete.

## How to Run Tests

### 1. Run Complete Test Suite with Coverage Report
```bash
npm run test:coverage
```
Runs all 26+ test suites across:
- **Services & Logic**: `timerGenerator`, `badgeService`
- **Constants & Catalogs**: `exerciseCatalog`, `badges`, `defaultTimers`, `styleConstants`
- **Localization Parity & AST Scans**: `src/i18n/__tests__/i18n.test.ts`
- **UI Components & Modals**: `Themed`, `Input`, `IntervalInput`, `CustomAlertModal`, `ExercisePickerModal`, `PrimaryButton`, `HelperComponents`, `AlertContext`
- **Screens**: `SelectTimerScreen`, `CreateTimerScreen`, `TimerScreen`, `CompletionScreen`, `AwardsScreen`, `GenerateTimerScreen`, `NotFoundScreen`
- **Navigation & Lifecycle**: `Navigation`, `hooks`, `Interval`, `base64`

### 2. Fast Watch Mode (for local development)
```bash
npm run test:watch
```

### 3. All Tests Once
```bash
npm run test:all
```

## Definition of Done (DoD) Checklist
Before completing any user request or feature, announce each verification step to the user in the format: `[Step x/7] <Step Title>`:
1. **Tests Added**: Unit and UI tests must be added or updated for new or modified functionality.
2. **Coverage Verified**: Run `npm run test:coverage` and confirm all test suites pass with statements >= 90% and lines >= 90%.
3. **Localization Checked**: Ensure all UI strings use `t(...)` keys and exist with 100% parity across `en.json`, `es.json`, and `fr.json`.
4. **No Regressions**: Zero failing tests across the entire test suite.
5. **Upgrade & Migration Check**: Compare changes against the previous released version — using the latest release git tag if present, falling back to the most recent commit that bumped the release version or build number in app configuration (`app.json`) or native build settings (`android/app/build.gradle`, iOS `Info.plist` / project settings). *(Recommendation: tag releases in git going forward for a deterministic baseline.)* Check both:
   - **Persisted `AsyncStorage` Keys & Model Schemas**: Whenever breaking changes occur, verify an idempotent migration script and an automated upgrade test simulating the previous released version's storage shape are in place.
   - **Native Install/Upgrade Compatibility**: Verify version codes, build numbers, permissions, and native configuration changes install and upgrade cleanly over prior builds.
6. **Firebase Analytics Coverage**: Per `.agents/rules/telemetry.md`, confirm all new or modified user-facing screens and interactions emit zero-PII `snake_case` GA4 events registered in `AnalyticsEventMap` via `analyticsService` (never importing `@react-native-firebase/*` directly), verified at the global `@react-native-firebase/analytics` SDK mock seam.
7. **Accessibility Compliance**: Confirm all new or modified screens and controls provide `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityRole="header"` on screen titles, `accessibilityHint` on non-obvious gestures, `accessibilityLiveRegion="polite"` on live status updates, minimum `44–48px` touch targets, and Dynamic Type safe `minHeight` sizing.
