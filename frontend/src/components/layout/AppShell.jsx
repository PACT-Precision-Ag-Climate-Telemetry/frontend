// frontend/src/components/layout/AppShell.jsx
import BrandMark from '../BrandMark.jsx'

// The chrome is a top navbar carrying the logo, not the left sidebar this used to be. The screens
// underneath already cap their own width (ScreenS6 at max-w-6xl, ScreenS8 at max-w-2xl), so
// handing the content the full viewport widens the gutters rather than the cards.
//
// Mobile is deliberately untouched: the farmer screens pass showMobileNav={false} and keep their
// own compact header plus BottomNav, which is the right pattern on a phone and the one they were
// laid out and checked against. This bar is desktop chrome, and AdminDashboard's mobile bar.
//
// The height lives here for the inline style AND spelled out literally in the content column's
// calc() below, because Tailwind reads class names as text at build time — a template literal
// produces no class at all, silently. Change one and change the other.
const NAV_H = 64

export default function AppShell({ navItems, activeKey, footer, showMobileNav = true, children }) {
  return (
    <div className="md:min-h-screen flex flex-col">
      <nav
        className={`sticky top-0 z-40 shrink-0 bg-white border-b-[1.5px] border-surf-var ${showMobileNav ? '' : 'hidden md:block'}`}
        style={{ height: NAV_H }}
      >
        <div className="h-full px-4 md:px-6 flex items-center gap-4 md:gap-6">
          <BrandMark size={38} />

          <div className="flex items-center gap-2 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.key}
                onClick={item.onClick}
                className="shrink-0 min-h-[44px] px-4 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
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

          {footer && <div className="ml-auto hidden md:flex items-center gap-2">{footer}</div>}
        </div>
      </nav>

      {/* `relative` plus a definite height gives this the containing block each screen's own
          `absolute inset-0` root div needs — without it that positioning would resolve against the
          page and the absolutely positioned child would collapse to 0 height.
          Every `showMobileNav={false}` consumer (SelectPlot, ScreenS6/7/8) roots its children that
          way and needs the height at ALL widths, so mobile keeps a full 100dvh — the navbar is
          hidden there. At desktop the bar takes NAV_H off the top, so the column asks for the
          remainder rather than a full viewport it would overflow by exactly the bar's height.
          `showMobileNav={true}` consumers (AdminDashboard) render normal in-flow content, so
          forcing a height at mobile would only add dead scroll space under short content. */}
      <div
        className={`relative w-full md:flex-1 md:min-w-0 md:min-h-[calc(100dvh-64px)] ${showMobileNav ? '' : 'min-h-[100dvh]'}`}
      >
        {children}
      </div>
    </div>
  )
}
