"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WellDocumentUpload({ wellId }: { wellId: number }) {
  const router = useRouter();
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docType, setDocType] = useState<"Master Log" | "Well Program">("Master Log");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uploading = progress !== null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setProgress({ loaded: 0, total: file.size });

    const fd = new FormData();
    fd.append("doc_type", docType);
    fd.append("title", title);
    fd.append("file", file);

    // XMLHttpRequest, not fetch: fetch() (what Server Actions use
    // internally) has no upload-progress API. xhr.upload.onprogress does,
    // which is the whole reason this hits a Route Handler instead of a
    // Server Action — see app/api/wells/[id]/documents/route.ts.
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", `/api/wells/${wellId}/documents`);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) setProgress({ loaded: evt.loaded, total: evt.total });
    };
    xhr.onload = () => {
      xhrRef.current = null;
      setProgress(null);
      if (xhr.status === 200) {
        setTitle("");
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        router.refresh();
      } else {
        try {
          const body = JSON.parse(xhr.responseText) as { error?: string };
          setError(body.error ?? `Upload failed (${xhr.status}).`);
        } catch {
          setError(`Upload failed (${xhr.status}).`);
        }
      }
    };
    xhr.onerror = () => {
      xhrRef.current = null;
      setProgress(null);
      setError("Upload failed — network error.");
    };
    xhr.onabort = () => {
      xhrRef.current = null;
      setProgress(null);
    };
    xhr.send(fd);
  }

  function handleCancel() {
    xhrRef.current?.abort();
  }

  const pct = progress ? Math.round((progress.loaded / Math.max(progress.total, 1)) * 100) : 0;

  return (
    <form onSubmit={handleSubmit} className="app-card flex flex-wrap items-end gap-2 p-3">
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value as "Master Log" | "Well Program")}
          disabled={uploading}
          className="app-input px-2 py-1.5 text-sm"
        >
          <option value="Master Log">Master Log</option>
          <option value="Well Program">Well Program</option>
        </select>
      </div>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title (optional)"
        disabled={uploading}
        className="app-input flex-1 px-2 py-1.5 text-sm"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        disabled={uploading}
        className="text-sm"
      />
      {!uploading ? (
        <button
          type="submit"
          disabled={!file}
          className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          Upload PDF
        </button>
      ) : (
        <button
          type="button"
          onClick={handleCancel}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
      )}

      {uploading && (
        <div className="w-full">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-blue-600 transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Uploading… {formatMb(progress.loaded)} / {formatMb(progress.total)} ({pct}%)
          </p>
        </div>
      )}
      {error && <p className="w-full text-xs text-red-700">{error}</p>}
    </form>
  );
}
