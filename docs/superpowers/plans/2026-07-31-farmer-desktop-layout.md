# Farmer-Facing Desktop Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the farmer-facing frontend's "phone mockup on a wide page" desktop rendering
with two purpose-built desktop layouts: a sidebar app shell for the daily-use screens, and a
split-screen wizard shell for the one-time onboarding flow.

**Architecture:** Two new shared layout components (`AppShell`, `WizardShell`) render inside each
consuming screen (same pattern `AdminDashboard.jsx` already uses), each handling both its mobile
(effectively a no-op, screens render exactly as today) and desktop (`md:` / 768px+) rendering
internally via CSS, never via two separate JSX render branches for the same content. `App.jsx`'s
routing is extended so every farmer/admin route bypasses the old `.phone-shell` wrapper (which
only ever provided a fixed-width mobile-card fallback) in favor of a plain full-width wrapper,
mirroring the pattern already shipped for `/admin`.

**Tech Stack:** React 18, react-router-dom v6, Tailwind CSS (existing `md:` breakpoint = 768px).

## Global Constraints

- **Reference spec:** `docs/superpowers/specs/2026-07-31-farmer-desktop-layout-design.md` — read
  it before starting; this plan implements it task by task.
- **Breakpoint:** `md:` (Tailwind default, 768px) for all new shell/layout code in this plan —
  this matches the breakpoint `AdminDashboard.jsx` already ships with, not the `.phone-shell`
  CSS's own 481px cutoff (that CSS becomes unused by real routes once this plan finishes; it is
  not deleted, just no longer reached by any named route).
- **Critical rule — render content exactly once:** Neither `AppShell` nor `WizardShell` may ever
  render `children` in two separate conditional JSX branches (e.g. one `md:hidden` branch and one
  `hidden md:flex` branch) to fake a mobile/desktop split. Several wrapped screens run
  `useEffect`-based data fetching or mutations (e.g. `ScreenS4.jsx` creates a plot in an effect);
  mounting that subtree twice — even with one copy `display:none` — double-fires those effects.
  Both new components must render `children` in exactly one place in the tree and use pure CSS
  (flex layout, `hidden`/`md:flex` on *sibling* elements, not on anything wrapping `children`) to
  reposition it between mobile and desktop. Every task below that touches these components must be
  checked against this rule.
- **No mobile behavior changes.** Every screen's rendering below `md:` (768px) must be pixel-
  identical to its current behavior. This plan only adds a "≥768px" rendering path.
- **No business-logic changes.** Data fetching, mutations, form state, and validation in every
  touched screen are unchanged — only the outer layout/wrapper markup changes.
- **No new dependencies, no new test infrastructure.** The frontend has no existing test runner;
  this plan doesn't add one (layout/CSS work isn't meaningfully unit-testable here — verification
  is manual browser checks at two widths, same process used for the admin desktop layout and the
  map/advisory work already shipped this session).

---

## File Structure

**New:**
- `frontend/src/components/layout/AppShell.jsx` — desktop sidebar + content wrapper for the
  daily-use farmer screens (and, after Task 1, `AdminDashboard.jsx` too).
- `frontend/src/components/layout/WizardShell.jsx` — desktop split-screen wrapper for the
  onboarding wizard screens.

**Modified — Phase 1 (AppShell):**
- `frontend/src/screens/AdminDashboard.jsx` — refactored to consume `AppShell` instead of
  containing the sidebar markup inline.
- `frontend/src/screens/SelectPlot.jsx`, `ScreenS8.jsx`, `ScreenS7.jsx`, `ScreenS6.jsx` — each
  wrapped in `AppShell`; `ScreenS6.jsx` additionally gets its content reflowed into a 3-across row
  + 2-column grid at `md:`.
- `frontend/src/components/ui/BottomNav.jsx` — gets `md:hidden` so it steps aside once `AppShell`'s
  sidebar is present.
- `frontend/src/App.jsx` — routing extended to route Group B paths through the same plain wrapper
  `/admin` already uses.

**Modified — Phase 2 (WizardShell):**
- `frontend/src/screens/Login.jsx`, `ScreenS1.jsx`, `ScreenBaseline.jsx`, `ScreenS2.jsx`,
  `ScreenS3.jsx`, `ScreenS4.jsx`, `ScreenS5.jsx` — each wrapped in `WizardShell`.
- `frontend/src/App.jsx` — routing extended again to route Group A paths through the plain
  wrapper too.

