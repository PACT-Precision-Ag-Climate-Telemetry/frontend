import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'

export default function Login() {
  const navigate = useNavigate()

  // Tab: 'login' | 'register'
  const [tab, setTab] = useState('login')

  // Login form state
  const [loginUsername, setLoginUsername] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  // Register form state
  const [regUsername, setRegUsername] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regFirstName, setRegFirstName] = useState('')
  const [regLastName, setRegLastName] = useState('')

  // โครงหน้าจอเปล่า — ยังไม่มี auth logic จริง กด submit แล้วไปหน้าถัดไปในลำดับ flow ตรงๆ
  const goNext = () => navigate('/register/step-1')

  const handleGoogleCredential = () => goNext()
  const handlePasswordLogin = (e) => { e.preventDefault(); goNext() }
  const handlePasswordRegister = (e) => { e.preventDefault(); goNext() }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="scroll-area">
        <div className="bg-gradient-to-br from-primary-cont to-primary px-6 pt-10 pb-12 relative overflow-hidden shrink-0">
          <div className="absolute right-[-30px] bottom-[-30px] w-[180px] h-[180px] rounded-full bg-white/[0.06]" />
          <div className="absolute right-5 top-[-20px] w-[100px] h-[100px] rounded-[50px] bg-sec-cont/15" />
          <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-[20px] px-3 py-1 text-xs font-bold text-white/90 mb-3">
            Premium T-VER (T-VER-P-METH-13-08) Carbon Credit
          </div>
          <div className="text-[28px] font-extrabold text-white leading-tight mb-2">
            เข้าสู่ระบบ<br />AgriCarbon
          </div>
          <div className="text-sm text-white/80 leading-relaxed">
            ระบบบันทึกและรับรองคาร์บอนเครดิต<br />
            จากการทำนาเปียกสลับแห้ง (AWD)
          </div>
        </div>

        <div className="content">
          <div className="h-2" />

          {/* Google Login */}
          <div className="card">
            <div className="sec-head" style={{ paddingTop: 0 }}>เข้าสู่ระบบด้วย Google</div>
            <div className="text-xs text-on-surf-var mb-4">
              ใช้บัญชี Google เพื่อเข้าสู่ระบบหรือลงทะเบียน
            </div>
            <GoogleLogin
              onSuccess={handleGoogleCredential}
              onError={() => {}}
              text="continue_with"
              shape="rectangular"
              width="320"
            />
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-surf-var" />
            <span className="text-xs text-on-surf-var font-bold">หรือ</span>
            <div className="flex-1 h-px bg-surf-var" />
          </div>

          {/* Username/Password Tabs */}
          <div className="card">
            {/* Tab buttons */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setTab('login')}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  background: tab === 'login' ? '#0f5238' : 'transparent',
                  color: tab === 'login' ? 'white' : '#0f5238',
                  border: tab === 'login' ? 'none' : '2px solid #0f5238',
                }}
              >
                เข้าสู่ระบบ
              </button>
              <button
                onClick={() => setTab('register')}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  background: tab === 'register' ? '#0f5238' : 'transparent',
                  color: tab === 'register' ? 'white' : '#0f5238',
                  border: tab === 'register' ? 'none' : '2px solid #0f5238',
                }}
              >
                สมัครสมาชิก
              </button>
            </div>

            {/* Login form */}
            {tab === 'login' && (
              <form onSubmit={handlePasswordLogin}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">ชื่อผู้ใช้</label>
                  <input
                    type="text"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="กรอกชื่อผู้ใช้"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    autoComplete="username"
                  />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน</label>
                  <input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    autoComplete="current-password"
                  />
                </div>
                <button type="submit" className="btn w-full">
                  เข้าสู่ระบบ →
                </button>
              </form>
            )}

            {/* Register form */}
            {tab === 'register' && (
              <form onSubmit={handlePasswordRegister}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">ชื่อผู้ใช้ <span className="text-error">*</span></label>
                  <input
                    type="text"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="อย่างน้อย 3 ตัวอักษร"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    autoComplete="username"
                  />
                </div>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน <span className="text-error">*</span></label>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    autoComplete="new-password"
                  />
                </div>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">ชื่อ (ไม่บังคับ)</label>
                  <input
                    type="text"
                    value={regFirstName}
                    onChange={(e) => setRegFirstName(e.target.value)}
                    placeholder="ชื่อจริง"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">นามสกุล (ไม่บังคับ)</label>
                  <input
                    type="text"
                    value={regLastName}
                    onChange={(e) => setRegLastName(e.target.value)}
                    placeholder="นามสกุล"
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <button type="submit" className="btn w-full">
                  สมัครสมาชิก →
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
