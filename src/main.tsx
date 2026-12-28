import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { playStudioIntro } from './studioIntro'

async function start() {
  const query = new URLSearchParams(location.search)
  const intro = query.has('insel') || query.has('lager') || query.has('hang') || query.has('ernte') || query.has('inventar') ? null : playStudioIntro()
  const app = import('./App.tsx')
  try {
    const [{ default: App }] = await Promise.all([app, intro?.finished])
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  } catch (error) {
    intro?.finish()
    const root = document.getElementById('root')
    if (root) root.textContent = `Spiel konnte nicht gestartet werden: ${String(error)}`
  }
}

void start()
