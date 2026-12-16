import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

export type View = 'stage' | 'scroll'

const landscape = window.matchMedia('(orientation: landscape)')
const subscribe = (l: () => void) => {
  landscape.addEventListener('change', l)
  return () => landscape.removeEventListener('change', l)
}

/** Landscape shows the stage, portrait the scroll. A manual switch lasts until the next rotation. */
export function useView(): [View, () => void] {
  const isLandscape = useSyncExternalStore(subscribe, () => landscape.matches)
  const [override, setOverride] = useState<View | null>(null)
  useEffect(() => setOverride(null), [isLandscape])
  const view = override ?? (isLandscape ? 'stage' : 'scroll')
  return [view, useCallback(() => setOverride(view === 'stage' ? 'scroll' : 'stage'), [view])]
}
