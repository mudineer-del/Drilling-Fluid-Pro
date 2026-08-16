import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FluidOps Drilling Fluids Management",
    short_name: "FluidOps",
    description: "OGDCL drilling fluids operations workspace — installable for rig-site offline use.",
    start_url: "/wells/1/quick-entry",
    display: "standalone",
    background_color: "#f4f7fb",
    theme_color: "#101828",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
