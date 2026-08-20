// frontend/src/components/layout/AppShell.jsx
import BrandMark from '../BrandMark.jsx'
import PartnerLogos from '../PartnerLogos.jsx'

export default function AppShell({ navItems, activeKey, footer, showMobileNav = true, children }) {
  return (
    // Desktop pins the shell to the viewport and hands the scrollbar to the content column alone,
    // so the logo strip and the sidebar stay put while a long dashboard scrolls under them. That
    // needs a definite height at every level between here and the column — `h-[100dvh]` here,
    // `min-h-0` on the row (a flex item's default `min-height:auto` refuses to shrink below its
    // content, which silently pushes the overflow back onto the document), and `h-full` on the
    // two columns.
    // Mobile is left exactly as it was: each screen roots itself in `absolute inset-0` and scrolls
    // inside its own `.scroll-area`, so there is nothing to pin.
    <div className="md:h-[100dvh] md:overflow-hidden flex flex-col">
      {/* A white strip across the top whose only job is to carry the logos. Shorter on a phone —
          48px against 64 — and the logos inside shrink with it, which is what lets six of them sit
          across a 360px screen without scrolling.
          At mobile the strip's height still comes back off the content column via calc(), so a
          short page does not gain a strip's worth of dead scroll. That number is spelled out
          rather than interpolated: Tailwind reads class names as text at build time, and a
          template literal produces no class at all, silently. Change the height and change its
          calc(). */}
      <div className="flex items-center justify-between gap-3 md:gap-4 shrink-0 h-12 md:h-16 px-4 md:px-5 bg-white border-b-[1.5px] border-surf-var">
        <BrandMark size={28} className="md:hidden" />
        <BrandMark size={40} className="hidden md:flex" />
        <PartnerLogos />
      </div>

      <div className="flex flex-col md:flex-row md:flex-1 md:min-h-0">
      <nav
        className={`order-2 md:order-1 shrink-0 bg-white border-b-[1.5px] md:border-b-0 md:border-r-[1.5px] border-surf-var md:w-56 md:h-full md:overflow-y-auto md:flex md:flex-col ${showMobileNav ? '' : 'hidden md:flex'}`}
      >
        {/* No wordmark here any more — it sits beside the logo in the strip above, and printing
            the name twice on one screen made the sidebar look like a second header. The buttons
            take back the top padding that block used to supply. */}
        <div className="flex md:flex-col gap-2 p-3.5 md:px-3 md:pt-5 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={item.onClick}
              className="shrink-0 md:w-full min-h-[44px] text-left px-4 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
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

      {/* The only thing on a desktop page that scrolls: `h-full` fixes it to the row, and
          `overflow-y-auto` keeps the overflow here instead of on the document, which is what
          leaves the strip and the sidebar unmoved.
          `relative` + a height gives this the containing block each screen's own `absolute
          inset-0` root div needs — without it, that positioning would resolve against this whole
          flex row (including the sidebar) instead of just this column. Every current
          `showMobileNav={false}` consumer (SelectPlot, ScreenS6/7/8) roots its children in
          `absolute inset-0` and needs that containing-block height at ALL widths, so at mobile
          the min-height supplies it — dropping it there collapses the containing block (and the
          absolutely positioned child) to 0 height. `showMobileNav={true}` consumers
          (AdminDashboard) render normal in-flow content instead, so forcing 100dvh there at
          mobile just adds dead scroll space below short content.
          `md:min-h-0` cancels that mobile min-height at desktop: calc(100dvh-48px) is 16px
          taller than the row this column now has to fit inside, and it would win over `h-full`
          and push its own last 16px under the clip. */}
      <div
        className={`order-1 md:order-2 relative w-full overflow-y-auto md:flex-1 md:min-w-0 md:h-full md:min-h-0 ${showMobileNav ? '' : 'min-h-[calc(100dvh-48px)]'}`}
      >
        {children}
      </div>
      </div>
    </div>
  )
}
