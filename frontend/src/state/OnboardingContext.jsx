import { createContext, useContext, useState, useCallback, useEffect } from 'react'

const OnboardingContext = createContext(null)
const DRAFT_KEY = 'agricarbon_draft'

const initialState = {
  name: '',
  province: 'กรุงเทพฯ',
  amphoe: 'ลาดกระบัง',
  tambon: 'ลาดกระบัง',
  baselineWaterMgmt: 'continuous_flooding',
  baselinePreSeasonWater: 'no_flood_lt_180d_or_short',
  baselineOrganicMaterial: 'none',
  baselineFertilizerChemicalKgPerRai: '',
  baselineFertilizerOrganicKgPerRai: '',
  area: '',
  variety: '',
  plant: 'transplant',
  water: 'irr',
  straw: 'plow_under',
  fert: 'yes',
  fertQty: '',
  fertilizerChemicalKgPerRai: '',
  plantMonth: 'พฤษภาคม',
}

function loadDraft() {
  try {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (!saved) return initialState
    const parsed = JSON.parse(saved)
    return { ...initialState, ...parsed }
  } catch {
    return initialState
  }
}

export function OnboardingProvider({ children }) {
  const [state, setState] = useState(loadDraft)
  const [plotId, setPlotId] = useState(null)

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(state))
  }, [state])

  const update = useCallback((key, value) => {
    setState((prev) => ({ ...prev, [key]: value }))
  }, [])

  const reset = useCallback(() => {
    setState(initialState)
    setPlotId(null)
    localStorage.removeItem(DRAFT_KEY)
  }, [])

  return (
    <OnboardingContext.Provider value={{ state, update, reset, plotId, setPlotId }}>
      {children}
    </OnboardingContext.Provider>
  )
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('useOnboarding must be used within OnboardingProvider')
  return ctx
}