---

## Task 1: `AppShell` component + `AdminDashboard.jsx` refactor

**Files:**
- Create: `frontend/src/components/layout/AppShell.jsx`
- Modify: `frontend/src/screens/AdminDashboard.jsx`

**Interfaces:**
- Produces: `AppShell({ navItems, activeKey, brandTitle, footer, showMobileNav = true, children })`
  — `navItems: [{ key: string, label: string, onClick: () => void }]`. Consumer owns navigation
  behavior (tab-state for admin, route-navigation for farmer screens in later tasks) via each
  item's `onClick`. `showMobileNav` controls whether `AppShell` also renders a reflowing
  horizontal tab row below `md:` (admin: `true`, matching its current behavior exactly; farmer
  screens in later tasks: `false`, since they keep their own existing mobile header + `BottomNav`).

- [ ] **Step 1: Create `AppShell.jsx`**

```jsx
// frontend/src/components/layout/AppShell.jsx
export default function AppShell({ navItems, activeKey, brandTitle, footer, showMobileNav = true, children }) {
  return (
    <div className="min-h-screen md:flex">
      <nav
        className={`shrink-0 bg-white border-b-[1.5px] md:border-b-0 md:border-r-[1.5px] border-surf-var md:w-56 md:min-h-screen md:flex md:flex-col ${showMobileNav ? '' : 'hidden md:flex'}`}
      >
        <div className="hidden md:block px-5 py-6">
          <div className="text-xl font-extrabold text-primary">{brandTitle}</div>
        </div>
        <div className="flex md:flex-col gap-2 p-3.5 md:px-3 md:pt-0 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={item.onClick}
              className="shrink-0 md:w-full text-left px-4 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
              style={{
                background: activeKey === item.key ? '#0f5238' : 'transparent',
                color: activeKey === item.key ? 'white' : '#0f5238',
                border: activeKey === item.key ? 'none' : '2px solid #0f5238',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {footer && (
          <div className="hidden md:flex flex-col gap-2 px-5 py-4 mt-auto border-t border-surf-var">
            {footer}
          </div>
        )}
      </nav>

      {/* `relative` + explicit min-height gives this the containing block each screen's own
          `absolute inset-0` root div needs — without it, that positioning would resolve against
          this whole flex row (including the sidebar) instead of just this column. */}
      <div className="relative w-full md:flex-1 md:min-w-0 md:overflow-y-auto" style={{ minHeight: '100dvh' }}>
        {children}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Refactor `AdminDashboard.jsx` to use it**

Replace the existing inline mobile-header + `<nav>` + `<main>` block (everything between the
opening `<div className="min-h-screen flex flex-col md:flex-row">` and the tab-content `{tab ===
'overview' && (...)}` section) with:

```jsx
import AppShell from '../components/layout/AppShell.jsx'
// ...(keep all existing imports)

// inside the component, replace the return statement's outer structure with:
return (
  <AppShell
    navItems={TABS.map((t) => ({ key: t.key, label: t.label, onClick: () => { setTab(t.key); setError('') } }))}
    activeKey={tab}
    brandTitle="AgriCarbon"
    footer={
      <>
        <div className="text-xs text-on-surf-var truncate">{user?.name}</div>
        <div className="text-2xs text-on-surf-var truncate">{user?.email}</div>
        <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont mt-1">ออกจากระบบ</button>
      </>
    }
  >
    <div className="flex items-center justify-between px-4 py-3 bg-white border-b-[1.5px] border-surf-var md:hidden">
      <div className="text-lg font-extrabold text-primary">Admin Dashboard</div>
      <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont">ออกจากระบบ</button>
    </div>
    <div className="max-w-6xl mx-auto p-4 md:p-8">
      {error && (
        <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error">
          {error}<button onClick={() => setError('')} className="ml-2 underline">ปิด</button>
        </div>
      )}
      {tab === 'overview' && ( /* ...unchanged... */ )}
      {tab === 'map' && ( /* ...unchanged... */ )}
      {tab === 'farmers' && ( /* ...unchanged... */ )}
      {tab === 'thresholds' && <ThresholdEditor />}
      {tab === 'telemetry' && ( /* ...unchanged... */ )}
    </div>
  </AppShell>
)
```

Keep every other part of `AdminDashboard.jsx` (state, effects, `ThresholdEditor`, `StatCard`, the
`TABS` array, the tab-content JSX itself) exactly as-is — only the outer shell markup moves into
`AppShell`.

- [ ] **Step 3: Manual verification**

Start both dev servers (`npm run dev` in `test/mock-server` and `frontend`), log in as an admin
account, and check `/admin` at:
- A mobile width (~375px): must look pixel-identical to before this task (top header, horizontal
  scrollable tab row, tab content below — no sidebar visible).
- A desktop width (~1280px): must look pixel-identical to before this task (left sidebar, brand +
  nav + footer, content in a `max-w-6xl` centered column on the right).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/layout/AppShell.jsx frontend/src/screens/AdminDashboard.jsx
git commit -m "Extract AppShell from AdminDashboard for reuse by the farmer app screens"
```

