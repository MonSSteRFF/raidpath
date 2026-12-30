document.addEventListener('paste', event => {
  if (event.target.closest?.('input,textarea,[contenteditable]')) return
  const text = event.clipboardData?.getData('text/plain').trim()
  if (!text) return
  let link
  try { link = new URL(text) } catch { return }
  const local = [location.origin, 'http://localhost:4173'].includes(link.origin) && link.pathname === '/'
  const pages = link.origin === 'https://monssterff.github.io' && link.pathname === '/raidpath/'
  if (!(local || pages) ||
      !/^[a-z0-9-]+$/.test(link.searchParams.get('map')||'')) return
  event.preventDefault()
  location.assign('/' + link.search)
})
document.addEventListener('keydown', event => {
  if (event.key === 'F11') {
    event.preventDefault()
    if (!event.repeat) window.ipc.postMessage('fullscreen')
  }
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
    window.ipc.postMessage('windowed')
  }
})
