import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'
import { useAuth } from '../state/AuthContext.jsx'
import WizardShell from '../components/layout/WizardShell.jsx'
import { BRAND_NAME, BRAND_TAGLINE, BRAND_LOGO_SRC } from '../brand.js'

export default function Login() {
  const navigate = useNavigate()
  const { googleLogin, loginWithEmail, registerWithEmail } = useAuth()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('login')

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regName, setRegName] = useState('')

  // Google's button is a fixed-pixel-width iframe, not a responsive element —
  // measure the available container width so it never overflows narrow
  // screens (it was hardcoded to 320px, wider than most real phones' usable
  // content width once card/content padding is subtracted).
  const googleBtnBoxRef = useRef(null)
  const [googleBtnWidth, setGoogleBtnWidth] = useState(320)

  useEffect(() => {
    function updateWidth() {
      if (googleBtnBoxRef.current) {
        setGoogleBtnWidth(Math.min(320, googleBtnBoxRef.current.offsetWidth))
      }
    }
    updateWidth()
    window.addEventListener('resize', updateWidth)
    return () => window.removeEventListener('resize', updateWidth)
  }, [])

  useEffect(() => {
    if (sessionStorage.getItem('pact_expired') === '1') {
      setError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
      sessionStorage.removeItem('pact_expired')
    }
  }, [])

  const handleGoogleCredential = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      setError('ไม่ได้รับ credential จาก Google กรุณาลองใหม่')
      return
    }
    setLoading(true)
    setError('')
    try {
      await googleLogin(credentialResponse.credential)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleEmailLogin = async (e) => {
    e.preventDefault()
    if (!loginEmail || !loginPassword) { setError('กรุณากรอกอีเมลและรหัสผ่าน'); return }
    setLoading(true)
    setError('')
    try {
      await loginWithEmail(loginEmail, loginPassword)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleEmailRegister = async (e) => {
    e.preventDefault()
    if (!regEmail || !regPassword) { setError('กรุณากรอกอีเมลและรหัสผ่าน'); return }
    if (regPassword.length < 8) { setError('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'); return }
    setLoading(true)
    setError('')
    try {
      // Blank stays blank. This used to fall back to regEmail, which wrote an address into a
      // column that means "this person's name" — and user.name is read back as a name all over
      // the app, so every account that skipped the optional field ended up introduced to itself
      // by its own email address.
      await registerWithEmail({ email: regEmail, password: regPassword, name: regName.trim() })
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <WizardShell>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="scroll-area">
        {/* The lockup sits above the hero rather than inside it: its tagline is near-black,
            which is unreadable on the green gradient below. Here it has the light page
            surface behind it, and the hero underneath no longer repeats the name. */}
        <div className="flex justify-center pt-6 pb-2">
          <img src={BRAND_LOGO_SRC} alt={`${BRAND_NAME} — ${BRAND_TAGLINE}`} className="w-full max-w-[380px] h-auto" />
        </div>
        <div className="bg-gradient-to-br from-primary-cont to-primary px-6 pt-10 pb-12 relative overflow-hidden shrink-0">
          <div className="absolute right-[-30px] bottom-[-30px] w-[180px] h-[180px] rounded-full bg-white/[0.06]" />
          <div className="absolute right-5 top-[-20px] w-[100px] h-[100px] rounded-[50px] bg-sec-cont/15" />
          <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-[20px] px-3 py-1 text-xs font-bold text-white/90 mb-3">
            Premium T-VER (T-VER-P-METH-13-08) Carbon Credit
          </div>
          <div className="text-3xl font-extrabold text-white leading-tight mb-2">เข้าสู่ระบบ</div>
          <div className="text-sm text-white/80 leading-relaxed">ระบบบันทึกและรับรองคาร์บอนเครดิต<br />จากการทำนาเปียกสลับแห้ง (AWD)</div>
        </div>

        <div className="content">
          <div className="h-2" />
          {error && (
            <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error">{error}</div>
          )}

          <div className="card">
            <div className="sec-head" style={{ paddingTop: 0 }}>เข้าสู่ระบบด้วย Google</div>
            <div className="text-xs text-on-surf-var mb-4">ใช้บัญชี Google เพื่อเข้าสู่ระบบหรือลงทะเบียน</div>
            <div ref={googleBtnBoxRef} className="flex justify-center">
              {loading ? (
                <button className="btn" disabled>กำลังเข้าสู่ระบบ...</button>
              ) : (
                <GoogleLogin
                  onSuccess={handleGoogleCredential}
                  onError={() => setError('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่')}
                  text="continue_with"
                  shape="rectangular"
                  width={String(googleBtnWidth)}
                />
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-surf-var" />
            <span className="text-xs text-on-surf-var font-bold">หรือ</span>
            <div className="flex-1 h-px bg-surf-var" />
          </div>

          <div className="card">
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => { setTab('login'); setError('') }}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{ background: tab === 'login' ? '#0f5238' : 'transparent', color: tab === 'login' ? 'white' : '#0f5238', border: tab === 'login' ? 'none' : '2px solid #0f5238' }}
              >เข้าสู่ระบบ</button>
              <button
                onClick={() => { setTab('register'); setError('') }}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{ background: tab === 'register' ? '#0f5238' : 'transparent', color: tab === 'register' ? 'white' : '#0f5238', border: tab === 'register' ? 'none' : '2px solid #0f5238' }}
              >สมัครสมาชิก</button>
            </div>

            {tab === 'login' && (
              <form onSubmit={handleEmailLogin}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">อีเมล</label>
                  <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="กรอกอีเมล" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="email" />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน</label>
                  <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="current-password" />
                </div>
                <button type="submit" className="btn w-full" disabled={loading}>{loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ →'}</button>
              </form>
            )}

            {tab === 'register' && (
              <form onSubmit={handleEmailRegister}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">อีเมล <span className="text-error">*</span></label>
                  <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="email" />
                </div>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน <span className="text-error">*</span></label>
                  <input type="password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="อย่างน้อย 8 ตัวอักษร" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="new-password" />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">ชื่อ-นามสกุล (ไม่บังคับ)</label>
                  <input type="text" value={regName} onChange={(e) => setRegName(e.target.value)}
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} />
                </div>
                <button type="submit" className="btn w-full" disabled={loading}>{loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิก →'}</button>
              </form>
            )}
          </div>
        </div>
      </div>
      </div>
    </WizardShell>
  )
}
