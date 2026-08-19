// The product's name, in one place. It used to be a string literal repeated fifteen times across
// six screens — every AppShell call site, every mobile header, the wizard sidebar and the login
// hero — which is precisely why renaming it was a chore rather than an edit.
export const BRAND_NAME = 'PACT'

// What the initials stand for. Shown where there is room to explain them, not in the chrome.
export const BRAND_TAGLINE = 'Precision Agriculture Climate Telemetry'

// Lives in public/ so it is a plain URL rather than a bundled import: the favicon in index.html
// needs it before any JavaScript has run.
//
// It is a light-background lockup — the tagline underneath the tile is near-black (#3a5a4a) — so
// it cannot go on the dark green hero or the wizard's green sidebar without a light variant.
// Those places use the wordmark above instead.
export const BRAND_LOGO_SRC = '/pact_logo.svg'
