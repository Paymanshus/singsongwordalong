const PATHS = {
  stage: 'M3 6h18v12H3zM7 12h10',
  scroll: 'M6 3h12v18H6zM9.5 8h5M9.5 12h5M9.5 16h3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  minus: 'M6 12h12',
  plus: 'M6 12h12M12 6v12',
  close: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  restart: 'M5 5v5h5M5.5 10a7.5 7.5 0 1 1-1 4',
  target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 12h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
} as const

export type IconName = keyof typeof PATHS

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)

export function IconButton({
  icon,
  label,
  onClick,
  pressed,
}: {
  icon: IconName
  label: string
  onClick: () => void
  pressed?: boolean
}) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} />
    </button>
  )
}