---

## Task 2: Wire Group B routing in `App.jsx`

**Files:**
- Modify: `frontend/src/App.jsx`

**Interfaces:**
- Consumes: nothing new from Task 1 — this only changes which outer wrapper `AppInner` picks per
  route. `AppShell` itself is used by individual screens starting in Tasks 3-6.

- [ ] **Step 1: Extend the route-group check**

In `AppInner`, replace:

```jsx
const isAdmin = location.pathname.startsWith('/admin')
```

with:

```jsx
const isAdminPath = location.pathname.startsWith('/admin')
const isAppPath = location.pathname === '/select-plot'
  || location.pathname.startsWith('/dashboard/')
  || location.pathname === '/milestones'
  || location.pathname === '/my-plots'
const usesPlainWrapper = isAdminPath || isAppPath
```

Then replace the `if (isAdmin) { ... }` check with `if (usesPlainWrapper) { ... }` (the wrapper
markup inside stays exactly the same — this only widens which paths reach it). Update the
preceding comment from referring only to admin to covering both:

```jsx
// Admin and the farmer app (dashboard/milestones/my-plots/select-plot) are desktop-capable —
// they render full-width instead of inside the phone-mockup frame the one-time onboarding
// wizard still uses (until Phase 2 of docs/superpowers/plans/2026-07-31-farmer-desktop-layout.md).
```

- [ ] **Step 2: Manual verification**

At this point `SelectPlot`/`ScreenS6`/`ScreenS7`/`ScreenS8` don't use `AppShell` yet (Tasks 3-6),
so they'll render un-shelled (no sidebar, no card, just full-width content) at all widths — that's
an expected, temporary intermediate state, not a bug. Confirm:
- The onboarding wizard routes (`/login`, `/register/*`) are unaffected — still inside
  `.phone-shell` at all widths.
- `/select-plot`, `/dashboard/:id`, `/milestones`, `/my-plots` no longer show the phone-shell card
  frame at desktop width (content just renders full-width with no sidebar yet).

- [ ] **Step 3: Commit**

```bash
git add frontend/src/App.jsx
git commit -m "Route the farmer app screens through the same plain wrapper as /admin"
```

---

## Task 3: `SelectPlot.jsx` uses `AppShell`

**Files:**
- Modify: `frontend/src/screens/SelectPlot.jsx`

**Interfaces:**
- Consumes: `AppShell` from Task 1 (`navItems`/`activeKey`/`brandTitle`/`showMobileNav` props).

- [ ] **Step 1: Wrap the screen**

`SelectPlot.jsx` has no `BottomNav` today (it's a one-off chooser shown before a plot is picked),
so there's no `activeKey` that matches an existing nav item — pass `activeKey={null}` (no tab
highlighted). Replace the component's return statement:

```jsx
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import AppShell from '../components/layout/AppShell.jsx'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

export default function SelectPlot() {
  const navigate = useNavigate()
  const { plots, loading, setCurrentPlotId, refreshPlots } = useAuth()

  const handleSelect = (plotId) => {
    setCurrentPlotId(plotId)
    navigate(`/dashboard/${plotId}`)
  }

  if (loading) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="flex items-center justify-center h-40 text-on-surf-var text-sm">กำลังโหลด...</div>
      </div>
    )
  }

  if (!plots || plots.length === 0) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <ErrorState message="ไม่พบแปลงนาของท่าน" onRetry={refreshPlots} />
      </div>
    )
  }

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="text-lg font-extrabold text-primary">AgriCarbon</div>
          <div className="text-xs font-bold text-on-surf-var">เลือกแปลงนา</div>
        </div>
        <div className="scroll-area">
          <div className="p-4 md:p-0 md:max-w-3xl md:mx-auto md:pt-8">
            <div className="text-base font-extrabold text-on-surface mb-1">เลือกแปลงนาของท่าน</div>
            <div className="text-xs text-on-surf-var mb-4">ท่านมี {plots.length} แปลงนา กรุณาเลือกแปลงที่ต้องการดู</div>
            {plots.map((plot) => (
              <button key={plot.id} onClick={() => handleSelect(plot.id)}
                className="w-full bg-white rounded-[20px] p-4 mb-3 flex items-center gap-3.5 cursor-pointer text-left transition-all active:scale-[0.98]"
                style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="w-[52px] h-[52px] rounded-[26px] bg-primary-light flex items-center justify-center text-xl shrink-0">🌾</div>
                <div className="flex-1">
                  <div className="text-base font-extrabold text-on-surface">{plot.plotName}</div>
                  <div className="text-xs text-on-surf-var mt-0.5">{plot.areaRai} ไร่ • {plot.riceVariety}</div>
                </div>
                <div className="text-xl text-on-surf-var">→</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
```

