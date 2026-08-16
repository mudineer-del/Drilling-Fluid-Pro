import { getInventory, getInventoryTransactions, getProducts } from "@/lib/queries";
import { receiveInventory, setReorderPoint } from "@/lib/actions-inventory";
import { getCurrentUser, can } from "@/lib/auth";

export default async function InventoryPage() {
  const inventory = getInventory();
  const transactions = getInventoryTransactions(30);
  const products = getProducts();
  const user = await getCurrentUser();
  const editable = can(user, "manageInventory");

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Materials control</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Warehouse &amp; inventory</h1>
        <p className="mt-1 text-sm text-slate-500">
          Stock levels, reorder points, and consumption forecasting (RA-04). Stock is issued automatically when
          products are used on a daily report.
        </p>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left">Product</th>
              <th className="px-4 py-3 text-left">On hand</th>
              <th className="px-4 py-3 text-left">Reorder point</th>
              <th className="px-4 py-3 text-left">Location</th>
              <th className="px-4 py-3 text-left">Status</th>
              {editable && <th className="px-4 py-3 text-left">Update reorder point</th>}
            </tr>
          </thead>
          <tbody>
            {inventory.map((i) => {
              const low = i.qty_on_hand <= i.reorder_point;
              return (
                <tr key={i.product_id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{i.product_name}</td>
                  <td className="px-4 py-3 text-slate-600">{i.qty_on_hand} {i.unit}s</td>
                  <td className="px-4 py-3 text-slate-600">{i.reorder_point} {i.unit}s</td>
                  <td className="px-4 py-3 text-slate-600">{i.warehouse_location ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${low ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
                      {low ? "Low stock" : "OK"}
                    </span>
                  </td>
                  {editable && (
                    <td className="px-4 py-3">
                      <form action={setReorderPoint} className="flex gap-2">
                        <input type="hidden" name="product_id" value={i.product_id} />
                        <input type="number" name="reorder_point" defaultValue={i.reorder_point} className="app-input w-24 px-2 py-1.5" />
                        <button type="submit" className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Save</button>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editable && (
        <div className="max-w-xl">
          <h2 className="text-base font-bold text-slate-900">Receive stock</h2>
          <form action={receiveInventory} className="app-card mt-2 grid grid-cols-2 gap-3 p-5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Product</label>
              <select name="product_id" className="app-input px-2.5 py-2">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Quantity received</label>
              <input type="number" step="0.01" name="qty" className="app-input px-2.5 py-2" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
              <input type="date" name="txn_date" defaultValue={new Date().toISOString().slice(0, 10)} className="app-input px-2.5 py-2" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
              <input type="text" name="remarks" className="app-input px-2.5 py-2" />
            </div>
            <div className="col-span-2">
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                Record receipt
              </button>
            </div>
          </form>
        </div>
      )}

      <div>
        <h2 className="text-base font-bold text-slate-900">Recent transactions</h2>
        <div className="app-card mt-2 overflow-x-auto">
          <table className="data-table min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left">Date</th>
                <th className="px-4 py-2.5 text-left">Product</th>
                <th className="px-4 py-2.5 text-left">Type</th>
                <th className="px-4 py-2.5 text-left">Qty</th>
                <th className="px-4 py-2.5 text-left">Well</th>
                <th className="px-4 py-2.5 text-left">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5 text-slate-600">{t.txn_date}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{t.product_name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{t.type}</td>
                  <td className="px-4 py-2.5 text-slate-600">{t.qty}</td>
                  <td className="px-4 py-2.5 text-slate-600">{t.well_name ?? "—"}</td>
                  <td className="px-4 py-2.5 text-slate-600">{t.remarks ?? "—"}</td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No transactions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
