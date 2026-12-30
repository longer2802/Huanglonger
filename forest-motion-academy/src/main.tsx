import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import './index.css'
import { unlockAudio } from './audio/sfx'

// iOS：第一次觸控後才能播放聲音
const unlock = () => {
  unlockAudio()
  window.removeEventListener('pointerdown', unlock)
}
window.addEventListener('pointerdown', unlock)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
