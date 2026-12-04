import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MataJalan — Intelijen Jalan & Akuntabilitas Publik",
    short_name: "MataJalan",
    description:
      "Pelaporan bahaya jalan secara anonim oleh warga, triase visual AI, eskalasi resmi SP4N-LAPOR!, dan verifikasi perbaikan 30/60/90 hari.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f4f5",
    theme_color: "#111214",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
