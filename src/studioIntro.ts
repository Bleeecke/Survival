import './studioIntro.css'

/** Plays once at page entry, before the menu and game audio are mounted. */
export function playStudioIntro() {
  const overlay = document.createElement('div')
  overlay.className = 'studio-intro'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', 'CB Studios Intro')
  overlay.tabIndex = -1

  const film = document.createElement('video')
  film.playsInline = true
  film.preload = 'auto'
  film.poster = `${import.meta.env.BASE_URL}assets/cb-studios-intro-v2-poster.png`
  film.setAttribute('aria-hidden', 'true')
  try {
    film.muted = localStorage.getItem('survival-music-muted') === 'true'
    const saved = Number(localStorage.getItem('survival-music-volume'))
    film.volume = Number.isFinite(saved) && saved >= 0 ? Math.min(1, saved) : 0.4
  } catch {
    film.volume = 0.4
  }

  let closed = false
  let timer: number | undefined
  let resolve!: () => void
  const finished = new Promise<void>(done => { resolve = done })

  function finish() {
    if (closed) return
    closed = true
    window.clearTimeout(timer)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('visibilitychange', onVisibility)
    film.onended = film.onerror = film.onwaiting = film.onplaying = null
    overlay.onclick = null
    film.pause()
    film.removeAttribute('src')
    film.load()
    overlay.remove()
    resolve()
  }

  function watch(milliseconds: number) {
    window.clearTimeout(timer)
    timer = window.setTimeout(finish, milliseconds)
  }

  function attempt() {
    if (closed) return
    watch(12000)
    void film.play().catch((error: unknown) => {
      if (closed) return
      if (error instanceof Error && error.name === 'NotAllowedError') {
        film.muted = true
        void film.play().catch(finish)
      } else finish()
    })
  }

  function onKey(event: KeyboardEvent) {
    event.stopImmediatePropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      finish()
    } else if (event.key === 'Tab') {
      event.preventDefault()
      overlay.focus()
    }
  }

  function onVisibility() {
    if (closed) return
    if (document.hidden) {
      film.pause()
      window.clearTimeout(timer)
    } else attempt()
  }

  film.onended = film.onerror = finish
  film.onwaiting = () => { if (!closed && !document.hidden) watch(12000) }
  film.onplaying = () => { if (!closed) watch(8000) }
  overlay.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    finish()
  }
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('visibilitychange', onVisibility)
  overlay.append(film)
  document.body.append(overlay)
  overlay.focus()
  film.src = `${import.meta.env.BASE_URL}assets/cb-studios-intro-v2.mp4`
  attempt()
  return { finished, finish }
}
