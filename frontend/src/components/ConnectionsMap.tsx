import { useMemo } from 'react'
import { useI18n } from '../i18n'
import type { Links } from '../types'
import { CATEGORY_HE as HE, categoryColor } from '../ui'
import { Place } from './Place'

/** A radial map: the passage in the middle, one spoke per category, sized by link count. */
export function ConnectionsMap({ links, onOpen }: { links: Links; onOpen: (ref: string) => void }) {
  const { lang, t } = useI18n()
  const groups = useMemo(
    () => Object.entries(links.groups).sort((a, b) => b[1].length - a[1].length),
    [links],
  )
  if (!groups.length) return <p className="muted">—</p>
  // The ten largest groups get a spoke; every group is listed below the map.
  const spokes = groups.slice(0, 10)
  const size = 360
  const c = size / 2
  const r = 104
  const max = Math.max(...spokes.map(([, v]) => v.length))
  const label = (cat: string) => (lang === 'he' ? (HE[cat] ?? cat) : cat)
  return (
    <div className="connections">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t('connections')}>
        {spokes.map(([cat, items], i) => {
          const angle = (2 * Math.PI * i) / spokes.length - Math.PI / 2
          const cos = Math.cos(angle)
          const sin = Math.sin(angle)
          const radius = 11 + 17 * Math.sqrt(items.length / max)
          const x = c + r * cos
          const y = c + r * sin
          // The label sits beyond the bubble, along its spoke, anchored away from the center.
          const lx = c + (r + radius + 8) * cos
          const ly = c + (r + radius + 8) * sin + 4
          const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end'
          const color = categoryColor(cat)
          return (
            <g key={cat}>
              <line
                x1={c}
                y1={c}
                x2={x}
                y2={y}
                stroke={color}
                strokeWidth={1 + (items.length / max) * 3}
                opacity={0.45}
              />
              <circle cx={x} cy={y} r={radius} fill={color} opacity={0.9} />
              <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">
                {items.length}
              </text>
              <text
                x={lx}
                y={ly + (Math.abs(cos) < 0.3 ? (sin > 0 ? 6 : -2) : 0)}
                textAnchor={anchor}
                direction="ltr"
                fontSize="11.5"
                fill="currentColor"
              >
                {label(cat)}
              </text>
            </g>
          )
        })}
        <circle cx={c} cy={c} r={32} fill="var(--accent)" />
        <text
          x={c}
          y={c + 4}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="var(--accent-ink)"
        >
          {links.ref.split(' ').slice(-1)[0]}
        </text>
      </svg>
      <div className="connection-lists">
        {groups.map(([cat, items]) => (
          <details key={cat}>
            <summary>
              <span className="dot" style={{ background: categoryColor(cat) }} />
              {label(cat)} ({items.length})
            </summary>
            <ul>
              {items.slice(0, 60).map((item) => (
                <li key={item.ref}>
                  {item.in_library ? (
                    <button type="button" className="link" onClick={() => onOpen(item.ref)}>
                      <Place of={item.ref} /> · {t('inLibrary')}
                    </button>
                  ) : (
                    <a href={item.url} target="_blank" rel="noreferrer noopener">
                      <Place of={item.ref} /> ↗
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </div>
  )
}
