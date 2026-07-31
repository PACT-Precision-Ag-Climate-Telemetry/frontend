# Farmer-Facing Desktop Layout — Design

**Goal:** Give the farmer-facing side of AgriCarbon (currently a mobile "phone-shell" mockup even
on wide screens) a real desktop layout, without changing its mobile behavior at all.

**Context:** The admin side already got a desktop-first sidebar layout (`AdminDashboard.jsx` +
the `isAdmin` branch in `App.jsx`) in an earlier round of work. The farmer-facing side still
renders every screen inside `.phone-shell` — a container that is full-bleed below 481px (correct
mobile behavior) but becomes a fixed-width, rounded, shadowed card centered on the page above
481px. That's an acceptable *minimal* desktop treatment (it stopped looking like a literal phone
photo — see the `.phone-shell` fix from the previous round), but it is not a desktop-designed
layout: it's a phone screen with breathing room around it. This spec replaces it with two purpose-
built desktop layouts for the two distinct ways farmers use this app.

## Why two layouts, not one

The farmer-facing routes split cleanly into two groups with different usage patterns:

- **Group A — onboarding wizard** (`Login`, `ScreenS1`, `ScreenBaseline`, `ScreenS2`, `ScreenS3`,
  `ScreenS4`, `ScreenS5`): a linear, one-time, step-by-step form. Farmers go through this exactly
  once per plot registered.
- **Group B — the recurring app** (`SelectPlot`, `ScreenS6` dashboard, `ScreenS7` milestones,
  `ScreenS8` my-plots/profile): what a farmer opens every day to check their fields. Already has a
  3-tab `BottomNav` (`หน้าหลัก`/`การเจริญเติบโต`/`แปลงของฉัน`).

A wizard and a daily-use dashboard want different desktop shapes (a form reads best narrow and
centered; a dashboard wants to use the width). Forcing them into one shell would compromise both.

## Breakpoint

Reuse the existing cutoff: **481px**, the same one `.phone-shell` already uses (`@media
(min-width: 481px)` in `frontend/src/index.css`). Below it, every farmer-facing screen keeps its
current mobile rendering byte-for-byte — this spec only adds a new "above 481px" branch per route
group. Nothing about mobile rendering changes.

## Component 1: `AppShell` (Group B)

New shared component: `frontend/src/components/layout/AppShell.jsx`.

This is `AdminDashboard.jsx`'s existing sidebar/mobile-tab-bar shell, extracted so both Admin and
the farmer app use the same underlying layout primitive instead of two copies of the same
structure. Props:

```
<AppShell
  navItems={[{ key, label, path }]}   // sidebar links / mobile tab bar
  activeKey={string}
  brandTitle={string}                  // "AgriCarbon" — header text above nav
  footer={ReactNode}                   // optional — e.g. admin's name/email/logout block
>
  {children}                           // the screen's content
</AppShell>
```

