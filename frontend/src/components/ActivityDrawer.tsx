import { useEffect, useState } from 'react'
import type { StreamState } from '../lib/stream'
import {
  CloseButton,
  EmptyState,
  Notice,
  PanelHeader,
  Tabs,
} from './ui'

type Tab = 'events' | 'audit'

const TABS = [
  { id: 'events', label: 'Events' },
  { id: 'audit', label: 'Control audit' },
] as const satisfies readonly { id: Tab; label: string }[]

interface AuditRecord {
  ts: string
  intersection_id: string
  actor: string
  action: string
  detail?: string
  reason?: string
  oid?: string
  mask?: number
  error?: string
}

const EVENT_STYLE: Record<string, { bg: string; fg: string }> = {
  disconnected: { bg: 'var(--color-offline)', fg: 'var(--color-offline)' },
  degraded: { bg: 'var(--color-degraded)', fg: 'var(--color-degraded)' },
  connected: { bg: 'var(--color-online)', fg: 'var(--color-online)' },
  reconnected: { bg: 'var(--color-online)', fg: 'var(--color-online)' },
  // Audit actions
  arm: { bg: 'var(--color-degraded)', fg: 'var(--color-degraded)' },
  'auto-disarm': { bg: 'var(--color-degraded)', fg: 'var(--color-degraded)' },
  'write-failed': { bg: 'var(--color-offline)', fg: 'var(--color-offline)' },
}

function KindChip({ kind }: { kind: string }) {
  const style = EVENT_STYLE[kind]
  return (
    <span
      className="fine shrink-0 rounded px-1.5 py-0.5 font-semibold"
      style={
        style
          ? {
              background: `color-mix(in srgb, ${style.bg} 15%, transparent)`,
              color: style.fg,
            }
          : { background: 'var(--color-panel-2)', color: 'var(--color-ink-2)' }
      }
    >
      {kind}
    </span>
  )
}

function timeOf(ts: string) {
  return ts.slice(11, 19)
}

function dayOf(ts: string) {
  return ts.slice(0, 10)
}

/* Timestamps are ISO UTC; show a date prefix only when the entry is not
   from today so the common case stays compact. */
function when(ts: string) {
  const today = new Date().toISOString().slice(0, 10)
  return dayOf(ts) === today ? timeOf(ts) : `${dayOf(ts).slice(5)} ${timeOf(ts)}`
}

export function ActivityDrawer(props: {
  stream: StreamState
  onClose: () => void
  onSelect: (id: string) => void
}) {
  const { stream, onClose, onSelect } = props
  const [tab, setTab] = useState<Tab>('events')
  const [audit, setAudit] = useState<AuditRecord[] | null>(null)
  const [auditError, setAuditError] = useState<string | null>(null)

  const nameOf = (id: string) =>
    stream.intersections.find((i) => i.id === id)?.name ?? id

  // The audit log is REST, not part of the stream: fetch on open and keep
  // it fresh while the tab is visible.
  useEffect(() => {
    if (tab !== 'audit') return
    let stop = false
    const load = () =>
      fetch('/api/audit?limit=100')
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          return r.json()
        })
        .then((records: AuditRecord[]) => {
          if (!stop) {
            setAudit(records)
            setAuditError(null)
          }
        })
        .catch((e) => {
          if (!stop) setAuditError(e instanceof Error ? e.message : String(e))
        })
    load()
    const t = window.setInterval(load, 5000)
    return () => {
      stop = true
      window.clearInterval(t)
    }
  }, [tab])

  const events = [...stream.events].reverse()
  const auditRows = audit ? [...audit].reverse() : null

  return (
    <aside className="enter-left flex h-full w-full flex-col border-r border-line bg-panel sm:w-[400px]">
      <PanelHeader
        title="Activity"
        actions={<CloseButton onClick={onClose} />}
      />

      <Tabs
        tabs={TABS}
        value={tab}
        onChange={setTab}
        className="pt-1"
      />

      <div className="scroll-thin flex-1 overflow-y-auto p-3">
        {tab === 'events' &&
          (events.length === 0 ? (
            <EmptyState>No events yet this session.</EmptyState>
          ) : (
            <div className="space-y-0.5">
              {events.map((e, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onSelect(e.intersection_id)}
                  className="block w-full rounded-md border-b border-line px-2 py-2 text-left text-xs transition-colors duration-100 last:border-0 hover:bg-panel-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="tabular w-24 shrink-0 text-ink-3">
                      {when(e.ts)}
                    </span>
                    <KindChip kind={e.kind} />
                    <span className="truncate font-medium text-ink-2">
                      {nameOf(e.intersection_id)}
                    </span>
                  </div>
                  {e.detail && (
                    <div className="fine mt-1 pl-26 text-ink-3">
                      {e.detail}
                    </div>
                  )}
                </button>
              ))}
            </div>
          ))}

        {tab === 'audit' && (
          <>
            {auditError && (
              <Notice className="mb-2">
                Could not load the audit log: {auditError}
              </Notice>
            )}
            {auditRows == null && !auditError ? (
              <EmptyState>Loading...</EmptyState>
            ) : auditRows != null && auditRows.length === 0 ? (
              <EmptyState>No control actions recorded.</EmptyState>
            ) : (
              <div className="space-y-0.5">
                {auditRows?.map((r, i) => (
                  <div
                    key={i}
                    className="border-b border-line px-2 py-2 text-xs last:border-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="tabular w-24 shrink-0 text-ink-3">
                        {when(r.ts)}
                      </span>
                      <KindChip kind={r.action} />
                      <span className="truncate font-medium text-ink-2">
                        {nameOf(r.intersection_id)}
                      </span>
                      <span className="fine ml-auto shrink-0 text-ink-3">
                        {r.actor}
                      </span>
                    </div>
                    {(r.detail || r.reason || r.error) && (
                      <div className="fine mt-1 text-ink-3">
                        {r.detail ?? r.reason ?? r.error}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="fine mt-3 px-2 text-ink-3">
              Last 100 entries, refreshed every 5s while open.
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
