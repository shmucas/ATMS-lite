import clsx from "clsx";
import { useEffect, useState } from "react";
import { control } from "../lib/control";
import { isConcurrentSelection, maskHasPhase } from "../lib/phaseMask";
import type { ControlState, StreamState } from "../lib/stream";
import type { Connection, IntersectionInfo, Snapshot } from "../types";
import { CoordMonitor } from "./CoordMonitor";
import { IntersectionMiniMap } from "./IntersectionMiniMap";
import { DetectorPanel } from "./panels/DetectorPanel";
import { HealthPanel } from "./panels/HealthPanel";
import { PhaseStatusTable } from "./PhaseStatusTable";
import { RingDiagram } from "./RingDiagram";
import {
  Button,
  CloseButton,
  EmptyState,
  IconButton,
  Notice,
  PanelHeader,
  Pill,
  Tabs,
} from "./ui";

type Tab = "signals" | "detectors" | "health";

const TABS = [
  { id: "signals", label: "Signal Status" },
  { id: "detectors", label: "Detectors" },
  { id: "health", label: "Health" },
] as const satisfies readonly { id: Tab; label: string }[];

const STATUS_LABEL: Record<Connection, { text: string; color: string }> = {
  connected: { text: "Online", color: "var(--color-online)" },
  degraded: { text: "Degraded", color: "var(--color-degraded)" },
  disconnected: { text: "Offline", color: "var(--color-offline)" },
  unsupported: { text: "Unsupported device", color: "var(--color-ink-3)" },
  starting: { text: "Starting", color: "var(--color-ink-3)" },
};

function StatusPill({ state }: { state: Connection }) {
  const s = STATUS_LABEL[state];
  return <Pill color={s.color}>{s.text}</Pill>;
}

/* Live countdown to the arm window's expiry, so an engineer mid-test sees
   the auto-disarm coming instead of a surprise 409 on the next click. */
function ArmCountdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
  const m = Math.floor(left / 60);
  const s = String(left % 60).padStart(2, "0");
  return (
    <span
      className={clsx(
        "tabular font-semibold",
        left <= 30 && "animate-pulse text-offline",
      )}
    >
      {m}:{s}
    </span>
  );
}

