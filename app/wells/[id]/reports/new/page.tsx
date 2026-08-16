import { notFound } from "next/navigation";
import Link from "next/link";
import { addDays, format } from "date-fns";
import {
  getLatestReportBefore,
  getProducts,
  getProductUsageForReport,
  getTanksForWell,
  getTubulars,
  getWell,
} from "@/lib/queries";
import { DailyReportForm } from "@/components/DailyReportForm";
import { requireWellAccess } from "@/lib/auth";

export default async function NewDailyReportPage({
  params,
  searchParams,
}: PageProps<"/wells/[id]/reports/new">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  await requireWellAccess(wellId);

  const sp = await searchParams;
  const copy = sp.copy === "1";

  const products = getProducts();
  const tanks = getTanksForWell(wellId);
  const tubulars = getTubulars();
  const previous = getLatestReportBefore(wellId);
  const defaultDate = previous
    ? format(addDays(new Date(previous.report_date), 1), "yyyy-MM-dd")
    : format(new Date(), "yyyy-MM-dd");

  const prefill = copy ? previous : undefined;
  const prefillUsage = prefill ? getProductUsageForReport(prefill.id) : [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href={`/wells/${well.id}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Daily reporting</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">New fluid report · {well.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {previous ? `Previous report: ${previous.report_date}` : "No prior reports for this well."}
          </p>
        </div>
        {previous && !copy && (
          <Link
            href={`/wells/${wellId}/reports/new?copy=1`}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
          >
            Copy from previous day
          </Link>
        )}
        {copy && (
          <Link
            href={`/wells/${wellId}/reports/new`}
            className="text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            Clear prefill
          </Link>
        )}
      </div>

      <DailyReportForm
        wellId={wellId}
        defaultDate={defaultDate}
        prefill={prefill}
        prefillUsage={prefillUsage}
        products={products}
        tanks={tanks}
        tubulars={tubulars}
      />
    </div>
  );
}
