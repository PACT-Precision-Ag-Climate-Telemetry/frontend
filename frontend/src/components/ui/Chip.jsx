export default function Chip({ label, sublabel, selected, bad, badge, badgeType, onClick, children }) {
  return (
    <div
      className={`chip ${selected ? 'selected' : ''} ${bad ? 'bad' : ''}`}
      onClick={onClick}
    >
      {children}
      <span className="chip-label">
        {label}
        {sublabel && (
          <span className="block text-[10px] font-medium text-outline">{sublabel}</span>
        )}
      </span>
      {badge && <span className={`badge badge-${badgeType || 'good'}`}>{badge}</span>}
    </div>
  )
}

export function ChipGrid({ cols = 2, children }) {
  const gridClass = cols === 3 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2.5'
  return <div className={gridClass}>{children}</div>
}