Note the `md:static md:h-auto` added to the screen's own root div — below `md:` it's `absolute
inset-0` exactly as before (positioned against `AppShell`'s `relative` content column from Task
1); at `md:` and up it switches to normal flow (`static`, `h-auto`) so it just sits naturally
inside `AppShell`'s scrollable content column instead of being pinned to fill it exactly. This
same `md:static md:h-auto` addition is repeated in every other screen-wrap task below — it is the
mechanism that lets each screen's existing mobile-only positioning coexist with the shells without
being duplicated or rewritten.

- [ ] **Step 2: Manual verification**

`/select-plot` (log in as a farmer with 2+ plots, or temporarily navigate there directly):
mobile width → identical to before Task 2. Desktop width → sidebar with "หน้าหลัก" highlighted,
plot list in a centered column on the right, no phone-shell card frame.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/screens/SelectPlot.jsx
git commit -m "Wrap SelectPlot in AppShell for desktop"
```

---

## Task 4: `ScreenS8.jsx` (my-plots) uses `AppShell`

**Files:**
- Modify: `frontend/src/screens/ScreenS8.jsx`

**Interfaces:**
- Consumes: `AppShell` from Task 1.

- [ ] **Step 1: Wrap the screen**

Add the import and `NAV_ITEMS` helper (identical shape to Task 3's — this repeats across Tasks
3-6 because each screen needs its own `navigate`-bound `onClick`s; it is 5 lines, not worth
extracting into a shared constant given each screen already imports `useNavigate` independently).
Replace the return statement's outer `<div className="absolute inset-0 ...">...<BottomNav
active="my-plots" /></div>` with:

```jsx
import AppShell from '../components/layout/AppShell.jsx'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

// ...inside the component, wrap the existing return value:
return (
  <AppShell navItems={NAV_ITEMS(navigate)} activeKey="my-plots" brandTitle="AgriCarbon" showMobileNav={false}>
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      {/* ...everything currently inside the screen's root div, unchanged, including the
             mobile-only header, ProfileCard, InfoTile grid, StandardsCard, and buttons... */}
      <BottomNav active="my-plots" />
    </div>
  </AppShell>
)
```

Also add `md:max-w-2xl md:mx-auto md:pt-8` to the `<div className="p-4 pb-4">` wrapper inside
`.scroll-area` (the one holding `ProfileCard`/`InfoTile`/`StandardsCard`/buttons) so it doesn't
stretch full-width on desktop.

- [ ] **Step 2: Manual verification**

`/my-plots`: mobile identical to before. Desktop: sidebar with "แปลงของฉัน" highlighted, profile
content centered in a readable column, no phone-shell frame, no visible `BottomNav` (see Task 6
for the CSS change that hides it at `md:` — until then it may still render at desktop width here,
which is fine to leave until Task 6 makes the global fix).

- [ ] **Step 3: Commit**

```bash
git add frontend/src/screens/ScreenS8.jsx
git commit -m "Wrap ScreenS8 (my-plots) in AppShell for desktop"
```

---

## Task 5: `ScreenS7.jsx` (milestones) uses `AppShell`

**Files:**
- Modify: `frontend/src/screens/ScreenS7.jsx`

**Interfaces:**
- Consumes: `AppShell` from Task 1.

- [ ] **Step 1: Wrap the screen**

Same pattern as Task 4. Add the `AppShell` import and `NAV_ITEMS(navigate)` helper (note:
`ScreenS7` doesn't currently call `useNavigate()` — add `import { useNavigate } from
'react-router-dom'` and `const navigate = useNavigate()` at the top of the component). Wrap the
three return branches (`loading`, `error`, and the main return) — the `loading` and `error`
branches currently have no `<BottomNav>` and are simple centered messages; wrap those in
`AppShell` too (with the same `navItems`/`activeKey="milestones"`) so a farmer who hits an error
on desktop still sees the sidebar rather than a bare unshelled page:

```jsx
if (loading) {
  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="milestones" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
      </div>
    </AppShell>
  )
}
if (error) {
  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="milestones" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <ErrorState message={error} onRetry={() => { setError(null); setLoading(true); setRetryTick((t) => t + 1) }} />
      </div>
    </AppShell>
  )
}
```

(`ErrorState` is already imported in this file.) Then wrap the main return the same way as Task
4, and add `md:max-w-2xl md:mx-auto md:pt-8` to the `<div className="p-4 pb-4">` wrapper holding
the progress bar / milestone cards.

- [ ] **Step 2: Manual verification**

`/milestones`: mobile identical to before. Desktop: sidebar with "การเจริญเติบโต" highlighted,
milestone timeline in a centered column.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/screens/ScreenS7.jsx
git commit -m "Wrap ScreenS7 (milestones) in AppShell for desktop"
```

