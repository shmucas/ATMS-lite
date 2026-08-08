import { useEffect, useState } from "react";
import { intersectionsApi, type ProbeResult } from "../lib/intersections";
import type { DeviceType, IntersectionInfo, Movement } from "../types";
import { MovementsPanel } from "./MovementsPanel";
import {
  Button,
  CloseButton,
  ConfirmDialog,
  Notice,
  PanelHeader,
  Tabs,
} from "./ui";

const DEVICE_LABEL: Record<DeviceType, string> = {
  maxtime: "Q-Free MaxTime (NTCIP/SNMP)",
  econolite: "Econolite",
  siemens: "Siemens",
};

type Tab = "details" | "movements";

const TABS = [
  { id: "details", label: "Details" },
  { id: "movements", label: "Movements" },
] as const satisfies readonly { id: Tab; label: string }[];

export interface EditorTarget {
  mode: "create" | "edit";
  id?: string;
  name: string;
  host: string;
  port: number;
  device_type: DeviceType;
  lat: number | null;
  lon: number | null;
  movements?: Movement[];
}

export function IntersectionEditor(props: {
  target: EditorTarget;
  onClose: () => void;
  onSaved: () => void;
  onPickLocation: () => void;
  picking?: boolean;
}) {
  const { target, onClose, onSaved, onPickLocation, picking } = props;
  const [tab, setTab] = useState<Tab>("details");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [name, setName] = useState(target.name);
  const [host, setHost] = useState(target.host);
  const [port, setPort] = useState(String(target.port || 161));
  const [deviceType, setDeviceType] = useState<DeviceType>(target.device_type);
  const [lat, setLat] = useState(target.lat);
  const [lon, setLon] = useState(target.lon);
  const [readCommunity, setReadCommunity] = useState("");
  const [writeCommunity, setWriteCommunity] = useState("");
  const [supported, setSupported] = useState<DeviceType[]>(["maxtime"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [movementsDraft, setMovementsDraft] = useState<Movement[]>(
    target.movements ?? [],
  );

  useEffect(() => {
    intersectionsApi
      .deviceTypes()
      .then((d) => setSupported(d.supported))
      .catch(() => undefined);
  }, []);

  // Picking a location on the map updates target.lat/lon without remounting
  // the editor, so sync it here instead of via the initial useState above.
  useEffect(() => {
    setLat(target.lat);
    setLon(target.lon);
  }, [target.lat, target.lon]);

  const testConnection = async () => {
    if (!host.trim()) {
      setProbeResult({ ok: false, error: "Enter a host/IP first." });
      return;
    }
    setProbing(true);
    setProbeResult(null);
    try {
      const result = await intersectionsApi.probe({
        host: host.trim(),
        port: Number(port) || 161,
        ...(readCommunity.trim()
          ? { read_community: readCommunity.trim() }
          : {}),
      });
      setProbeResult(result);
    } catch (e) {
      setProbeResult({
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setProbing(false);
    }
  };

  const save = async () => {
    if (!name.trim() || !host.trim()) {
      setError("Name and host/IP are required.");
      return;
    }
    setBusy(true);
    setError(null);
    const draft = {
      name: name.trim(),
      host: host.trim(),
      port: Number(port) || 161,
      device_type: deviceType,
      lat,
      lon,
      movements: movementsDraft,
      ...(readCommunity.trim() ? { read_community: readCommunity.trim() } : {}),
      ...(writeCommunity.trim()
        ? { write_community: writeCommunity.trim() }
        : {}),
    };
    try {
      if (target.mode === "create") {
        await intersectionsApi.create(draft);
      } else {
        await intersectionsApi.update(target.id!, draft);
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (target.mode !== "edit" || !target.id) return;
    setConfirmRemove(false);
    setBusy(true);
    setError(null);
    try {
      await intersectionsApi.remove(target.id);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <aside className="enter-right flex h-full w-full flex-col border-l border-line bg-panel sm:w-[380px]">
      <PanelHeader
        title={
          target.mode === "create" ? "Create intersection" : "Edit intersection"
        }
        actions={<CloseButton onClick={onClose} />}
      />

      <Tabs tabs={TABS} value={tab} onChange={setTab} className="pt-1" />

      <div className="scroll-thin flex-1 space-y-4 overflow-y-auto p-4">
        {tab === "movements" ? (
          <MovementsPanel
            info={{
              id: target.id ?? "",
              name: name.trim() || "New intersection",
              lat,
              lon,
              connection: "disconnected",
              static: null,
            }}
            draft={movementsDraft}
            onChangeDraft={setMovementsDraft}
            onSave={save}
            onDiscard={() => setMovementsDraft(target.movements ?? [])}
            dirty={
              JSON.stringify(movementsDraft) !==
              JSON.stringify(target.movements ?? [])
            }
            saving={busy}
            error={error}
          />
        ) : (
          <>
            <Field label="Name">
              <input
                className="input w-full"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Main St & 3rd Ave"
              />
            </Field>

            <Field label="Location">
              {picking ? (
                <div className="text-xs text-accent">
                  Drag the pin on the map to position it, then confirm.
                </div>
              ) : (
                <div className="space-y-2">
                  {lat != null && lon != null && (
                    <div className="flex items-center justify-between text-xs text-ink-2">
                      <span className="tabular">
                        {lat.toFixed(5)}, {lon.toFixed(5)}
                      </span>
                      <button
                        type="button"
                        className="font-semibold text-accent hover:underline"
                        onClick={() => {
                          setLat(null);
                          setLon(null);
                        }}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  <Button onClick={onPickLocation} className="w-full">
                    {lat != null && lon != null
                      ? "Re-pin on map"
                      : "Pin on map"}
                  </Button>
                  {lat == null && lon == null && (
                    <div className="text-xs text-ink-3">
                      Not pinned. Pin on the map, or leave unpinned to add it
                      off-map for now.
                    </div>
                  )}
                </div>
              )}
            </Field>

            <Field label="IP address / host">
              <input
                className="input w-full"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="10.42.0.2"
              />
            </Field>

            <Field label="Port">
              <input
                className="input w-full"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="161"
                inputMode="numeric"
              />
            </Field>

            <Field label="Device API">
              <select
                className="input w-full"
                value={deviceType}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith("docker:")) {
                    const n = v.slice("docker:".length);
                    setHost(`emulator-${n}`);
                    setPort("161");
                    setDeviceType("maxtime");
                    return;
                  }
                  setDeviceType(v as DeviceType);
                }}
              >
                {(["maxtime", "econolite", "siemens"] as DeviceType[]).map(
                  (dt) => {
                    const enabled = supported.includes(dt);
                    return (
                      <option key={dt} value={dt} disabled={!enabled}>
                        {DEVICE_LABEL[dt]}
                        {enabled ? "" : " (coming soon)"}
                      </option>
                    );
                  },
                )}
                <optgroup label="Docker emulator (autofills host/port)">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={`docker:${n}`}>
                      docker-emulator-{n}
                    </option>
                  ))}
                </optgroup>
              </select>
            </Field>

            <Field label="SNMP communities (optional)">
              <div className="space-y-2">
                <input
                  className="input w-full"
                  value={readCommunity}
                  onChange={(e) => setReadCommunity(e.target.value)}
                  placeholder="Read community (blank = server default)"
                  autoComplete="off"
                />
                <input
                  className="input w-full"
                  type="password"
                  value={writeCommunity}
                  onChange={(e) => setWriteCommunity(e.target.value)}
                  placeholder="Write community (blank = server default)"
                  autoComplete="new-password"
                />
                <div className="fine text-ink-3">
                  Stored server-side outside the committed config. Blank keeps
                  the current value.
                </div>
              </div>
            </Field>

            <div className="rounded-lg border border-line bg-panel-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-ink-2">
                  Check the device answers SNMP before saving.
                </div>
                <Button
                  className="shrink-0"
                  disabled={probing || !host.trim()}
                  onClick={testConnection}
                >
                  {probing ? "Testing..." : "Test connection"}
                </Button>
              </div>
              {probeResult && (
                <div
                  className={
                    probeResult.ok
                      ? "mt-2 rounded-md border border-online/30 bg-online/10 px-3 py-2 text-xs text-online"
                      : "mt-2 rounded-md border border-offline/30 bg-offline/10 px-3 py-2 text-xs text-offline"
                  }
                >
                  {probeResult.ok
                    ? `Connected: ${probeResult.sys_descr || "device answered"}`
                    : `No response: ${probeResult.error}`}
                </div>
              )}
            </div>

            {error && <Notice>{error}</Notice>}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line bg-panel p-3">
        {target.mode === "edit" ? (
          <Button
            size="md"
            variant="ghost"
            className="text-offline hover:bg-offline/10 hover:text-offline"
            disabled={busy}
            onClick={() => setConfirmRemove(true)}
          >
            Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button size="md" variant="primary" disabled={busy} onClick={save}>
            {target.mode === "create" ? "Create" : "Save"}
          </Button>
        </div>
      </div>

      {confirmRemove && (
        <ConfirmDialog
          title={`Remove ${name || "this intersection"}?`}
          body="This removes it from the network and stops polling. The controller itself is not touched."
          confirmLabel="Remove"
          onCancel={() => setConfirmRemove(false)}
          onConfirm={remove}
        />
      )}
    </aside>
  );
}

function Field(props: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="section-label block">{props.label}</span>
      {props.children}
    </label>
  );
}

export function draftFromInfo(info: IntersectionInfo): EditorTarget {
  return {
    mode: "edit",
    id: info.id,
    name: info.name,
    host: info.host ?? "",
    port: info.port ?? 161,
    device_type: info.device_type ?? "maxtime",
    lat: info.lat,
    lon: info.lon,
    movements: info.movements ?? [],
  };
}
