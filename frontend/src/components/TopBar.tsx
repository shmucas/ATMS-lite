import { useEffect, useState } from 'react'
import type { StreamState } from '../lib/stream'
import { Button } from './ui'

interface Weather {
  temp: number
  code: number
}

const WEATHER_TEXT: Record<number, string> = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Snow', 73: 'Snow',
  75: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Showers', 95: 'Storm',
}

function useWeather(lat?: number, lon?: number) {
  const [w, setW] = useState<Weather | null>(null)
  useEffect(() => {
    if (lat == null || lon == null) return
    let stop = false
    const load = () =>
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`,
      )
        .then((r) => r.json())
        .then((d) => {
          if (!stop && d.current)
            setW({ temp: d.current.temperature_2m, code: d.current.weather_code })
        })
        .catch(() => undefined)
    load()
    const t = window.setInterval(load, 600000)
    return () => {
      stop = true
      window.clearInterval(t)
    }
  }, [lat, lon])
  return w
}

/* Operators correlate what they see with when it happened; give them a
   wall clock without reaching for another window. */
function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <span className="tabular text-xs font-semibold tracking-tight text-ink">
      {now.toLocaleTimeString([], { hour12: false })}
    </span>
  )
}

/* One count from the fleet. The number carries the weight and the label
   stays quiet, so the row scans as four numbers rather than eight words. */
function Stat(props: { value: number; label: string; color: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span
        className="mr-0.5 h-2 w-2 shrink-0 self-center rounded-full"
        style={{ background: props.color }}
      />
      <span className="tabular text-sm font-semibold text-ink">
        {props.value}
      </span>
      <span className="fine text-ink-3">{props.label}</span>
    </div>
  )
}

/* Vertical hairline between groups in the right-hand cluster. Cheaper to
   read than the wide gaps that used to separate them. */
function Divider() {
  return <span className="h-5 w-px bg-line" />
}

export function TopBar({
  stream,
  onAddIntersection,
  onToggleActivity,
  activityOpen,
  onToggleCorridor,
  corridorOpen,
  onToggleReports,
  reportsOpen,
}: {
  stream: StreamState
  onAddIntersection: () => void
  onToggleActivity: () => void
  activityOpen: boolean
  onToggleCorridor: () => void
  corridorOpen: boolean
  onToggleReports: () => void
  reportsOpen: boolean
}) {
  const ix = stream.intersections
  const online = ix.filter((i) => i.connection === 'connected').length
  const degraded = ix.filter((i) => i.connection === 'degraded').length
  // Unsupported devices count as offline here, matching the map legend.
  const offline = ix.filter(
    (i) => i.connection === 'disconnected' || i.connection === 'unsupported',
  ).length
  const starting = ix.filter((i) => i.connection === 'starting').length
  const first = ix.find((i) => i.lat != null)
  const weather = useWeather(first?.lat ?? undefined, first?.lon ?? undefined)

  return (
    <header className="z-[1000] flex items-center gap-6 border-b border-line bg-panel px-4 py-2.5">
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="8" y="2" width="8" height="20" rx="2" />
            <circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
            <circle cx="12" cy="17" r="1.5" fill="currentColor" stroke="none" />
          </svg>
        </div>
        <div>
          <div className="text-sm font-bold tracking-tight text-ink">
            ATMS<span className="text-accent">-lite</span>
          </div>
          <div className="section-label">Traffic operations</div>
        </div>
      </div>

      {/* Fleet counts sit next to the identity rather than centered, so the
          header stays readable as the button row grows. */}
      <div className="flex shrink-0 items-center gap-4 border-l border-line pl-6">
        <Stat value={online} label="online" color="var(--color-online)" />
        {degraded > 0 && (
          <Stat value={degraded} label="degraded" color="var(--color-degraded)" />
        )}
        <Stat value={offline} label="offline" color="var(--color-offline)" />
        {starting > 0 && (
          <Stat value={starting} label="starting" color="var(--color-ink-3)" />
        )}
      </div>

      <div className="ml-auto flex items-center gap-2">
        <Button
          variant={activityOpen ? 'active' : 'neutral'}
          aria-pressed={activityOpen}
          onClick={onToggleActivity}
        >
          Activity
        </Button>
        <Button
          variant={corridorOpen ? 'active' : 'neutral'}
          aria-pressed={corridorOpen}
          onClick={onToggleCorridor}
        >
          Time-space
        </Button>
        <Button
          variant={reportsOpen ? 'active' : 'neutral'}
          aria-pressed={reportsOpen}
          onClick={onToggleReports}
        >
          Reports
        </Button>
        <Button onClick={onAddIntersection}>+ Add intersection</Button>

        <Divider />

        {weather && (
          <span className="fine whitespace-nowrap text-ink-2">
            {WEATHER_TEXT[weather.code] ?? ''} ·{' '}
            {Math.round((weather.temp * 9) / 5 + 32)}
            {'°'}F
          </span>
        )}
        <Clock />
        <span className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              background: stream.wsConnected
                ? 'var(--color-online)'
                : 'var(--color-offline)',
            }}
          />
          <span className="fine text-ink-2">
            {stream.wsConnected ? 'Live' : 'Offline'}
          </span>
        </span>
      </div>
    </header>
  )
}
