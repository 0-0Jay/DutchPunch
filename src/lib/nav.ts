import { useNavigate } from 'react-router-dom'

/** 앱 안에서 들어온 화면이면 뒤로, 주소로 바로 연 화면이면 fallback 으로 */
export function useGoBack() {
  const nav = useNavigate()
  return (fallback: string) => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) nav(-1)
    else nav(fallback, { replace: true })
  }
}
