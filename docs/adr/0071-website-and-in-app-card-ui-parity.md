# 71. Website and In-App Card UI Parity

**Status:** Accepted

## Context

The static web companion (`web/`, introduced in [ADR-0070](0070-universal-link-sharing-and-static-web-companion.md)) runs on zero-build HTML/CSS/JS while the iOS and Android app runs on React Native using design system tokens in `src/constants/Colors.ts`, `src/constants/Spacing.ts`, and `src/constants/FontSize.ts`. Because the two surfaces do not share a runtime component library, the Timer, Weight Lifting Workout, and Routine cards on the Share Pages (`web/timer/`, `web/workout/`, `web/routine/`) and the Landing Page (`web/index.html`) had drifted away from the real in-app cards in `src/screens/SelectTimerScreen.tsx` and `src/components/RoutinesTabView.tsx`.

When a recipient opens a Share Link or a prospective user previews Interval on the Landing Page, seeing cards that match the exact visual hierarchy, badges, icons, Workout Color accent bars, and Play buttons of the mobile app builds immediate recognition and trust. Allowing the website cards to drift again would create subtle, hard-to-notice cross-surface inconsistency.

## Decision

1. **Lockstep UI Parity Contract for Timer, Weight Lifting Workout, and Routine Cards**:
   - The website Share Pages (at the top of each share preview above the detailed interval, exercise, or slot breakdown) and the 3 corresponding Landing Page showcase cards (preserving the playful SVG illustrations above them) MUST mirror the exact design tokens, information architecture, icons, and layout of the in-app cards:
     - **Shared Card Surface**: Borderless white surface (`#FFFFFF`), `16px` corner radius (`RADIUS.md`), `SHADOWS.card` (`2px 2px 4px rgba(0, 0, 0, 0.05)`), `16px` padding, right-side blue Play button (`44x44px`, `16px` radius, `#1A6CCC`, white `play` icon `20px`), and inline SVG icons matching Ionicons (`repeat`, `time-outline`, `barbell`, `calendar-outline`, `sparkles`, `play`).
     - **Timer Card**: Optional `6px` left-edge Workout Color accent bar (matching `getWorkoutColorAccentStyle`), bold title, optional generated sparkles badge (`#ECFDF5` fill, `1px solid #A7F3D0`, `#10B981` `sparkles` icon), rounds badge (`repeat` icon + localized rounds count), blue duration badge (`#EFF6FF` fill, `#1A6CCC` text + `time-outline` icon + formatted total duration), and right-side blue Play button.
     - **Weight Lifting Workout Card**: Optional `6px` left-edge Workout Color accent bar, bold title, optional generated sparkles badge, blue Lifting badge (`#EFF6FF` fill, bold `#1A6CCC` text + `barbell` icon), exercise count badge, set count badge, and right-side blue Play button.
     - **Routine Card**: Borderless white surface (no left accent bar), bold title, "Next" row with `8x8px` colored dot (next workout color, fallback `#1A6CCC`) and `#1A6CCC` text, workout count badge (`repeat` icon + localized count), last-performed badge (`calendar-outline` icon + localized "Not started yet" on static/share previews), and right-side blue Play button.
2. **Deliberate Static CSS Mirroring Trade-Off**:
   - Rather than introducing a web build step or React Native Web bundler solely to share 3 cards, we deliberately mirror the in-app tokens in `web/assets/styles.css` (`.app-card*`) and `web/assets/landing.css` (`.feature-card-preview`), keeping `web/` zero-build and Cloudflare Pages-native.
   - All user-facing card labels remain localized across EN, ES, and FR in `web/assets/i18n.js` with zero em-dashes.
3. **Governance and Automated Verification**:
   - `.agents/rules/design-system.md` mandates that any future change to the in-app Timer, Weight Lifting Workout, or Routine cards MUST update the matching website cards on both the Share Pages and Landing Page in the same change.
   - `src/__tests__/webCompanion.test.ts` verifies the mirrored CSS tokens, Share Page card rendering, and Landing Page showcase card markup.

## Consequences

- Prospective users and Share Link recipients see an accurate preview of Interval's real mobile cards while preserving the Landing Page's playful SVG illustrations and zero-build static hosting.
- Updating an in-app Timer, Weight Lifting Workout, or Routine card now carries an explicit cross-surface requirement to update `web/assets/styles.css`, `web/assets/share-page.js`, `web/index.html`, and `web/assets/i18n.js` in lockstep.
