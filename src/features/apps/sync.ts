// Keeps the status store in step with the backend: every app's status on
// start, then each change as it happens (installs, launches, and apps
// opened, closed, installed or removed outside the hub).
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { reportError } from '@/lib/errors'
import { APP_STATUS, listApps, type AppStatusEvent } from '@/lib/native'
import { setStatus } from './status'

export function useAppStatusSync() {
  useEffect(() => {
    const unlisten = listen<AppStatusEvent>(APP_STATUS, (e) => setStatus(e.payload.id, e.payload.status))
    listApps()
      .then((all) => all.forEach((a) => setStatus(a.id, a.status)))
      .catch((e) => reportError(e, "Couldn't check which apps are installed"))
    return () => void unlisten.then((f) => f())
  }, [])
}
