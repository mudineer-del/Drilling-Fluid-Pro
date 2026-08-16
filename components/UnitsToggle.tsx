"use client";

import { useRef } from "react";
import { switchUnitSystem } from "@/lib/actions-auth";
import type { UnitSystem } from "@/lib/units";

export function UnitsToggle({ current }: { current: UnitSystem }) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={switchUnitSystem}>
      <input type="hidden" name="redirectTo" value="/" />
      <select
        name="units"
        defaultValue={current}
        onChange={() => formRef.current?.requestSubmit()}
        className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600"
      >
        <option value="US">US oilfield units</option>
        <option value="Metric">Metric units</option>
      </select>
    </form>
  );
}
