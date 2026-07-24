export default function DropdownTrigger({ value, placeholder, onClick }) {
  const hasValue = value && value.length > 0
  return (
    <button
      className={`dd-trigger ${hasValue ? 'has-value' : ''}`}
      onClick={onClick}
      type="button"
    >
      <span>{hasValue ? value : placeholder}</span>
      <span className="dd-arrow">▾</span>
    </button>
  )
}