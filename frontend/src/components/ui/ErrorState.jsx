export default function ErrorState({ message, onRetry, retryLabel = 'ลองใหม่' }) {
  return (
    <div className="flex flex-col items-center justify-center px-7 py-10 text-center flex-1">
      <div className="text-5xl mb-5">⚠️</div>
      <div className="text-lg font-extrabold text-on-surface mb-2">เกิดข้อผิดพลาด</div>
      <div className="text-sm text-on-surf-var leading-relaxed mb-6 max-w-[280px]">
        {message || 'ไม่สามารถโหลดข้อมูลได้ กรุณาลองอีกครั้ง'}
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-6 h-12 rounded-3xl border-none bg-primary text-on-primary text-sm font-extrabold cursor-pointer flex items-center justify-center gap-2"
          style={{ boxShadow: '0 4px 16px rgba(15,82,56,0.3)' }}
        >
          ↻ {retryLabel}
        </button>
      )}
    </div>
  )
}