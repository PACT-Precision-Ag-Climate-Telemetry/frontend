export default function TopBar({ onBack, title = 'AgriCarbon', right }) {
  return (
    <div className="top-bar">
      {onBack ? (
        <button className="w-10 h-10 rounded-full border-none bg-transparent cursor-pointer text-[22px] text-primary flex items-center justify-center transition-colors hover:bg-primary-light" onClick={onBack}>
          ←
        </button>
      ) : (
        <div className="w-10" />
      )}
      <span className="text-[19px] font-extrabold text-primary tracking-[-0.3px]">{title}</span>
      <div className="w-10">{right}</div>
    </div>
  )
}