import Link from "next/link";
import { notFound } from "next/navigation";
import { getReportsForWell, getWell } from "@/lib/queries";
import { TrendChart } from "@/components/TrendChart";
import { requirePermission, requireWellAccess } from "@/lib/auth";

export default async function WellHydraulicsPage({ params }: PageProps<"/wells/[id]/hydraulics">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  await requirePermission("viewHydraulicsProgram");
  await requireWellAccess(wellId);

  const reports = getReportsForWell(wellId);
  const chartData = reports.map((r) => ({
    date: r.report_date.slice(5),
    ecd_ppg: r.ecd_ppg ?? 0,
    pipe_pressure_loss_psi: r.pipe_pressure_loss_psi ?? 0,
    bit_pressure_loss_psi: r.bit_pressure_loss_psi ?? 0,
    annular_pressure_loss_psi: r.annular_pressure_loss_psi ?? 0,
    flow_rate_gpm: r.flow_rate_gpm ?? 0,
    calculated_pump_flow_gpm: r.calculated_pump_flow_gpm ?? 0,
    standpipe_pressure_psi: r.standpipe_pressure_psi ?? 0,
    calculated_system_pressure_psi: r.calculated_system_pressure_psi ?? 0,
    hydraulic_horsepower_bit: r.hydraulic_horsepower_bit ?? 0,
    surface_loss_diagnostic_psi: r.surface_loss_diagnostic_psi ?? 0,
  }));

  const hasHydraulicsData = reports.some((r) => r.ecd_ppg != null);

  return (
    <div className="space-y-7">
      <div>
        <Link href={`/wells/${well.id}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Management · Hydraulics program</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Hydraulics history · {well.name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Trended results from the hydraulics suite (TCA-05 full) captured on each daily report — ECD, pressure-loss
          breakdown, pump performance, and the standpipe-pressure diagnostic.
        </p>
      </div>

      {!hasHydraulicsData ? (
        <div className="app-card border-dashed p-12 text-center">
          <div className="text-2xl text-slate-400">◌</div>
          <div className="mt-2 font-semibold text-slate-800">No hydraulics data yet</div>
          <p className="mt-1 text-sm text-slate-500">
            Hydraulics results appear here once daily reports with the Hydraulics &amp; Pump Data section are submitted.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TrendChart
            data={chartData}
            series={[{ key: "ecd_ppg", label: "ECD" }]}
            yLabel="Equivalent circulating density"
            unit="ppg"
          />
          <TrendChart
            data={chartData}
            series={[
              { key: "pipe_pressure_loss_psi", label: "Drill string" },
              { key: "bit_pressure_loss_psi", label: "Bit" },
              { key: "annular_pressure_loss_psi", label: "Annulus" },
            ]}
            yLabel="Pressure-loss breakdown"
            unit="psi"
          />
          <TrendChart
            data={chartData}
            series={[
              { key: "flow_rate_gpm", label: "Measured" },
              { key: "calculated_pump_flow_gpm", label: "Calculated (pump specs)" },
            ]}
            yLabel="Flow rate — measured vs. calculated"
            unit="gpm"
          />
          <TrendChart
            data={chartData}
            series={[
              { key: "standpipe_pressure_psi", label: "Measured SPP" },
              { key: "calculated_system_pressure_psi", label: "Calculated system pressure" },
            ]}
            yLabel="Standpipe pressure — measured vs. calculated"
            unit="psi"
          />
          <TrendChart
            data={chartData}
            series={[{ key: "hydraulic_horsepower_bit", label: "HHP at bit" }]}
            yLabel="Hydraulic horsepower at bit"
            unit="HHP"
          />
          <TrendChart
            data={chartData}
            series={[{ key: "surface_loss_diagnostic_psi", label: "Surface loss + residual" }]}
            yLabel="Surface-loss diagnostic (watch for drift)"
            unit="psi"
          />
        </div>
      )}
    </div>
  );
}
