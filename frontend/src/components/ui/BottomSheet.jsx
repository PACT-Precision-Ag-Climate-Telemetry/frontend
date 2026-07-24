import { useEffect } from 'react'

export default function BottomSheet({ open, title, items, selectedValue, onSelect, onClose }) {
  useEffect(() => {
    if (!open) return
    const handler = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="overlay open" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-title">{title}</div>
        <div className="sheet-list">
          {items.map((item, i) => {
            const label = typeof item === 'string' ? item : item.l
            const isSelected = selectedValue === label
            return (
              <div
                key={i}
                className={`sheet-item ${isSelected ? 'sel' : ''}`}
                onClick={() => onSelect(label)}
              >
                <span>{label}</span>
                {isSelected && <span className="check">✓</span>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}