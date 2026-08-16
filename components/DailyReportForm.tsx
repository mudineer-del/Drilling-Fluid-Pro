"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { createDailyReport, ReportFormState } from "@/lib/actions";
import { ProductUsageRows } from "@/components/ProductUsageRows";
import { RheologyPreview } from "@/components/RheologyPreview";
import { HydraulicsPreview } from "@/components/HydraulicsPreview";
import type { DailyReport, Product, ProductUsage, Tank, Tubular } from "@/lib/queries";
import type { RheologyResult } from "@/lib/rheology";

const initialState: ReportFormState = {};

export function DailyReportForm({
  wellId,
  defaultDate,
  prefill,
  prefillUsage,
  products,
  tanks,
  tubulars,
}: {
  wellId: number;
  defaultDate: string;
  prefill?: DailyReport;
  prefillUsage: ProductUsage[];
  products: Product[];
  tanks: Tank[];
  tubulars: Tubular[];
}) {
  const [state, formAction] = useActionState(createDailyReport, initialState);
  const [mudSystem, setMudSystem] = useState<"WBM" | "OBM" | "SBM">((prefill?.mud_system as "WBM" | "OBM" | "SBM") ?? "WBM");

  // Lifted so the live HydraulicsPreview can read them — everything else in
  // this form stays uncontrolled (defaultValue only).
  const [mudWeightPpg, setMudWeightPpg] = useState(prefill?.mud_weight_ppg?.toString() ?? "");
  const [holeSize, setHoleSize] = useState(prefill?.hole_size?.toString() ?? "");
  const [depthMd, setDepthMd] = useState(prefill?.depth_md?.toString() ?? "");
  const [depthTvd, setDepthTvd] = useState(prefill?.depth_tvd?.toString() ?? "");
  const [manualPvCp, setManualPvCp] = useState(prefill?.pv_cp?.toString() ?? "");
  const [manualYpLb100ft2, setManualYpLb100ft2] = useState(prefill?.yp_lb100ft2?.toString() ?? "");
  const [rheologyResult, setRheologyResult] = useState<RheologyResult | null>(null);
  const [drillPipeOdIn, setDrillPipeOdIn] = useState(prefill?.drill_pipe_od_in?.toString() ?? "");
  const [drillPipeIdIn, setDrillPipeIdIn] = useState(prefill?.drill_pipe_id_in?.toString() ?? "");

  const num = (s: string) => (s === "" ? null : Number(s));
  const effectivePvCp = rheologyResult ? rheologyResult.pv : num(manualPvCp);
  const effectiveYpLb100ft2 = rheologyResult ? rheologyResult.yp : num(manualYpLb100ft2);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="well_id" value={wellId} />

      {state.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </div>
      )}

      <Section title="Well & Depth">
        <Field label="Report Date" name="report_date" type="date" defaultValue={defaultDate} required />
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Mud System</label>
          <select
            name="mud_system"
            value={mudSystem}
            onChange={(e) => setMudSystem(e.target.value as "WBM" | "OBM" | "SBM")}
            className="app-input px-2.5 py-2"
          >
            <option value="WBM">Water-Based Mud (WBM)</option>
            <option value="OBM">Oil-Based Mud (OBM)</option>
            <option value="SBM">Synthetic-Based Mud (SBM)</option>
          </select>
        </div>
        <Field label="Mud Type" name="mud_type" defaultValue={prefill?.mud_type ?? ""} />
        <ControlledNumField label="Depth MD (ft)" name="depth_md" step="1" min={0} value={depthMd} onChange={setDepthMd} />
        <ControlledNumField label="Depth TVD (ft)" name="depth_tvd" step="1" min={0} value={depthTvd} onChange={setDepthTvd} />
        <ControlledNumField label="Hole Size (in)" name="hole_size" step="0.125" min={0} value={holeSize} onChange={setHoleSize} />
      </Section>

      <div className="app-card p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Viscometer Readings (6-speed)</h2>
        <RheologyPreview
          defaults={{
            dial_600: prefill?.dial_600,
            dial_300: prefill?.dial_300,
            dial_200: prefill?.dial_200,
            dial_100: prefill?.dial_100,
            dial_6: prefill?.dial_6,
            dial_3: prefill?.dial_3,
          }}
          onResultChange={setRheologyResult}
        />
      </div>

      <div className="app-card p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Hydraulics &amp; Pump Data (TCA-05 full suite)</h2>
        <HydraulicsPreview
          mudWeightPpg={num(mudWeightPpg)}
          holeSizeIn={num(holeSize)}
          depthMdFt={num(depthMd)}
          depthTvdFt={num(depthTvd)}
          pvCp={effectivePvCp}
          ypLb100ft2={effectiveYpLb100ft2}
          drillPipeOdIn={drillPipeOdIn}
          drillPipeIdIn={drillPipeIdIn}
          onDrillPipeChange={(od, id) => {
            setDrillPipeOdIn(od);
            setDrillPipeIdIn(id);
          }}
          tubulars={tubulars}
          defaults={{
            flow_rate_gpm: prefill?.flow_rate_gpm,
            standpipe_pressure_psi: prefill?.standpipe_pressure_psi,
            bit_size_in: prefill?.bit_size_in,
            bit_type: prefill?.bit_type,
            nozzle_sizes_32nds: prefill?.nozzle_sizes_32nds,
            pump_liner_size_in: prefill?.pump_liner_size_in,
            pump_stroke_len_in: prefill?.pump_stroke_len_in,
            pump_efficiency_pct: prefill?.pump_efficiency_pct,
            pump_spm: prefill?.pump_spm,
          }}
        />
      </div>

      <Section title="Mud Properties (Lab Test Input)">
        <ControlledNumField label="Mud Weight (ppg)" name="mud_weight_ppg" step="0.01" min={0} max={30} value={mudWeightPpg} onChange={setMudWeightPpg} />
        <Field label="Funnel Viscosity (s/qt)" name="funnel_viscosity_s" type="number" step="0.1" min={0} defaultValue={prefill?.funnel_viscosity_s} />
        <ControlledNumField label="PV (cP) — fallback if no dial readings" name="pv_cp" step="0.1" min={0} value={manualPvCp} onChange={setManualPvCp} />
        <ControlledNumField label="YP (lb/100ft²) — fallback" name="yp_lb100ft2" step="0.1" min={0} value={manualYpLb100ft2} onChange={setManualYpLb100ft2} />
        <Field label="Gel 10s" name="gel_10s" type="number" step="0.1" min={0} defaultValue={prefill?.gel_10s} />
        <Field label="Gel 10m" name="gel_10m" type="number" step="0.1" min={0} defaultValue={prefill?.gel_10m} />
        <Field label="API Filtrate (ml)" name="api_filtrate_ml" type="number" step="0.1" min={0} defaultValue={prefill?.api_filtrate_ml} />
        <Field label="HTHP Filtrate (ml)" name="hthp_filtrate_ml" type="number" step="0.1" min={0} defaultValue={prefill?.hthp_filtrate_ml} />
        <Field label="HTHP Test Temp (°F)" name="hthp_temp_f" type="number" step="1" min={0} defaultValue={prefill?.hthp_temp_f} />
        <Field label="Filter Cake (32nd in)" name="cake_32in" type="number" step="0.5" min={0} defaultValue={prefill?.cake_32in} />
        <Field label="pH" name="ph" type="number" step="0.1" min={0} max={14} defaultValue={prefill?.ph} />
        <Field label="MBT (ppb)" name="mbt_ppb" type="number" step="0.1" min={0} defaultValue={prefill?.mbt_ppb} />
        <Field label="Chlorides (mg/L)" name="chlorides_mgl" type="number" step="1" min={0} defaultValue={prefill?.chlorides_mgl} />
        <Field label="Calcium (mg/L)" name="calcium_mgl" type="number" step="1" min={0} defaultValue={prefill?.calcium_mgl} />
      </Section>

      {mudSystem !== "WBM" && (
        <Section title={`${mudSystem === "OBM" ? "Oil-Based" : "Synthetic-Based"} Mud Parameters`}>
          <Field label="Electrical Stability (volts)" name="electrical_stability_v" type="number" step="1" min={0} defaultValue={prefill?.electrical_stability_v} />
          <Field label="Alkalinity, Whole Mud (Pom)" name="alkalinity_pom" type="number" step="0.1" min={0} defaultValue={prefill?.alkalinity_pom} />
          <Field label="Excess Lime (lb/bbl)" name="excess_lime_ppb" type="number" step="0.1" min={0} defaultValue={prefill?.excess_lime_ppb} />
          <p className="col-span-full text-xs text-slate-500">
            Electrical stability is the defining emulsion-stability test for non-aqueous fluids — pH is not
            meaningful for {mudSystem} and can be left blank.
          </p>
        </Section>
      )}

      <Section title="Solids Analysis (Retort)">
        <Field label="Retort Water (%)" name="retort_water_pct" type="number" step="0.1" min={0} max={100} defaultValue={prefill?.retort_water_pct} />
        <Field label="Retort Oil (%)" name="retort_oil_pct" type="number" step="0.1" min={0} max={100} defaultValue={prefill?.retort_oil_pct} />
        <Field label="Sand (%)" name="sand_pct" type="number" step="0.1" min={0} max={100} defaultValue={prefill?.sand_pct} />
        <p className="col-span-full text-xs text-slate-500">
          Total solids, LGS, and HGS are calculated automatically from mud weight and retort
          water/oil fractions on save.
        </p>
      </Section>

      <Section title="Volumes (bbl)">
        <Field label="Active Volume" name="active_vol_bbl" type="number" step="1" min={0} defaultValue={prefill?.active_vol_bbl} />
        <Field label="Reserve Volume" name="reserve_vol_bbl" type="number" step="1" min={0} defaultValue={prefill?.reserve_vol_bbl} />
        <Field label="Volume Built" name="vol_built_bbl" type="number" step="1" min={0} defaultValue={prefill?.vol_built_bbl} />
        <Field label="Volume Lost" name="vol_lost_bbl" type="number" step="1" min={0} defaultValue={prefill?.vol_lost_bbl} />
      </Section>

      <div>
        <h2 className="mb-2 text-sm font-bold text-slate-900">Products Received / Used Today</h2>
        <div className="app-card p-4">
          <ProductUsageRows
            products={products}
            tanks={tanks}
            initialRows={prefillUsage.map((u) => ({ productId: u.product_id, quantity: u.quantity, tankId: u.tank_id }))}
          />
        </div>
      </div>

      <Section title="Remarks">
        <div className="col-span-full">
          <textarea
            name="remarks"
            rows={3}
            defaultValue={prefill?.remarks ?? ""}
            className="app-input px-3 py-2.5"
            placeholder="Daily actions, decisions, follow-ups..."
          />
        </div>
      </Section>

      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-900/15 hover:-translate-y-0.5 hover:bg-blue-800 disabled:opacity-60 disabled:hover:translate-y-0"
    >
      {pending ? "Saving…" : "Save Daily Report"}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="app-card p-4">
      <h2 className="mb-3 text-sm font-bold text-slate-900">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{children}</div>
    </div>
  );
}

function ControlledNumField({
  label,
  name,
  step,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  name: string;
  step?: string;
  min?: number;
  max?: number;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="number"
        name={name}
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  step,
  min,
  max,
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  step?: string;
  min?: number;
  max?: number;
  defaultValue?: string | number | null;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type={type}
        name={name}
        step={step}
        min={min}
        max={max}
        required={required}
        defaultValue={defaultValue ?? undefined}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}
