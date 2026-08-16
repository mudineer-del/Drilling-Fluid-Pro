import { createProduct } from "@/lib/actions";
import { getProducts } from "@/lib/queries";
import Link from "next/link";

export default async function ProductsPage() {
  const products = getProducts();

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Materials control</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Product master</h1>
          <p className="mt-1 text-sm text-slate-500">Chemical catalog and unit pricing used in daily reports.</p>
        </div>
        <Link href="/" className="text-sm font-semibold text-blue-700 hover:text-blue-800">← Back to overview</Link>
      </div>

      <div className="app-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div><h2 className="font-bold text-slate-900">Catalog items</h2><p className="text-xs text-slate-500">{products.length} products available for reporting</p></div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Active catalog</span>
        </div>
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-5 py-3.5 text-left">Product</th>
              <th className="px-5 py-3.5 text-left">Category</th>
              <th className="px-5 py-3.5 text-left">Unit</th>
              <th className="px-5 py-3.5 text-left">Weight / unit</th>
              <th className="px-5 py-3.5 text-left">Unit price</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-4 font-semibold text-slate-900">
                  <Link href={`/products/${p.id}`} className="hover:text-blue-700 hover:underline">{p.name}</Link>
                </td>
                <td className="px-5 py-4 text-slate-600">{p.category ?? "—"}</td>
                <td className="px-5 py-4 text-slate-600">{p.unit}</td>
                <td className="px-5 py-4 text-slate-600">{p.unit_weight_lb} lb</td>
                <td className="px-5 py-4 font-medium text-slate-800">PKR {p.unit_price.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="max-w-lg">
        <h2 className="text-base font-bold text-slate-900">Add product</h2>
        <p className="mb-3 mt-1 text-sm text-slate-500">New products become available when recording daily chemical usage.</p>
        <form
          action={createProduct}
          className="app-card space-y-4 p-5"
        >
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Name" name="name" required />
            <TextField label="Category" name="category" />
            <TextField label="Unit" name="unit" defaultValue="sack" />
            <TextField label="Weight per Unit (lb)" name="unit_weight_lb" type="number" defaultValue="100" />
            <TextField label="Unit Price (PKR)" name="unit_price" type="number" step="0.01" />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Add Product
          </button>
        </form>
      </div>
    </div>
  );
}

function TextField({
  label,
  name,
  type = "text",
  step,
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  step?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type={type}
        name={name}
        step={step}
        defaultValue={defaultValue}
        required={required}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}
