import { useNavigate } from 'react-router-dom'

export default function BottomNav({ active }) {
  const navigate = useNavigate()
  const tabs = [
    { key: 'dashboard', label: 'หน้าหลัก', path: '/select-plot' },
    { key: 'milestones', label: 'การเจริญเติบโต', path: '/milestones' },
    { key: 'my-plots', label: 'แปลนาของฉัน', path: '/my-plots' },
  ]
  return (
    <div className='bottom-nav-bar'>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          className={`nav-btn ${active === tab.key ? 'active' : ''}`}
          onClick={() => navigate(tab.path)}
        >
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  )
}
