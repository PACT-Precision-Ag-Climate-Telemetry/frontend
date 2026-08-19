// frontend/src/components/layout/AppShell.jsx
import { BRAND_NAME } from '../../brand.js'
import BrandMark from '../BrandMark.jsx'
import PartnerLogos from '../PartnerLogos.jsx'

// brandTitle defaults rather than being passed: every call site supplied the same string, which
// is how one rename turned into twelve edits.
export default function AppShell({ navItems, activeKey, brandTitle = BRAND_NAME, footer, showMobileNav = true, children }) {
  return (
    <div className="md:min-h-screen flex flex-col">
      {/* A white strip across the top whose only job is to carry the logo. Desktop only: the
          farmer screens already render their own white header on mobile, and a second bar above it
          would be two pieces of chrome doing one piece of work.
          The bar's height comes back off the two columns below via calc(), so a short page does
          not gain a strip's worth of dead scroll. That 64 is spelled out rather than interpolated
          — Tailwind reads class names as text at build time, and a template literal produces no
          class at all, silently. */}
      <div className="hidden md:flex items-center justify-between gap-4 shrink-0 h-16 px-5 bg-white border-b-[1.5px] border-surf-var">
        <BrandMark size={40} showName={false} />
        <PartnerLogos />
      </div>

      <div className="flex flex-col md:flex-row md:flex-1">
      <nav
        className={`order-2 md:order-1 shrink-0 bg-white border-b-[1.5px] md:border-b-0 md:border-r-[1.5px] border-surf-var md:w-56 md:min-h-[calc(100dvh-64px)] md:flex md:flex-col ${showMobileNav ? '' : 'hidden md:flex'}`}
      >
        <div className="hidden md:block px-5 py-6">
          <div className="text-xl font-extrabold text-primary">{brandTitle}</div>
        </div>
        <div className="flex md:flex-col gap-2 p-3.5 md:px-3 md:pt-0 overflow-x-auto">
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

      {/* `relative` + explicit min-height gives this the containing block each screen's own
          `absolute inset-0` root div needs — without it, that positioning would resolve against
          this whole flex row (including the sidebar) instead of just this column. Every current
          `showMobileNav={false}` consumer (SelectPlot, ScreenS6/7/8) roots its children in
          `absolute inset-0` and needs that containing-block height at ALL widths, mobile
          included — dropping it at mobile collapses the containing block (and the absolutely
          positioned child) to 0 height. `showMobileNav={true}` consumers (AdminDashboard) render
          normal in-flow content instead, so forcing 100dvh there at mobile just adds dead scroll
          space below short content — for that case the height should only be forced at desktop. */}
      <div
        className={`order-1 md:order-2 relative w-full overflow-y-auto md:flex-1 md:min-w-0 md:min-h-[calc(100dvh-64px)] ${showMobileNav ? '' : 'min-h-[100dvh]'}`}
      >
        {children}
      </div>
      </div>
    </div>
  )
}