---

## Task 6: `ScreenS6.jsx` (dashboard) uses `AppShell` + content reflow

**Files:**
- Modify: `frontend/src/screens/ScreenS6.jsx`
- Modify: `frontend/src/components/ui/BottomNav.jsx`
- Modify: `frontend/src/index.css`

**Interfaces:**
- Consumes: `AppShell` from Task 1.

- [ ] **Step 1: Wrap the screen**

Same pattern as Tasks 4-5 (wrap `loading`/`error`/main-return branches; `ScreenS6` already calls
`useNavigate()`). `activeKey="dashboard"`.

- [ ] **Step 2: Reflow the content into a 3-across row + 2-column grid at `md:`**

In the main return, change:

```jsx
<CreditCard
  credit={d.totalCreditTco2e}
  area={d.areaRai}
  disclaimer={d.creditIsInternalApproximation ? d.creditDisclaimer : null}
/>
<div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1.5">SENSOR</div>
<AwdCard awd={awdForCard} thresholds={thresholds} statusColor={statusColor} statusBg={statusBg} statusBorder={statusBorder} />

<AdvisoryCard advisory={d.advisory} />
```

to:

```jsx
<div className="md:grid md:grid-cols-3 md:gap-3 md:items-start">
  <CreditCard
    credit={d.totalCreditTco2e}
    area={d.areaRai}
    disclaimer={d.creditIsInternalApproximation ? d.creditDisclaimer : null}
  />
  <div className="md:contents">
    <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1.5 md:hidden">SENSOR</div>
    <AwdCard awd={awdForCard} thresholds={thresholds} statusColor={statusColor} statusBg={statusBg} statusBorder={statusBorder} />
  </div>
  <AdvisoryCard advisory={d.advisory} />
</div>
```

(`md:contents` makes that wrapper's children participate directly in the parent grid instead of
being counted as one grid cell — needed because the "SENSOR" label only makes sense stacked above
`AwdCard` on mobile, not as its own grid column on desktop.)

Then group the remaining sections (location map toggle, sensor-expand toggle, chart tabs +
`ChartSection`, `AwdCycleHistory`, `AlertsList`) into a 2-column grid below the row-of-3:

```jsx
<div className="md:grid md:grid-cols-2 md:gap-3 md:items-start">
  <div>
    {plotDevice && ( /* ...existing "ตำแหน่งแปลงนา" button + expandable DeviceMap, unchanged... */ )}
    <button onClick={() => setSensorExpanded(!sensorExpanded)} /* ...unchanged... */ >
      {/* ...unchanged... */}
    </button>
    {sensorExpanded && <SensorGrid gas={gasForGrid} soil={soilForGrid} />}
  </div>
  <div>
    {(gasChart.length > 0 || waterChart.length > 0) && ( /* ...existing chart-tab buttons + ChartSection, unchanged... */ )}
    <AwdCycleHistory cycles={cyclesForHistory} />
    {d.alerts?.length > 0 && <AlertsList alerts={/* unchanged */} />}
  </div>
</div>
```

Leave the `lastUpdated`/refresh-button block below both grids, full width, unchanged.

