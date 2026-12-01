import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { authClient } from '../api/authClient.js'
import { getPlots } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [plots, setPlots] = useState([])
  const [currentPlotId, setCurrentPlotId] = useState(null)

  const refreshPlots = useCallback(async () => {
    try {
      const list = await getPlots()
      setPlots(list)
      if (list.length === 1) setCurrentPlotId(list[0].id)
      return list
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const { data } = await authClient.getSession()
        if (cancelled) return
        if (data?.user) {
          setUser(data.user)
          await refreshPlots()
        }
      } catch {
        // session restore failed (network/backend unreachable) — treat as logged out
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => { cancelled = true }
  }, [refreshPlots])

  const googleLogin = useCallback(async (idToken) => {
    const { data, error } = await authClient.signIn.social({ provider: 'google', idToken: { token: idToken } })
    if (error) throw new Error(error.message || 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ')
    setUser(data.user)
    await refreshPlots()
    return data
  }, [refreshPlots])

  const loginWithEmail = useCallback(async (email, password) => {
    const { data, error } = await authClient.signIn.email({ email, password })
    if (error) throw new Error(error.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง')
    setUser(data.user)
    await refreshPlots()
    return data
  }, [refreshPlots])

  const registerWithEmail = useCallback(async ({ email, password, name }) => {
    const { data, error } = await authClient.signUp.email({ email, password, name })
    if (error) throw new Error(error.message || 'สมัครสมาชิกไม่สำเร็จ')
    setUser(data.user)
    await refreshPlots()
    return data
  }, [refreshPlots])

  const logout = useCallback(async () => {
    await authClient.signOut()
    setUser(null)
    setPlots([])
    setCurrentPlotId(null)
  }, [])

  return (
    <AuthContext.Provider value={{
      user, loading, plots, currentPlotId, setCurrentPlotId,
      googleLogin, loginWithEmail, registerWithEmail, logout, refreshPlots,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
