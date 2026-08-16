"use client";

import { useEffect, useRef, useState } from "react";
import { createDailyReportQuick } from "@/lib/actions";

const QUEUE_KEY = "fluidops_offline_queue";

type QueuedRecord = Record<string, string> & { __queuedAt: string };

function readQueue(): QueuedRecord[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedRecord[]) {
  window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

function formDataToRecord(fd: FormData): QueuedRecord {
  const record: QueuedRecord = { __queuedAt: new Date().toISOString() };
  fd.forEach((value, key) => {
    record[key] = String(value);
  });
  return record;
}

function recordToFormData(record: QueuedRecord): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(record)) {
    if (key === "__queuedAt") continue;
    fd.set(key, value);
  }
  return fd;
}

export function OfflineQuickEntry({ wellId, defaultDate }: { wellId: number; defaultDate: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [forceOffline, setForceOffline] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [status, setStatus] = useState<"idle" | "saving" | "queued" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setQueueCount(readQueue().length);
    const handleOnline = () => void flushQueue();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function flushQueue() {
    let queue = readQueue();
    while (queue.length > 0) {
      const [next, ...rest] = queue;
      try {
        const result = await createDailyReportQuick(recordToFormData(next));
        if (!result.ok) {
          // Validation failure — this record can never succeed as-is. Drop it
          // rather than retry it forever, and surface why.
          setMessage(`A queued entry from ${new Date(next.__queuedAt).toLocaleString()} was rejected: ${result.error}`);
          setStatus("error");
        }
        queue = rest;
        writeQueue(queue);
        setQueueCount(queue.length);
      } catch {
        break; // network failure — leave remaining items queued, stop to preserve order
      }
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!formRef.current) return;
    const fd = new FormData(formRef.current);
    const isOffline = forceOffline || (typeof navigator !== "undefined" && !navigator.onLine);

    if (isOffline) {
      const queue = readQueue();
      queue.push(formDataToRecord(fd));
      writeQueue(queue);
      setQueueCount(queue.length);
      setStatus("queued");
      setMessage("No connection — saved to this device. It will sync automatically once you're back online.");
      formRef.current.reset();
      return;
    }

    setStatus("saving");
    try {
      const result = await createDailyReportQuick(fd);
      if (result.ok) {
        setStatus("saved");
        setMessage("Report submitted and saved to the server.");
        formRef.current.reset();
      } else {
        // Validation failure — show inline, do not queue for retry.
        setStatus("error");
        setMessage(result.error);
      }
    } catch {
      const queue = readQueue();
      queue.push(formDataToRecord(fd));
      writeQueue(queue);
      setQueueCount(queue.length);
      setStatus("queued");
      setMessage("Couldn't reach the server — saved to this device instead. Will retry automatically.");
      formRef.current.reset();
    }
  }

  return (
    <div className="space-y-4">
      <div className="app-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="text-sm">
          <span className="font-semibold text-slate-800">Offline rig-site capture (AS-02)</span>
          <p className="text-xs text-slate-500">Works with intermittent connectivity — entries queue locally and auto-sync when back online.</p>
        </div>
        <div className="flex items-center gap-3">
          {queueCount > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
              {queueCount} pending sync
            </span>
          )}
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <input type="checkbox" checked={forceOffline} onChange={(e) => setForceOffline(e.target.checked)} />
            Simulate offline (demo)
          </label>
        </div>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="app-card grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
        <input type="hidden" name="well_id" value={wellId} />
        <Field label="Report date" name="report_date" type="date" defaultValue={defaultDate} />
        <Field label="Depth MD (ft)" name="depth_md" type="number" step="1" />
        <Field label="Mud weight (ppg)" name="mud_weight_ppg" type="number" step="0.01" />
        <Field label="PV (cP)" name="pv_cp" type="number" step="0.1" />
        <Field label="YP (lb/100ft²)" name="yp_lb100ft2" type="number" step="0.1" />
        <Field label="API filtrate (ml)" name="api_filtrate_ml" type="number" step="0.1" />
        <Field label="pH" name="ph" type="number" step="0.1" />
        <Field label="Retort water (%)" name="retort_water_pct" type="number" step="0.1" />
        <Field label="Retort oil (%)" name="retort_oil_pct" type="number" step="0.1" />
        <Field label="Sand (%)" name="sand_pct" type="number" step="0.1" />
        <Field label="Active volume (bbl)" name="active_vol_bbl" type="number" step="1" />
        <div className="col-span-2 sm:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
          <input name="remarks" className="app-input px-2.5 py-2" />
        </div>
        <div className="col-span-2 flex items-center gap-3 sm:col-span-3">
          <button type="submit" disabled={status === "saving"} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
            {status === "saving" ? "Saving…" : "Save entry"}
          </button>
          {message && (
            <span className={`text-xs ${status === "error" ? "text-red-700" : status === "queued" ? "text-amber-700" : "text-emerald-700"}`}>
              {message}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

function Field({ label, name, type = "text", step, defaultValue }: { label: string; name: string; type?: string; step?: string; defaultValue?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type={type} name={name} step={step} defaultValue={defaultValue} className="app-input px-2.5 py-2" />
    </div>
  );
}
