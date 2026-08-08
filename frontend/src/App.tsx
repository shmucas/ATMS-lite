import { useEffect, useState } from "react";
import { ActivityDrawer } from "./components/ActivityDrawer";
import { AtspmReports } from "./components/AtspmReports";
import { DetailDrawer } from "./components/DetailDrawer";
import {
  draftFromInfo,
  IntersectionEditor,
  type EditorTarget,
} from "./components/IntersectionEditor";
import { SignalMap } from "./components/SignalMap";
import { TimeSpaceDiagram } from "./components/TimeSpaceDiagram";
import { TopBar } from "./components/TopBar";
import { ConfirmDialog } from "./components/ui";
import { intersectionsApi } from "./lib/intersections";
import { useAtmsStream } from "./lib/stream";

export function App() {
  const stream = useAtmsStream();
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [picking, setPicking] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [corridorOpen, setCorridorOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"online" | "offline" | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Close the drawer if the selected intersection disappears from the stream.
  useEffect(() => {
    if (selected && !stream.intersections.some((i) => i.id === selected)) {
      setSelected(null);
    }
  }, [selected, stream.intersections]);

  const backendDown = !stream.wsConnected;
  const unpinned = stream.intersections.filter(
    (i) => i.lat == null || i.lon == null,
  );
  const onlineIntersections = stream.intersections.filter(
    (i) => i.connection === "connected" || i.connection === "degraded",
  );
  const offlineIntersections = stream.intersections.filter(
    (i) => i.connection === "disconnected" || i.connection === "unsupported",
  );

  const deleteIntersection = (id: string, name: string) => {
    setDeleteError(null);
    setConfirmDelete({ id, name });
  };

  const runDelete = async () => {
    if (!confirmDelete) return;
    const { id } = confirmDelete;
    try {
      await intersectionsApi.remove(id);
      if (selected === id) setSelected(null);
      if (editor?.id === id) setEditor(null);
      setConfirmDelete(null);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar
        stream={stream}
        activityOpen={activityOpen}
        onToggleActivity={() => setActivityOpen((v) => !v)}
        corridorOpen={corridorOpen}
        onToggleCorridor={() => {
          setCorridorOpen((v) => !v);
          setReportsOpen(false);
        }}
        reportsOpen={reportsOpen}
        onToggleReports={() => {
          setReportsOpen((v) => !v);
          setCorridorOpen(false);
        }}
        onAddIntersection={() => {
          setPicking(false);
          setEditor({
            mode: "create",
            name: "",
            host: "",
            port: 161,
            device_type: "maxtime",
            lat: null,
            lon: null,
          });
        }}
      />

      {backendDown && (
        <div className="enter-fade z-[1000] bg-offline px-4 py-1.5 text-center text-xs font-semibold tracking-wide text-white">
          Backend link lost. Reconnecting...
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {activityOpen && (
          <div className="absolute inset-y-0 left-0 z-[600] shadow-overlay sm:relative sm:shadow-none">
            <ActivityDrawer
              stream={stream}
              onClose={() => setActivityOpen(false)}
              onSelect={(id) => {
                setEditor(null);
                setSelected(id);
              }}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <SignalMap
            stream={stream}
            selected={selected}
            onSelect={setSelected}
            onCreateAt={(lat, lon) => {
              setSelected(null);
              setEditor({
                mode: "create",
                name: "",
                host: "",
                port: 161,
                device_type: "maxtime",
                lat,
                lon,
              });
            }}
            onDeleteIntersection={deleteIntersection}
            pickMode={picking}
            onPick={(lat, lon) => {
              setPicking(false);
              setEditor((e) => (e ? { ...e, lat, lon } : e));
            }}
            onCancelPick={() => setPicking(false)}
          />
          {stream.wsConnected && stream.intersections.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-ink-3">
              No intersections yet. Right-click the map to add one.
            </div>
          )}

          {unpinned.length > 0 && (
            <div className="material enter-fade absolute right-4 top-4 z-[500] max-w-[240px] rounded-xl border border-line p-3 text-xs text-ink-2 shadow-raised">
              <div className="section-label mb-2">
                Unpinned ({unpinned.length})
              </div>
              <div className="space-y-1">
                {unpinned.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setEditor(draftFromInfo(i));
                    }}
                    className="block w-full truncate rounded-md px-1.5 py-1 text-left transition-colors duration-100 hover:bg-panel-2 hover:text-ink"
                  >
                    {i.name}
                  </button>
                ))}
              </div>
              <div className="fine mt-2 text-ink-3">
                Not shown on the map. Click one to pin it.
              </div>
            </div>
          )}

          {/* Map legend, bottom-center, so status reads without opening anything. */}
          {stream.intersections.length > 0 && (
            <div className="material enter-fade fine absolute bottom-6 left-1/2 z-[500] flex -translate-x-1/2 flex-col items-stretch gap-1 rounded-xl border border-line px-3 py-2 text-ink-2 shadow-raised">
              <Legend
                color="var(--color-online)"
                label="Online"
                count={onlineIntersections.length}
                active={statusFilter === "online"}
                onClick={() =>
                  setStatusFilter((f) => (f === "online" ? null : "online"))
                }
              />
              <Legend
                color="var(--color-offline)"
                label="Offline"
                count={offlineIntersections.length}
                active={statusFilter === "offline"}
                onClick={() =>
                  setStatusFilter((f) => (f === "offline" ? null : "offline"))
                }
              />
              {/* Transient boot state: without its own row these pins count
                  in neither bucket and the legend total comes up short. */}
              {stream.intersections.some(
                (i) => i.connection === "starting",
              ) && (
                <Legend
                  color="var(--color-ink-3)"
                  label="Starting"
                  count={
                    stream.intersections.filter(
                      (i) => i.connection === "starting",
                    ).length
                  }
                />
              )}
              <div className="pointer-events-none mt-1 border-t border-line pt-1.5 text-ink-3">
                Click a signal for detail
              </div>
            </div>
          )}

          {statusFilter && (
            <div className="material scroll-thin enter-fade absolute bottom-24 left-1/2 z-[500] max-h-[240px] w-[240px] -translate-x-1/2 overflow-y-auto rounded-xl border border-line p-3 text-xs text-ink-2 shadow-overlay">
              <div className="mb-2 flex items-center justify-between">
                <span className="section-label text-ink">
                  {statusFilter === "online" ? "Online" : "Offline"} (
                  {statusFilter === "online"
                    ? onlineIntersections.length
                    : offlineIntersections.length}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => setStatusFilter(null)}
                  className="-mr-1 rounded px-1 leading-none text-ink-3 transition-colors hover:text-ink"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <div className="space-y-1">
                {(statusFilter === "online"
                  ? onlineIntersections
                  : offlineIntersections
                ).map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => {
                      setEditor(null);
                      setSelected(i.id);
                      setStatusFilter(null);
                    }}
                    className="block w-full truncate rounded-md px-1.5 py-1 text-left transition-colors duration-100 hover:bg-panel-2 hover:text-ink"
                  >
                    {i.name}
                  </button>
                ))}
                {(statusFilter === "online"
                  ? onlineIntersections
                  : offlineIntersections
                ).length === 0 && (
                  <div className="text-ink-3">None</div>
                )}
              </div>
            </div>
          )}
        </div>

        {editor ? (
          <div className="absolute inset-y-0 right-0 z-[600] shadow-overlay sm:relative sm:shadow-none">
            <IntersectionEditor
              target={editor}
              onClose={() => {
                setPicking(false);
                setEditor(null);
              }}
              onSaved={() => {
                setPicking(false);
                setEditor(null);
              }}
              onPickLocation={() => setPicking(true)}
              picking={picking}
            />
          </div>
        ) : (
          selected && (
            <div className="absolute inset-y-0 right-0 z-[600] shadow-overlay sm:relative sm:shadow-none">
              <DetailDrawer
                stream={stream}
                id={selected}
                onClose={() => setSelected(null)}
                onEdit={() => {
                  const info = stream.intersections.find(
                    (i) => i.id === selected,
                  );
                  if (info) setEditor(draftFromInfo(info));
                }}
              />
            </div>
          )
        )}

        {corridorOpen && (
          <div className="enter-bottom absolute inset-x-0 bottom-0 z-[700] h-[420px] border-t border-line-strong shadow-overlay">
            <TimeSpaceDiagram stream={stream} onClose={() => setCorridorOpen(false)} />
          </div>
        )}

        {reportsOpen && (
          <div className="enter-bottom absolute inset-x-0 bottom-0 z-[700] h-[480px] border-t border-line-strong shadow-overlay">
            <AtspmReports stream={stream} onClose={() => setReportsOpen(false)} />
          </div>
        )}

        {confirmDelete && (
          <ConfirmDialog
            title={`Remove ${confirmDelete.name}?`}
            body="This removes it from the network and stops polling. The controller itself is not touched."
            confirmLabel="Remove"
            error={deleteError}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={runDelete}
          />
        )}
      </div>
    </div>
  );
}

function Legend({
  color,
  label,
  count,
  active,
  onClick,
}: {
  color: string;
  label: string;
  count: number;
  active?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: color }}
      />
      <span className="whitespace-nowrap">
        {label} <span className="tabular text-ink-3">({count})</span>
      </span>
    </>
  );

  if (!onClick) {
    return <div className="flex items-center gap-2">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "-mx-1.5 flex items-center gap-2 rounded-md bg-panel-2 px-1.5 py-0.5 text-ink"
          : "-mx-1.5 flex items-center gap-2 rounded-md px-1.5 py-0.5 transition-colors duration-100 hover:bg-panel-2 hover:text-ink"
      }
    >
      {content}
    </button>
  );
}
