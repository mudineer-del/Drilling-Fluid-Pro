import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { getCurrentUser, ROLE_LABELS, can, getServiceCompanyEnabled } from "@/lib/auth";
import { getUnitSystem } from "@/lib/units";
import { getLowStockInventory, getOverdueWells } from "@/lib/queries";
import { UnitsToggle } from "@/components/UnitsToggle";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FluidOps | Drilling Fluids Management",
  description: "Enterprise drilling fluids operations workspace for OGDCL.",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "FluidOps" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const units = await getUnitSystem();
  const alertCount = getLowStockInventory().length + getOverdueWells().length;
  const accessWithdrawn = user.role === "ServiceCompany" && !getServiceCompanyEnabled();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--background)]">
        <ServiceWorkerRegister />
        <div className="min-h-screen lg:flex">
          <aside className="flex w-full shrink-0 flex-col bg-[var(--navy-950)] text-slate-200 lg:min-h-screen lg:w-64">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-5 lg:block">
              <Link href="/" className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500 text-sm font-black text-white shadow-lg shadow-blue-950/30">FO</span>
                <span>
                  <span className="block text-sm font-bold tracking-wide text-white">FluidOps</span>
                  <span className="block text-[10px] uppercase tracking-[0.16em] text-slate-400">OGDCL operations</span>
                </span>
              </Link>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 lg:mt-10 lg:block">Workspace</span>
            </div>
            <nav className="flex flex-wrap gap-1 overflow-x-auto px-3 py-3 lg:block lg:space-y-1 lg:px-3 lg:py-4">
              <NavLink href="/" icon="⌂">Overview</NavLink>
              <NavLink href="/products" icon="◈">Product master</NavLink>
              <NavLink href="/tubulars" icon="▤">Tubular database</NavLink>
              <NavLink href="/inventory" icon="▣">Warehouse / inventory</NavLink>
              <NavLink href="/tools/hydraulics" icon="≈">Hydraulics</NavLink>
              <NavLink href="/tools/engineering" icon="∑">Engineering tools</NavLink>
              <NavLink href="/wells/compare" icon="⇄">Well comparison</NavLink>
              {can(user, "syncErp") && <NavLink href="/erp" icon="⇅">ERP sync</NavLink>}
              {can(user, "manageAccess") && <NavLink href="/access" icon="🔒">Well access</NavLink>}
              {can(user, "viewAudit") && <NavLink href="/audit" icon="≣">Audit log</NavLink>}
            </nav>
            <div className="mt-auto hidden border-t border-white/10 p-4 lg:block">
              <div className="rounded-xl bg-white/5 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white"><span className="h-2 w-2 rounded-full bg-emerald-400" />System online</div>
                <p className="mt-1 text-[11px] leading-4 text-slate-400">Operational data is stored locally for this workspace.</p>
              </div>
            </div>
          </aside>
          <div className="flex min-h-screen min-w-0 flex-1 flex-col">
            <header className="border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-8">
              <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">Drilling fluids control room</p>
                  <p className="mt-0.5 text-sm text-slate-500">Monitor wells, reports, and chemical inventory</p>
                </div>
                <div className="flex items-center gap-3">
                  {alertCount > 0 && (
                    <Link
                      href="/"
                      className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      {alertCount} alert{alertCount === 1 ? "" : "s"}
                    </Link>
                  )}
                  <UnitsToggle current={units} />
                  <Link href="/login" className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-3 hover:bg-slate-50">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                      {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                    </span>
                    <span className="text-xs">
                      <span className="block font-semibold text-slate-800 leading-tight">{user.name}</span>
                      <span className="block text-slate-400 leading-tight">{ROLE_LABELS[user.role]}</span>
                    </span>
                  </Link>
                </div>
              </div>
            </header>
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
              {accessWithdrawn && (
                <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
                  Your access has been withdrawn by Management. Contact your OGDCL representative to have it restored.
                </div>
              )}
              {children}
            </main>
            <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-8">
              <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-2">
                <span>FluidOps Enterprise v2 · SRS Ref. OGDCL/PS/DF/SRS-01/2026</span>
                <span>Calculations are simplified approximations for demonstration.</span>
              </div>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}

function NavLink({ href, icon, children }: { href: string; icon: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-w-max items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 hover:bg-white/8 hover:text-white lg:w-full">
      <span className="flex h-5 w-5 items-center justify-center text-base text-slate-500">{icon}</span>
      <span>{children}</span>
    </Link>
  );
}
