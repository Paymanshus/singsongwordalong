import { useCallback, useEffect, useRef, useState } from 'react'

const HIDE_AFTER_MS = 4000

/** Controls that fade out, and come back on a tap, mouse move, key press or new song. */
export function useChrome(pinned: boolean, trackId: string | undefined) {
  const [shown, setShown] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = useCallback(() => {
    setShown(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setShown(false), HIDE_AFTER_MS)
  }, [])

  useEffect(() => {
    show()
    const onMove = (e: PointerEvent) => e.pointerType === 'mouse' && show()
    window.addEventListener('pointermove', onMove)
    window.addEventListener('keydown', show)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('keydown', show)
    }
  }, [show, trackId])

  const onTap = (e: React.MouseEvent) => {
    if ((e.target as Element).closest('a, button')) return show()
    if (shown && !pinned) {
      clearTimeout(timer.current)
      setShown(false)
    } else show()
  }
  return { visible: shown || pinned, onTap }
}
