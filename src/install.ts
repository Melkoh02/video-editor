import { create } from 'zustand'

/** Not in TypeScript's own types yet: only Chrome and Edge have it. */
type InstallPrompt = Event & { prompt: () => Promise<unknown> }

/** Set while the browser is willing to install the app. */
export const useInstall = create<{ prompt: InstallPrompt | null }>(() => ({ prompt: null }))

export async function install() {
  const { prompt } = useInstall.getState()
  // The browser lets each prompt be used once.
  useInstall.setState({ prompt: null })
  await prompt?.prompt()
}

export function startOffline() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    useInstall.setState({ prompt: event as InstallPrompt })
  })
  window.addEventListener('appinstalled', () => useInstall.setState({ prompt: null }))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('The app won’t open offline', error))
  }
}
