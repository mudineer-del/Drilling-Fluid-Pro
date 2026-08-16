import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { uploadWellDocument } from "@/lib/actions-inventory";

// Upload endpoint for Master Log / Well Program PDFs. Deliberately a Route
// Handler, not a Server Action: Route Handlers have no Next.js-imposed body
// size limit (Server Actions default to 1MB), and only a Route Handler lets
// the client drive the request via XMLHttpRequest for real upload-progress
// reporting — fetch() (what Server Actions use internally) has no
// onprogress equivalent. uploadWellDocument itself is unchanged and still
// enforces requirePermission("manageWells") + requireWellAccess + the file
// type/size checks; it's just invoked directly here instead of via a
// <form action> submission.
export async function POST(req: Request, ctx: RouteContext<"/api/wells/[id]/documents">) {
  const { id } = await ctx.params;
  const formData = await req.formData();
  // well_id always comes from the trusted route param, not whatever the
  // client put in the form body.
  formData.set("well_id", id);

  try {
    await uploadWellDocument(formData);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    // requireWellAccess (called inside uploadWellDocument) throws Next's
    // internal notFound() control-flow error for a scoped user without well
    // access — that must propagate so Next.js serves a real 404, not get
    // swallowed into a generic 400 here (a plain try/catch would suppress
    // it entirely, per Next's own docs on unstable_rethrow).
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