function SignalsTab(props: {
  info: IntersectionInfo;
  snapshot?: Snapshot;
  control?: ControlState;
}) {
  const { info, snapshot } = props;
  const enabled = props.control?.armed ?? false;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [phaseInput, setPhaseInput] = useState("1");
  const forcedPhase = props.control?.forced_phase ?? null;
  const holds = props.control?.holds ?? {};
  const forceOffs = props.control?.force_offs ?? {};
  const pedCalls = props.control?.ped_calls ?? {};
  const vehCalls = props.control?.veh_calls ?? {};
  const phaseNum = parseInt(phaseInput, 10);
  const validPhase = Number.isInteger(phaseNum) && phaseNum >= 1;
  const pedCalled = validPhase ? maskHasPhase(pedCalls, phaseNum) : false;
  const vehCalled = validPhase ? maskHasPhase(vehCalls, phaseNum) : false;

  const selectedPhases = [...selected].sort((a, b) => a - b);
  const concurrency = info.static?.concurrency;
  const selectionLegal = isConcurrentSelection(concurrency, selectedPhases);
  const selectionAllHeld =
    selectedPhases.length > 0 && selectedPhases.every((p) => maskHasPhase(holds, p));
  const selectionAllForcedOff =
    selectedPhases.length > 0 &&
    selectedPhases.every((p) => maskHasPhase(forceOffs, p));

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = (phase: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(phase)) next.delete(phase);
      else next.add(phase);
      return next;
    });
  };

  const canSend =
    enabled &&
    info.connection !== "disconnected" &&
    !busy &&
    selectedPhases.length > 0 &&
    selectionLegal;

  if (!snapshot) {
    return (
      <EmptyState>No signal data yet from this controller.</EmptyState>
    );
  }

  return (
    <div className="space-y-5">
      {info.lat != null &&
        info.lon != null &&
        (info.movements?.length ?? 0) > 0 && (
          <IntersectionMiniMap
            lat={info.lat}
            lon={info.lon}
            movements={info.movements ?? []}
            snapshot={snapshot}
          />
        )}
      <PhaseStatusTable snapshot={snapshot} />
      <RingDiagram
        snapshot={snapshot}
        info={info}
        armed={enabled}
        selected={selected}
        onToggle={toggleSelect}
        holds={holds}
        forceOffs={forceOffs}
      />
      <CoordMonitor snapshot={snapshot} />

      {/* Manual control: a labeled, explained safety switch, not jargon. */}
      <div className="rounded-lg border border-line bg-panel-2 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-ink">
              Manual control
            </div>
            <div className="mt-0.5 text-xs text-ink-2">
              {enabled
                ? "Enabled. Click phases above to select them, then hold or force off."
                : "Read-only. Enable to send hold / force off to the physical controller."}
            </div>
          </div>
          <Button
            size="md"
            variant={enabled ? "warn" : "neutral"}
            className="shrink-0"
            disabled={busy || info.connection === "disconnected"}
            onClick={() =>
              run(async () => {
                setSelected(new Set());
                await (enabled ? control.disarm(info.id) : control.arm(info.id));
              })
            }
          >
            {enabled ? "Disable control" : "Enable control"}
          </Button>
        </div>
        {enabled && (
          <Notice tone="warn" className="mt-3">
            Live control is enabled. Holds and force-offs auto-clear when you
            disable it, the link drops, or when the timer runs out
            {props.control?.armed_until && (
              <>
                {": "}
                <ArmCountdown until={props.control.armed_until} />
              </>
            )}
            .
          </Notice>
        )}
        {enabled && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-2">
                {selectedPhases.length === 0
                  ? "Click one phase, or a concurrent pair, on the diagram."
                  : `Selected: ${selectedPhases.map((p) => `Φ${p}`).join(" + ")}`}
              </span>
              <Button
                variant={selectionAllHeld ? "warn" : "neutral"}
                disabled={!canSend}
                onClick={() =>
                  run(() =>
                    control.hold(info.id, selectedPhases, !selectionAllHeld),
                  )
                }
              >
                {selectionAllHeld ? "Release hold" : "Hold"}
              </Button>
              <Button
                variant={selectionAllForcedOff ? "danger" : "neutral"}
                disabled={!canSend}
                onClick={() =>
                  run(() =>
                    control.forceOff(
                      info.id,
                      selectedPhases,
                      !selectionAllForcedOff,
                    ),
                  )
                }
              >
                {selectionAllForcedOff ? "Release force off" : "Force off"}
              </Button>
              {selectedPhases.length > 0 && (
                <Button variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
              )}
            </div>
            {selectedPhases.length > 1 && !selectionLegal && (
              <div className="fine mt-2 text-offline">
                These phases cannot run concurrently on this intersection;
                pick phases from the same barrier column instead.
              </div>
            )}
          </div>
        )}
        {enabled && (
          <details className="mt-3 border-t border-line pt-3">
            <summary className="section-label cursor-pointer marker:text-ink-3 hover:text-ink-2">
              Other controls
            </summary>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-ink-2">
                Phase
                <input
                  type="number"
                  min={1}
                  value={phaseInput}
                  onChange={(e) => setPhaseInput(e.target.value)}
                  className="input w-16 px-2 py-1 text-xs"
                />
              </label>
              <Button
                variant={forcedPhase === phaseNum ? "warn" : "neutral"}
                disabled={
                  busy ||
                  !validPhase ||
                  info.connection === "disconnected" ||
                  (forcedPhase != null && forcedPhase !== phaseNum)
                }
                onClick={() =>
                  run(() =>
                    control.force(info.id, phaseNum, forcedPhase !== phaseNum),
                  )
                }
              >
                {forcedPhase === phaseNum ? "Release force" : "Force phase to serve"}
              </Button>
              <Button
                variant={vehCalled ? "warn" : "neutral"}
                disabled={
                  busy || !validPhase || info.connection === "disconnected"
                }
                onClick={() =>
                  run(() => control.call(info.id, "veh", phaseNum, !vehCalled))
                }
              >
                {vehCalled ? "Clear veh call" : "Veh call"}
              </Button>
              <Button
                variant={pedCalled ? "warn" : "neutral"}
                disabled={
                  busy || !validPhase || info.connection === "disconnected"
                }
                onClick={() =>
                  run(() => control.call(info.id, "ped", phaseNum, !pedCalled))
                }
              >
                {pedCalled ? "Clear ped call" : "Ped call"}
              </Button>
              {forcedPhase != null && (
                <span className="fine text-ink-3">
                  Phase {forcedPhase} forced; all others in its ring are omitted.
                </span>
              )}
            </div>
          </details>
        )}
        {error && (
          <Notice className="mt-3">{error}</Notice>
        )}
      </div>

      <div className="tabular fine flex flex-wrap gap-x-4 gap-y-1 text-ink-3">
        <span>poll {snapshot.poll_latency_ms} ms</span>
        <span>updated {Math.max(0, (Date.now() - new Date(snapshot.ts).getTime()) / 1000).toFixed(1)}s ago</span>
        <span>
          {info.static?.polled_phases ?? 8} of{" "}
          {info.static?.controller_max_phases ?? "?"} phases
        </span>
      </div>
    </div>
  );
}

export function DetailDrawer(props: {
  stream: StreamState;
  id: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { stream, id, onClose, onEdit } = props;
  const info = stream.intersections.find((i) => i.id === id);
  const [tab, setTab] = useState<Tab>("signals");

  if (!info) return null;
  const snapshot = stream.snapshots[id];

  return (
    <aside className="enter-right flex h-full w-full flex-col border-l border-line bg-panel sm:w-[440px]">
      <PanelHeader
        title={info.name}
        badge={<StatusPill state={info.connection} />}
        subtitle={info.static?.sys_descr ?? info.id}
        actions={
          <>
            <IconButton label="Edit configuration" onClick={onEdit}>
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </IconButton>
            <CloseButton onClick={onClose} />
          </>
        }
      />

      <Tabs tabs={TABS} value={tab} onChange={setTab} className="pt-1" />

      <div className="scroll-thin flex-1 overflow-y-auto p-4">
        {tab === "signals" && (
          <SignalsTab
            info={info}
            snapshot={snapshot}
            control={stream.control[id]}
          />
        )}
        {tab === "detectors" && <DetectorPanel snapshot={snapshot} />}
        {tab === "health" && (
          <HealthPanel info={info} snapshot={snapshot} stream={stream} />
        )}
      </div>
    </aside>
  );
}