Behavior (unchanged from `AdminDashboard.jsx`'s current implementation, just generalized):
- `md:` and up: fixed-width sidebar on the left (`md:w-56`), full-height, nav items stacked
  vertically, `brandTitle` + optional `footer` block.
- Below `md:`: top bar with `brandTitle` + a horizontal scrollable tab row.
- Content area: `max-w-6xl mx-auto p-4 md:p-8`, scrollable independently of the sidebar.

`AdminDashboard.jsx` is refactored to call `AppShell` with its existing 5 tabs instead of
containing the shell markup itself — no behavior change for admin, pure extraction.

Farmer usage: navItems are the same 3 destinations `BottomNav` already has today
(`หน้าหลัก` → `/select-plot` or `/dashboard/:plotId`, `การเจริญเติบโต` → `/milestones`,
`แปลงของฉัน` → `/my-plots`). `SelectPlot`, `ScreenS6`, `ScreenS7`, `ScreenS8` each keep their
existing data-fetching and internal logic untouched — only their outer wrapper (currently
`<div className="absolute inset-0 ...">` + their own header + `<BottomNav>`) changes to render
inside `<AppShell>` above 481px. Below 481px they keep rendering their current header +
`BottomNav` exactly as now (i.e. `AppShell` itself is responsible for the breakpoint switch,
individual screens don't need their own media-query logic).

## Component 2: `WizardShell` (Group A)

New component: `frontend/src/components/layout/WizardShell.jsx`.

```
<WizardShell currentStep={string}>   // same step key StepBar already uses
  {children}                          // the step's existing TopBar+StepBar+content+bottom-bar column
</WizardShell>
```

Layout, `md:` and up only (below that, renders `children` directly with no wrapper — identical to
today):
- Left panel, fixed width `md:w-[380px]` (close to today's phone-shell width, so the right panel's
  form doesn't need to change size), `bg-primary` (same green as `CreditCard`/`AdminDashboard`
  branding), full height. Content: "AgriCarbon" + tagline, then a checklist with the current step
  highlighted — sourced from the exact step list already hardcoded in
  `frontend/src/components/ui/StepBar.jsx` (`farmer`/`history`/`plot`/`prep`/`confirm`, labels
  `ข้อมูลเกษตรกร`/`ประวัติทำนา`/`แปลงนา`/`เตรียมนา`/`ยืนยัน`), not a new data source. `WizardShell`
  takes the same `currentStep` string `StepBar` already takes and does its own lookup against that
  list — it does not read `StepBar`'s internal state, since `StepBar` renders inside the right
  panel as it does today and the two stay independent, just visually in sync because both receive
  the same `currentStep` prop.
- Right panel: the screen's existing content column, capped at a readable max-width (e.g.
  `max-w-xl`) and centered within the remaining space — this is literally today's phone-shell
  column, just placed in a wider frame instead of centered on the whole page.

Every Group A screen wraps its existing return value in `<WizardShell currentStep="...">`, with
one exception per screen for what `currentStep` (and therefore which checklist item is
highlighted) means:
- `ScreenS1` → `"farmer"`, `ScreenBaseline` → `"history"`, `ScreenS2` → `"plot"`,
  `ScreenS3` → `"prep"`, `ScreenS4` → `"confirm"` — identical to the `currentStep` value each
  screen already passes to its own `<StepBar>` today.
- `ScreenS5` (device binding) has no `<StepBar>` today — it's the step after `"confirm"`. Pass
  `currentStep="confirm"` with an additional `allDone` flag so `WizardShell` renders all 5
  checklist items as done (✓) rather than highlighting one.
- `Login` has no step at all (pre-onboarding). `WizardShell` renders with no `currentStep` prop:
  left panel shows branding/tagline only, no checklist.

## `ScreenS6` (dashboard) content reflow

Independent of the shell work above — this changes what's *inside* the content area on desktop,
not the navigation around it.

`md:` and up:
- Row 1: `CreditCard`, `AwdCard`, `AdvisoryCard` side by side (`md:grid md:grid-cols-3 md:gap-3`
  instead of the current vertical stack).
- Row 2, two columns: left = plot-location map + the collapsible "เซนเซอร์เสริม" section; right =
  the 7-day chart tabs + `AwdCycleHistory` + `AlertsList`.

**Implementation note carried into the plan:** `CreditCard`'s credit number is `text-5xl`,
`AwdCard`'s water-level number is `text-4xl` — both were sized for full mobile width. At 1/3 grid
width these need a smaller desktop size (e.g. `md:text-3xl`) or they'll wrap/overflow. This is a
CSS-only adjustment (Tailwind responsive variants on the existing elements), not a component
rewrite — flag it as an explicit step in the implementation plan so it isn't missed.

## Routing (`App.jsx`)

`AppInner`'s existing `isAdmin` branch (added in the earlier admin-desktop-layout round) is
generalized from a boolean to a route-group lookup:

```
admin routes      → AppShell wrapper (unchanged — already implemented)
Group B routes     → AppShell wrapper (new)
Group A routes      → WizardShell wrapper (new)
```

Below 481px, all three groups fall back to the current phone-shell wrapper exactly as today —
this fallback is unconditional on route group, so mobile behavior is provably unchanged.

## Non-goals

- No visual redesign of individual cards/components beyond the sizing note above — this is a
  layout/shell change, not a restyle.
- No change to any data-fetching, API calls, or business logic in any Group A/B screen.
- No change to `AdminDashboard`'s behavior or appearance (the `AppShell` extraction must be
  behavior-preserving for admin).

## Rollout order

Two phases, sequenced by value/risk as agreed:

1. **Phase 1 — `AppShell` + Group B.** Extract `AppShell` from `AdminDashboard.jsx` (verify admin
   still renders identically), then wire up `SelectPlot`/`ScreenS6`/`ScreenS7`/`ScreenS8`, then the
   `ScreenS6` content reflow. Highest value (daily-use screens), lower risk (mostly wrapper-level
   changes plus one content reflow).
2. **Phase 2 — `WizardShell` + Group A.** Build `WizardShell`, wire up all 7 onboarding screens.
   Lower risk individually (each screen's change is "wrap existing content"), but more files
   touched.

## Testing

Manual browser verification at both a real mobile width (e.g. 375px) and a desktop width (e.g.
1280px) for every screen touched, same process used for the admin desktop layout and the
`DeviceMap`/advisory work earlier — confirm mobile rendering is pixel-identical to before, and
desktop rendering matches this spec. No new automated tests needed (this is layout/CSS, not
business logic); the existing `test/mock-server` test suite is unaffected since nothing here
touches the backend.
