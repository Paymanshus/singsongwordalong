import { useCallback, useState } from 'react'
import { read, remove, write } from '../lib/storage'

export const OFFSET_STEP_MS = 500

/** A sync correction remembered for each track. Positive shows lyrics sooner. */
export function useOffset(trackId: string | undefined): [number, (ms: number) => void] {
  const key = `offset:${trackId}`
  const [, rerender] = useState(0)
  const set = useCallback(
    (ms: number) => {
      if (ms === 0) remove(key)
      else write(key, ms)
      rerender((n) => n + 1)
    },
    [key],
  )
  return [trackId ? (read<number>(key) ?? 0) : 0, set]
}
