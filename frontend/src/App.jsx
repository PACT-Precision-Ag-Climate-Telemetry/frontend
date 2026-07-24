import { Routes, Route, Navigate } from 'react-router-dom'
import Toast, { useToast } from './components/ui/Toast.jsx'
import Login from './screens/Login.jsx'
import SelectPlot from './screens/SelectPlot.jsx'
import ScreenS1 from './screens/ScreenS1.jsx'
import ScreenS2 from './screens/ScreenS2.jsx'
import ScreenS3 from './screens/ScreenS3.jsx'
import ScreenS4 from './screens/ScreenS4.jsx'
import ScreenS5 from './screens/ScreenS5.jsx'
import ScreenS6 from './screens/ScreenS6.jsx'
import ScreenS7 from './screens/ScreenS7.jsx'
import ScreenS8 from './screens/ScreenS8.jsx'
import AdminDashboard from './screens/AdminDashboard.jsx'

// ลำดับ flow: Login → S1 ลงทะเบียน → S2 ข้อมูลแปลง → S3 baseline →
// S4 สรุป+ประมาณเครดิต → S5 ยืนยัน+ผูกอุปกรณ์ → S6 Dashboard → S7 Milestones ↔ S8 แปลงของฉัน
//
// โครงหน้าจอเปล่า — ไม่มี auth gating / redirect logic ทุก route เข้าถึงได้ตรงๆ
// เพื่อให้ดู UI shell ได้ครบทุกหน้า จะใส่ auth + business logic กลับเข้ามาตอน implement backend จริง
export default function App() {
  const { toast, showToast, hideToast } = useToast()

  return (
    <div className="flex justify-center items-center min-h-screen bg-[#1c2b22] p-0 sm:p-4">
      <div className="phone-shell">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register/step-1" element={<ScreenS1 showToast={showToast} />} />
          <Route path="/register/step-2" element={<ScreenS2 showToast={showToast} />} />
          <Route path="/register/step-3" element={<ScreenS3 showToast={showToast} />} />
          <Route path="/register/step-4" element={<ScreenS4 showToast={showToast} />} />
          <Route path="/register/step-5" element={<ScreenS5 showToast={showToast} />} />
          <Route path="/select-plot" element={<SelectPlot />} />
          <Route path="/dashboard/:plotId" element={<ScreenS6 showToast={showToast} />} />
          <Route path="/milestones" element={<ScreenS7 showToast={showToast} />} />
          <Route path="/my-plots" element={<ScreenS8 showToast={showToast} />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        <Toast message={toast.message} show={toast.show} onDone={hideToast} />
      </div>
    </div>
  )
}
