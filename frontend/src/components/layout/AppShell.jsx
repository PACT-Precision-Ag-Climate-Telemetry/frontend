// frontend/src/components/layout/AppShell.jsx
export default function AppShell({ navItems, activeKey, brandTitle, footer, showMobileNav = true, children }) {
  return (
    <div className="min-h-screen flex flex-col md:flex-row">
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
      <div className="relative w-full overflow-y-auto md:flex-1 md:min-w-0" style={{ minHeight: '100dvh' }}>
        {children}
      </div>
    </div>
  )
}
