import Link from "next/link";
import { notFound } from "next/navigation";
import { getMsdsForProduct, getProduct } from "@/lib/queries";
import { addMsdsDocument } from "@/lib/actions-inventory";
import { getCurrentUser, can } from "@/lib/auth";

export default async function ProductDetailPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const product = getProduct(Number(id));
  if (!product) notFound();

  const docs = getMsdsForProduct(product.id);
  const user = await getCurrentUser();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/products" className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to product master</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Materials control</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{product.name}</h1>
        <p className="mt-1 text-sm text-slate-500">{product.category} · {product.unit_weight_lb} lb/{product.unit} · PKR {product.unit_price}/{product.unit}</p>
      </div>

      <div className="app-card p-5">
        <h2 className="text-sm font-bold text-slate-900">Safety data sheets (RA-05 / AS-05)</h2>
        <ul className="mt-2 divide-y divide-slate-100">
          {docs.map((d) => (
            <li key={d.id} className="py-2">
              <a href={d.url} target="_blank" rel="noreferrer" className="text-sm text-blue-700 hover:underline">{d.title}</a>
              <span className="ml-2 text-xs text-slate-400">{d.uploaded_at}</span>
            </li>
          ))}
          {docs.length === 0 && <p className="py-4 text-sm text-slate-500">No MSDS linked yet.</p>}
        </ul>

        {can(user, "manageProducts") && (
          <form action={addMsdsDocument} className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <input type="hidden" name="product_id" value={product.id} />
            <input name="title" placeholder="Document title" className="app-input flex-1 px-2.5 py-2 text-sm" />
            <input name="url" type="url" placeholder="https://…" className="app-input flex-1 px-2.5 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Link MSDS</button>
          </form>
        )}
      </div>
    </div>
  );
}
