import { useEffect, useState } from 'react'

export type WakeStatus = 'on' | 'off' | 'needs-tap' | 'unsupported'

const RECHECK_MS = 10_000

/**
 * Keeps the screen on for as long as `enabled` is true. It knows nothing about tracks, so
 * song changes, pauses and gaps can't drop it. The browser releases the lock whenever the
 * page is hidden, and sometimes on its own, so every chance to take it back is used.
 */
export function useWakeLock(enabled: boolean): WakeStatus {
  const supported = 'wakeLock' in navigator
  const [status, setStatus] = useState<WakeStatus>('off')

  useEffect(() => {
    if (!supported || !enabled) return
    let lock: WakeLockSentinel | null = null
    let pending = false
    let done = false

    const acquire = async () => {
      if (done || pending || document.hidden || (lock && !lock.released)) return
      pending = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (done) return void next.release()
        lock = next
        next.addEventListener('release', () => {
          if (done) return
          setStatus('off')
          void acquire()
        })
        setStatus('on')
      } catch {
        // iOS refuses until the page has been tapped once; the listeners below try again.
        if (!done) setStatus('needs-tap')
      } finally {
        pending = false
      }
    }

    void acquire()
    const timer = setInterval(acquire, RECHECK_MS)
    document.addEventListener('visibilitychange', acquire)
    // Click as well as pointerup: whichever iOS counts as the tap, one of them carries it.
    document.addEventListener('pointerup', acquire)
    document.addEventListener('click', acquire)
    return () => {
      done = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', acquire)
      document.removeEventListener('pointerup', acquire)
      document.removeEventListener('click', acquire)
      void lock?.release()
      setStatus('off')
    }
  }, [enabled, supported])

  return supported ? status : 'unsupported'
}
