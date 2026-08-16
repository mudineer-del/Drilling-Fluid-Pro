import Link from "next/link";
import { notFound } from "next/navigation";
import { format, addDays } from "date-fns";
import { getLatestReportBefore, getWell } from "@/lib/queries";
import { OfflineQuickEntry } from "@/components/OfflineQuickEntry";
import { InstallPrompt } from "@/components/InstallPrompt";
import { requireWellAccess } from "@/lib/auth";

export default async function QuickEntryPage({ params }: PageProps<"/wells/[id]/quick-entry">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  await requireWellAccess(wellId);

  const previous = getLatestReportBefore(wellId);
  const defaultDate = previous
    ? format(addDays(new Date(previous.report_date), 1), "yyyy-MM-dd")
    : format(new Date(), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Rig-site capture</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Quick entry</h1>
          <p className="mt-1 text-sm text-slate-500">
            A reduced field set for fast rig-site capture under limited connectivity. For the full daily report
            form, use <Link href={`/wells/${wellId}/reports/new`} className="text-blue-700 hover:underline">New Daily Report</Link> from
            the office.
          </p>
        </div>
        <InstallPrompt />
      </div>

      <OfflineQuickEntry wellId={wellId} defaultDate={defaultDate} />
    </div>
  );
}
