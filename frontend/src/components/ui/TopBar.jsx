import { BRAND_NAME } from '../../brand.js'

export default function TopBar({ onBack, title = BRAND_NAME, right }) {
  return (
    <div className="top-bar md:hidden">
      {onBack ? (
        <button className="w-10 h-10 rounded-full border-none bg-transparent cursor-pointer text-xl text-primary flex items-center justify-center transition-colors hover:bg-primary-light" onClick={onBack}>
          ←
        </button>
      ) : (
        <div className="w-10" />
      )}
      <span className="text-lg font-extrabold text-primary tracking-[-0.3px]">{title}</span>
      <div className="w-10">{right}</div>
    </div>
  )
}