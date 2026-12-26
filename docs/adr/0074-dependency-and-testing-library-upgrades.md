# 74. Dependency and Testing Library Upgrades (RNTL v13 & Expo SDK 58 Alignment)

**Status:** Accepted

## Context

Following the upgrade to Expo SDK 58, React 19.3, and React Native 0.88, running `npm install` emitted deprecation warnings for two testing dependencies:

- `@testing-library/react-native` (`^12.9.0`): React Native Testing Library v12 reached end-of-life, prompting migration to maintained v13 or v14.
- `@testing-library/jest-native` (`^5.4.3`): Deprecated in favor of the built-in Jest matchers included in `@testing-library/react-native` v12.4+ and unused anywhere in `src/` or `jest.setup.js`.

In addition, auditing dependencies with `npm outdated` and `npx expo install --check` identified patch and compatible minor updates required for full Expo SDK 58 alignment and current React Navigation v7 stability.

## Decision

Upgrade `@testing-library/react-native` to the latest maintained v13 release (`^13.3.3`), remove `@testing-library/jest-native`, and apply only safe, conflict-free patch and minor updates aligned with Expo SDK 58 (`npx expo install --check`) and React Navigation v7.

### Upgraded and Removed Packages

| Package | Previous (`package.json` / installed) | Updated (`package.json` / installed) | Reason |
| --- | --- | --- | --- |
| `@testing-library/react-native` | `^12.9.0` (`12.9.0`) | `^13.3.3` (`13.3.3`) | Move off deprecated v12 to maintained v13 compatible with React 19.3, RN 0.88, `react-test-renderer@19.3.0`, and Jest 30 |
| `@testing-library/jest-native` | `^5.4.3` (`5.4.3`) | **Removed** | Deprecated and unused; matchers are built into `@testing-library/react-native` |
| `expo` | `~58.1.0` (`58.1.4`) | `~58.1.5` (`58.1.5`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `expo-linking` | `~58.0.17` (`58.0.17`) | `~58.0.18` (`58.0.18`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `expo-splash-screen` | `~58.0.15` (`58.0.15`) | `~58.0.16` (`58.0.16`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `jest-expo` | `~58.0.16` (`58.0.17`) | `~58.0.18` (`58.0.18`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `react-native` | `0.88.1` (`0.88.1`) | `0.88.2` (`0.88.2`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `@react-native/jest-preset` | `^0.88.0` (`0.88.2`) | `^0.88.2` (`0.88.2`) | Align declared range with `react-native@0.88.2` |
| `react-native-screens` | `~4.30.1` (`4.30.1`) | `~4.31.0` (`4.31.0`) | Expo SDK 58 expected compatible minor (`npx expo install --check`) |
| `react-native-worklets` | `0.13.0` (`0.13.0`) | `0.13.3` (`0.13.3`) | Expo SDK 58 expected patch (`npx expo install --check`) |
| `@react-navigation/native` | `^7.3.8` (`7.5.4`) | `^7.5.5` (`7.5.5`) | Safe in-range patch update |
| `@react-navigation/native-stack` | `^7.17.10` (`7.21.3`) | `^7.22.0` (`7.22.0`) | Safe in-range minor update |
| `@react-navigation/stack` | `^7.10.24` (`7.12.4`) | `^7.13.0` (`7.13.0`) | Safe in-range minor update |

### Packages Deliberately Held Back

The following outdated packages were audited and intentionally kept at their current versions to avoid breaking native-module or major-version regressions outside Expo SDK 58:

- `@testing-library/react-native` (`14.1.1`): Replaces `react-test-renderer` with `test-renderer@^1.0.0` and moves to async-first rendering, which would require rewriting synchronous `render()` calls across 50+ test suites. v13.3.3 is actively maintained and has zero deprecation warnings.
- `@babel/core` (`8.1.9`): Major v8 upgrade; Expo SDK 58 and Metro still target Babel 7.
- `@react-native-async-storage/async-storage` (`3.2.1`): Major v3 upgrade; Expo SDK 58 pins `2.2.0`.
- `react`, `react-dom`, `react-test-renderer` (`19.3.1`): Expo SDK 58 pins `19.3.0`.
- `react-native` and `@react-native/jest-preset` (`0.89.1`): Minor RN release beyond Expo SDK 58's `0.88.2` target.
- `react-native-executorch` (`1.0.0`): Major 1.0 native/API upgrade out of scope for conflict-free maintenance updates.
- `react-native-gesture-handler` (`3.5.2`), `react-native-reanimated` (`4.9.0`), `react-native-svg` (`15.16.2`), `react-native-web` (`0.22.0`), `react-native-worklets` (`0.15.0`): Pinned by Expo SDK 58 (`npx expo install --check` reports all current versions as up to date).
- `typescript` (`7.1.2`): Major v7 upgrade; retained `~6.0.3` for compiler stability.

## Alternatives Considered

- **Upgrade directly to `@testing-library/react-native` v14**:
  - *Pros*: Moves onto the newest major release and `test-renderer` v1.
  - *Cons*: Introduces breaking async render API changes across the entire UI test suite with no functional benefit over maintained v13.3.3 on React 19.3 / RN 0.88.
- **Upgrade only `@testing-library/react-native` without Expo SDK 58 patch alignment**:
  - *Pros*: Smaller `package-lock.json` diff.
  - *Cons*: Leaves `npx expo install --check` reporting 7 mismatched Expo SDK 58 packages (`expo`, `expo-linking`, `expo-splash-screen`, `jest-expo`, `react-native`, `react-native-screens`, `react-native-worklets`).

## Consequences

- **Zero Testing Library Deprecation Warnings**: `npm install` completes cleanly with no `@testing-library/react-native` or `@testing-library/jest-native` deprecation warnings and zero peer-dependency conflicts.
- **Full Expo SDK 58 Alignment**: `CI=1 npx expo install --check` passes with `Dependencies are up to date`.
- **Zero Test or Type Regressions**: All 109 non-native-prebuild Jest suites (1,391 tests) pass with coverage above all thresholds (93.50% statements, 84.68% branches, 94.90% functions, 94.64% lines) and `npx tsc --noEmit` exits cleanly with zero errors. No test setup or assertion changes were required for `@testing-library/react-native@13.3.3`.