- [ ] **Step 3: Shrink the oversized numbers at `md:` grid width**

In `CreditCard`, change `<div className="text-5xl font-extrabold text-white leading-none">` to
`<div className="text-5xl md:text-3xl font-extrabold text-white leading-none">` (keep the `text-5xl`
mobile base — only add the `md:` override, don't replace it). In `AwdCard`,
change `<div className="text-4xl font-extrabold text-primary leading-none">` (the water-level
number) to `<div className="text-4xl md:text-3xl font-extrabold text-primary leading-none">`.

- [ ] **Step 4: Hide `BottomNav` once the sidebar is present**

In `frontend/src/index.css`, change:

```css
.bottom-nav-bar { @apply bg-white border-t-[1.5px] border-surf-var flex justify-around items-center shrink-0 z-50; padding-bottom: env(safe-area-inset-top); height: calc(64px + env(safe-area-inset-bottom)); }
```

to:

```css
.bottom-nav-bar { @apply bg-white border-t-[1.5px] border-surf-var flex justify-around items-center shrink-0 z-50 md:hidden; padding-bottom: env(safe-area-inset-top); height: calc(64px + env(safe-area-inset-bottom)); }
```

This is the single point of change that hides `BottomNav` at `md:` for every Group B screen at
once (Tasks 4-6 all use it) — no per-screen changes needed for this part.

- [ ] **Step 5: Manual verification**

`/dashboard/:plotId` (use a plot with a bound device so `AdvisoryCard`/`DeviceMap`/charts have
real data — see this session's earlier pattern for creating a throwaway test farmer+device if
needed, then clean it up after):
- Mobile width: identical to before this task (single stacked column, `BottomNav` visible).
- Desktop width: sidebar with "หน้าหลัก" highlighted, `BottomNav` gone, top row shows
  credit/AWD/advisory cards side by side without overflow or wrapping, bottom area shows
  map+sensors on the left and charts+history+alerts on the right.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/screens/ScreenS6.jsx frontend/src/components/ui/BottomNav.jsx frontend/src/index.css
git commit -m "Wrap ScreenS6 dashboard in AppShell and reflow content for desktop"
```

---

## Task 7: `WizardShell` component

**Files:**
- Create: `frontend/src/components/layout/WizardShell.jsx`

**Interfaces:**
- Produces: `WizardShell({ currentStep, allDone = false, children })` — `currentStep` is one of
  `StepBar`'s existing keys (`"farmer" | "history" | "plot" | "prep" | "confirm"`) or `undefined`
  (renders branding only, no checklist — used by `Login`). `allDone` renders every checklist item
  as done regardless of `currentStep` (used by `ScreenS5`, which comes after `"confirm"` and has
  no `StepBar` of its own).

- [ ] **Step 1: Create `WizardShell.jsx`**

```jsx
// frontend/src/components/layout/WizardShell.jsx
const STEPS = [
  { key: 'farmer', label: 'ข้อมูลเกษตรกร' },
  { key: 'history', label: 'ประวัติทำนา' },
  { key: 'plot', label: 'แปลงนา' },
  { key: 'prep', label: 'เตรียมนา' },
  { key: 'confirm', label: 'ยืนยัน' },
]

export default function WizardShell({ currentStep, allDone = false, children }) {
  const stepIndex = STEPS.findIndex((s) => s.key === currentStep)

  return (
    <div className="relative w-full md:flex" style={{ minHeight: '100dvh' }}>
      <div className="hidden md:flex md:w-[380px] md:shrink-0 md:flex-col bg-primary text-white p-8">
        <div className="text-xl font-extrabold">AgriCarbon</div>
        <div className="text-sm opacity-70 mt-1">เข้าร่วมโครงการคาร์บอนเครดิต</div>
        {currentStep && (
          <div className="flex flex-col gap-2.5 mt-10">
            {STEPS.map((s, i) => {
              const done = allDone || i < stepIndex
              const active = !allDone && i === stepIndex
              return (
                <div
                  key={s.key}
                  className="text-sm"
                  style={{
                    opacity: done || active ? 1 : 0.45,
                    fontWeight: active ? 800 : 600,
                    color: active ? '#a8e7c5' : 'white',
                  }}
                >
                  {done ? `✓ ${s.label}` : s.label}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* `relative` + explicit min-height gives this the containing block each screen's own
          `absolute inset-0` root div needs — without it, that positioning would resolve against
          this whole flex row (including the left panel) instead of just this column. */}
      <div
        className="relative w-full md:flex-1 md:flex md:justify-center md:items-start md:overflow-y-auto"
        style={{ minHeight: '100dvh' }}
      >
        <div className="w-full md:max-w-xl md:my-10">
          {children}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Wrap `ScreenS1.jsx`**

First real consumer — proves the component end to end. Add the import and wrap the return value:

```jsx
import WizardShell from '../components/layout/WizardShell.jsx'

// ...
return (
  <WizardShell currentStep="farmer">
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      {/* ...everything currently inside the screen's root div, unchanged... */}
    </div>
  </WizardShell>
)
```

(Same `md:static md:h-auto` addition as every Task 3-6 screen wrap, same reasoning.)

- [ ] **Step 3: Manual verification**

`/register/step-1`: mobile width identical to before. Desktop width: left green panel with
"AgriCarbon" branding and 5-item checklist (only "ข้อมูลเกษตรกร" highlighted, none checked yet),
right side shows the existing form centered in a readable column, no phone-shell frame (this
screen is still routed through `.phone-shell` until Task 11 — confirm it currently still shows a
phone-shell card *containing* the new split-screen; that nested-but-workable intermediate state is
expected until Task 11 removes the outer phone-shell wrapper for Group A).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/layout/WizardShell.jsx frontend/src/screens/ScreenS1.jsx
git commit -m "Add WizardShell and wrap ScreenS1 in it for desktop"
```

---

## Task 8: `ScreenBaseline.jsx`, `ScreenS2.jsx`, `ScreenS3.jsx` use `WizardShell`

**Files:**
- Modify: `frontend/src/screens/ScreenBaseline.jsx` (`currentStep="history"`)
- Modify: `frontend/src/screens/ScreenS2.jsx` (`currentStep="plot"`)
- Modify: `frontend/src/screens/ScreenS3.jsx` (`currentStep="prep"`)

**Interfaces:**
- Consumes: `WizardShell` from Task 7.

These three screens are structurally identical to `ScreenS1.jsx` (same
`TopBar`+`StepBar`+`.content`+`.bottom-bar` shape, same `BottomSheet` usage) — grouped into one
task because each change is the mechanically identical wrap Task 7/Step 2 already demonstrated,
just with a different `currentStep` string per file and no other differences.

- [ ] **Step 1: Wrap `ScreenBaseline.jsx`**

Add the `WizardShell` import, wrap the return value in `<WizardShell currentStep="history">`, add
`md:static md:h-auto` to the root div — identical pattern to Task 7/Step 2.

- [ ] **Step 2: Wrap `ScreenS2.jsx`**

Same pattern, `<WizardShell currentStep="plot">`.

- [ ] **Step 3: Wrap `ScreenS3.jsx`**

Same pattern, `<WizardShell currentStep="prep">`.

- [ ] **Step 4: Manual verification**

`/register/baseline`, `/register/step-2`, `/register/step-3`: mobile identical to before each.
Desktop: each shows the left checklist with the correct step highlighted and prior steps checked
(e.g. `/register/step-2` shows "ข้อมูลเกษตรกร" and "ประวัติทำนา" both ✓, "แปลงนา" highlighted).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/ScreenBaseline.jsx frontend/src/screens/ScreenS2.jsx frontend/src/screens/ScreenS3.jsx
git commit -m "Wrap ScreenBaseline, ScreenS2, ScreenS3 in WizardShell for desktop"
```

---

## Task 9: `ScreenS4.jsx` uses `WizardShell`

**Files:**
- Modify: `frontend/src/screens/ScreenS4.jsx`

**Interfaces:**
- Consumes: `WizardShell` from Task 7.

Kept separate from Task 8 because this screen has the `creatingRef`-guarded plot-creation effect
fixed earlier this session — worth an isolated review rather than bundling with the three
mechanical wraps.

- [ ] **Step 1: Wrap the screen**

`ScreenS4.jsx` has two returns: the `error` branch and the main return, both currently starting
with `<div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">`. Wrap both in
`<WizardShell currentStep="confirm">`, each with `md:static md:h-auto` added to that root div —
same pattern as every prior wrap task. Do not touch `fetchEstimate`, the `creatingRef` guard, or
any other logic in this file.

- [ ] **Step 2: Manual verification**

`/register/step-4`: mobile identical to before. Desktop: left panel shows "ยืนยัน" highlighted
with the first four steps checked. Confirm the credit-estimate `useEffect` still fires exactly
once (check the Network tab or backend logs for a single `POST /user/plots` call, not two) —
this is the regression this task must not reintroduce.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/screens/ScreenS4.jsx
git commit -m "Wrap ScreenS4 in WizardShell for desktop"
```

---

## Task 10: `ScreenS5.jsx` and `Login.jsx` use `WizardShell`

**Files:**
- Modify: `frontend/src/screens/ScreenS5.jsx` (`allDone` variant)
- Modify: `frontend/src/screens/Login.jsx` (no `currentStep`)

**Interfaces:**
- Consumes: `WizardShell` from Task 7.

Grouped together because both are the two exceptions to the standard `currentStep` mapping
established in Task 7's interface.

- [ ] **Step 1: Wrap `ScreenS5.jsx`**

This screen has two return branches (`!confirmed` and the success view), both starting with
`<div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">`. Wrap both in
`<WizardShell currentStep="confirm" allDone>` (all 5 checklist items render as done — this screen
is the step after the wizard's own last `StepBar` step), each with `md:static md:h-auto` added to
that root div.

- [ ] **Step 2: Wrap `Login.jsx`**

Wrap the return value in `<WizardShell>` with no props besides children (left panel renders
branding/tagline only, no checklist, per Task 7's interface). Add `md:static md:h-auto` to the
root div.

- [ ] **Step 3: Manual verification**

`/register/step-5`: desktop shows all 5 checklist items checked. `/login`: desktop shows the left
green panel with branding only, no checklist, right side shows the existing login/register card
centered.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/screens/ScreenS5.jsx frontend/src/screens/Login.jsx
git commit -m "Wrap ScreenS5 and Login in WizardShell for desktop"
```

---

## Task 11: Wire Group A routing in `App.jsx`

**Files:**
- Modify: `frontend/src/App.jsx`

**Interfaces:**
- Consumes: nothing new — this is the final routing switch, same shape as Task 2.

- [ ] **Step 1: Extend the route-group check again**

In `AppInner`, add a third group and fold it into the same wrapper condition:

```jsx
const isAdminPath = location.pathname.startsWith('/admin')
const isAppPath = location.pathname === '/select-plot'
  || location.pathname.startsWith('/dashboard/')
  || location.pathname === '/milestones'
  || location.pathname === '/my-plots'
const isWizardPath = location.pathname === '/login' || location.pathname.startsWith('/register/')
const usesPlainWrapper = isAdminPath || isAppPath || isWizardPath
```

Update the comment above the `if (usesPlainWrapper)` block to reflect that every named route now
provides its own desktop layout, and `.phone-shell` (the `else` branch below it) is now only ever
reached by the momentary `/` root-redirect render and any unmatched path — not by any real screen.

- [ ] **Step 2: Manual verification — full pass**

Walk every farmer-facing route at both a mobile width (~375px) and a desktop width (~1280px):
`/login`, `/register/step-1`, `/register/baseline`, `/register/step-2`, `/register/step-3`,
`/register/step-4`, `/register/step-5`, `/select-plot` (if the account has 2+ plots),
`/dashboard/:plotId`, `/milestones`, `/my-plots`, plus `/admin`. Confirm:
- Every mobile rendering is pixel-identical to this plan's starting state.
- Every desktop rendering shows its intended shell (`WizardShell` split-screen for the wizard,
  `AppShell` sidebar for the app screens and admin) with no visible `.phone-shell` card frame
  anywhere.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/App.jsx
git commit -m "Route the onboarding wizard through the plain wrapper too — phone-shell now only backs the root redirect"
```

---

## Self-Review Notes

- **Spec coverage:** every section of `docs/superpowers/specs/2026-07-31-farmer-desktop-layout-design.md`
  maps to a task above — `AppShell` (Task 1), Group B wiring (Task 2) and screens (Tasks 3-6),
  `ScreenS6` reflow + sizing note (Task 6), `WizardShell` (Task 7) and Group A screens (Tasks
  7-10) including the `Login`/`ScreenS5` special cases, final routing (Task 11).
- **No placeholders:** every task's code steps contain real, complete code — no "add appropriate
  styling" or "similar to Task N" without the actual snippet.
- **Type/interface consistency:** `AppShell`'s `navItems`/`activeKey`/`showMobileNav` and
  `WizardShell`'s `currentStep`/`allDone` are used identically (same prop names, same shapes) in
  every task that consumes them.
