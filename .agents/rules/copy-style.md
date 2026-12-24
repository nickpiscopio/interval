# Copy & Writing Style Rule

All user-facing copy across both the **Interval mobile application** (iOS and Android) and the **Interval static website** (`web/`) MUST follow these writing standards:

## 1. No Em-Dashes in User-Facing Copy

- **Strictly forbidden:** Do NOT use em-dashes (`—`, `\u2014`, `&mdash;`, `&#8212;`, or `&#x2014;`) anywhere in user-facing text for either the mobile app or the website.
- **Scope:**
  - All app localization dictionaries (`src/i18n/en.json`, `src/i18n/es.json`, `src/i18n/fr.json`) and fallback user-facing copy catalogs (such as `src/constants/badges.ts`).
  - All website HTML pages (`web/**/*.html`, including `<title>`, Open Graph / Twitter metadata, headings, body copy, and footers) and website JavaScript / i18n bundles (`web/assets/i18n.js`, `web/assets/share-page.js`, `web/assets/landing.js`, `web/assets/codec.js`, and any future non-minified scripts).
- **Preferred alternatives:** Use natural punctuation suited to the sentence and locale: colons (`:`), commas (`,`), periods (`.`), parentheses (`(...)`), or vertical bars (`|`) in page titles.
- **Automated enforcement:** This rule is enforced in CI by `src/__tests__/EmDashCompliance.test.ts`, which fails the test suite if any em-dash is introduced in covered website files, app localization dictionaries, or fallback badge copy.
