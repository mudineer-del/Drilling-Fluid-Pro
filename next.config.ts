import type { NextConfig } from "next";

// Master Log / Well Program PDF uploads go through a Route Handler
// (app/api/wells/[id]/documents/route.ts), not a Server Action, precisely
// because Route Handlers have no Next.js-imposed body size cap (Server
// Actions default to 1MB and need experimental.serverActions.bodySizeLimit
// raised) — and because only a Route Handler lets the client drive the
// upload via XMLHttpRequest for real progress reporting, which fetch()
// (what Server Actions use internally) cannot do. No config needed here.
const nextConfig: NextConfig = {
  // pdf-parse (lib/pdfExtract.ts) sets up a Node.js "fake worker" via a
  // relative dynamic import("./pdf.worker.mjs") resolved next to its own
  // bundled file. When Turbopack bundles pdf-parse into a relocated dev
  // chunk under .next/dev/server/chunks/, that relative import 404s
  // ("Cannot find module '...chunks/pdf.worker.mjs'") because the runtime
  // location no longer matches the package's real on-disk layout — even
  // pointing PDFParse.setWorker() at an explicit absolute file:// path
  // doesn't help, since Turbopack's dev module runtime intercepts dynamic
  // import() itself rather than passing an absolute URL through to Node.
  // Marking the package external skips bundling it entirely so Node
  // resolves it (and its internal relative import) the normal way —
  // confirmed working when the same code runs outside Turbopack (plain
  // `node -e`) but not through it without this.
  serverExternalPackages: ["pdf-parse"],
};

export default nextConfig;
