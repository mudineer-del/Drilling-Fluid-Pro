import Link from "next/link";
import { notFound } from "next/navigation";
import { getFluidMovements, getTanksForWell, getWell } from "@/lib/queries";
import { addTank, recordFluidMovement } from "@/lib/actions-inventory";
import { requireWellAccess, can } from "@/lib/auth";

export default async function TanksPage({ params }: PageProps<"/wells/[id]/tanks">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const tanks = getTanksForWell(wellId);
  const movements = getFluidMovements(wellId);
  const totalCapacity = tanks.reduce((s, t) => s + t.capacity_bbl, 0);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Volumes</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Tanks &amp; fluid movements</h1>
        <p className="mt-1 text-sm text-slate-500">Pit/tank layout and volume setup (DFV-04), plus receiving/returning/transferring history (DFV-05).</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="app-card overflow-x-auto">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left">Tank</th>
                  <th className="px-4 py-2.5 text-left">Type</th>
                  <th className="px-4 py-2.5 text-left">Capacity (bbl)</th>
                </tr>
              </thead>
              <tbody>
                {tanks.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{t.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.type}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.capacity_bbl}</td>
                  </tr>
                ))}
                {tanks.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500">No tanks configured.</td></tr>
                )}
              </tbody>
              {tanks.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 font-semibold text-slate-700">
                    <td className="px-4 py-2.5" colSpan={2}>Total system capacity</td>
                    <td className="px-4 py-2.5">{totalCapacity} bbl</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {can(user, "manageWells") && (
            <form action={addTank} className="app-card space-y-3 p-4">
              <input type="hidden" name="well_id" value={wellId} />
              <h2 className="text-sm font-semibold text-slate-700">Add tank</h2>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name" name="name" placeholder="Active Pit 3" />
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                  <select name="type" className="app-input px-2.5 py-2">
                    <option>Active</option>
                    <option>Reserve</option>
                    <option>Slug</option>
                    <option>Trip</option>
                  </select>
                </div>
                <Field label="Capacity (bbl)" name="capacity_bbl" type="number" step="1" />
              </div>
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Add tank</button>
            </form>
          )}
        </div>

        <div className="space-y-4">
          <div className="app-card overflow-x-auto">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 text-left">Date</th>
                  <th className="px-3 py-2.5 text-left">Type</th>
                  <th className="px-3 py-2.5 text-left">From</th>
                  <th className="px-3 py-2.5 text-left">To</th>
                  <th className="px-3 py-2.5 text-left">Vol (bbl)</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 text-slate-600">{m.movement_date}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{m.type}</td>
                    <td className="px-3 py-2.5 text-slate-600">{m.from_location ?? "—"}</td>
                    <td className="px-3 py-2.5 text-slate-600">{m.to_location ?? "—"}</td>
                    <td className="px-3 py-2.5 text-slate-600">{m.volume_bbl}</td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">No fluid movements logged.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {can(user, "manageInventory") && (
            <form action={recordFluidMovement} className="app-card space-y-3 p-4">
              <input type="hidden" name="well_id" value={wellId} />
              <h2 className="text-sm font-semibold text-slate-700">Log fluid movement</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                  <select name="type" className="app-input px-2.5 py-2">
                    <option>Received</option>
                    <option>Returned</option>
                    <option>Transferred</option>
                  </select>
                </div>
                <Field label="Date" name="movement_date" type="date" />
                <Field label="From" name="from_location" placeholder="Main Warehouse" />
                <Field label="To" name="to_location" placeholder="Active Pits" />
                <Field label="Volume (bbl)" name="volume_bbl" type="number" step="1" />
                <Field label="Remarks" name="remarks" />
              </div>
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Log movement</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, name, type = "text", step, placeholder }: { label: string; name: string; type?: string; step?: string; placeholder?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type={type} name={name} step={step} placeholder={placeholder} className="app-input px-2.5 py-2" />
    </div>
  );
}
