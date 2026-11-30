import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { isNative } from './lib/share'
import './styles.css'

// 안드로이드 앱은 파일이 앱 안에 들어 있어 서비스워커가 필요 없다
if (!isNative) registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
