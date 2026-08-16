import Link from "next/link";
import { createWell } from "@/lib/actions";

export default function NewWellPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/" className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to well register</Link>
        <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Well setup</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Add a new well</h1>
        <p className="mt-1 text-sm text-slate-500">Create the operational record used for daily fluid reporting.</p>
      </div>
      <form action={createWell} className="app-card space-y-5 p-5 sm:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Well Name" name="name" required />
        <Field label="Field" name="field" />
        <Field label="Rig" name="rig" />
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
          <select
            name="status"
            defaultValue="Active"
            className="app-input px-3 py-2.5"
          >
            <option>Active</option>
            <option>Suspended</option>
            <option>Completed</option>
          </select>
        </div>
        <Field label="Spud Date" name="spud_date" type="date" />
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
        <Link href="/" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</Link>
        <button
          type="submit"
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Create well
        </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      <input
        type={type}
        name={name}
        required={required}
        className="app-input px-3 py-2.5"
      />
    </div>
  );
}
