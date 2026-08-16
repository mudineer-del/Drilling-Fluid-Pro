"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ROLES, Role, setCurrentUser } from "./auth";
import { setUnitSystem, UnitSystem } from "./units";
import { logAudit } from "./audit";

export async function switchUser(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  if (!name || !ROLES.includes(role as Role)) throw new Error("Select a valid name and role.");

  await setCurrentUser({ name, role: role as Role });
  await logAudit("login", "session", null, `${name} signed in as ${role}`);

  revalidatePath("/");
  redirect((formData.get("redirectTo") as string) || "/");
}

export async function switchUnitSystem(formData: FormData) {
  const system = String(formData.get("units") ?? "US") as UnitSystem;
  await setUnitSystem(system);
  revalidatePath("/");
  redirect((formData.get("redirectTo") as string) || "/");
}
