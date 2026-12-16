import { useSyncExternalStore } from 'react'

const PREFIX = 'sl:'

export function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

export function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function remove(key: string) {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    /* storage unavailable */
  }
}

/** A capped, expiring cache. Falls back to memory when storage is full or blocked. */
export class Cache<T> {
  private memory = new Map<string, { at: number; ttl: number; value: T }>()
  constructor(
    private name: string,
    private maxEntries: number,
  ) {}

  get(id: string): T | null {
    const entry = this.memory.get(id) ?? read<{ at: number; ttl: number; value: T }>(`${this.name}:${id}`)
    if (!entry) return null
    if (Date.now() - entry.at > entry.ttl) {
      this.delete(id)
      return null
    }
    return entry.value
  }

  set(id: string, value: T, ttl: number) {
    const entry = { at: Date.now(), ttl, value }
    this.memory.set(id, entry)
    this.prune(this.maxEntries - 1)
    if (!write(`${this.name}:${id}`, entry)) {
      this.prune(Math.floor(this.maxEntries / 2))
      write(`${this.name}:${id}`, entry)
    }
  }

  delete(id: string) {
    this.memory.delete(id)
    remove(`${this.name}:${id}`)
  }

  /** Drops the oldest stored entries until at most `keep` remain. */
  private prune(keep: number) {
    try {
      const prefix = `${PREFIX}${this.name}:`
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(prefix))
      if (keys.length <= keep) return
      keys
        .map((k) => ({ k, at: (JSON.parse(localStorage.getItem(k) ?? '{}') as { at?: number }).at ?? 0 }))
        .sort((a, b) => a.at - b.at)
        .slice(0, keys.length - keep)
        .forEach(({ k }) => localStorage.removeItem(k))
    } catch {
      /* storage unavailable */
    }
  }
}

/** A value kept in localStorage and shared by every component that uses it. */
export class Setting<T> {
  private value: T
  private listeners = new Set<() => void>()
  constructor(
    private key: string,
    initial: T,
  ) {
    this.value = read<T>(key) ?? initial
  }
  get = () => this.value
  set = (value: T) => {
    this.value = value
    write(this.key, value)
    this.listeners.forEach((l) => l())
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => void this.listeners.delete(l)
  }
  use = (): T => useSyncExternalStore(this.subscribe, this.get)
}
