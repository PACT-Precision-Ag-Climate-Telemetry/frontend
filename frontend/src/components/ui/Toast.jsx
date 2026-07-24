import { useEffect, useState } from 'react'

export default function Toast({ message, show, onDone }) {
  useEffect(() => {
    if (show) {
      const t = setTimeout(() => onDone(), 2000)
      return () => clearTimeout(t)
    }
  }, [show, onDone])

  return (
    <div className={`toast ${show ? 'show' : ''}`}>{message}</div>
  )
}

export function useToast() {
  const [toast, setToast] = useState({ show: false, message: '' })
  const showToast = (message) => setToast({ show: true, message })
  const hideToast = () => setToast({ show: false, message: '' })
  return { toast, showToast, hideToast }
}