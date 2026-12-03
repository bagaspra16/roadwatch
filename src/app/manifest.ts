import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ROADWATCH — Road Intelligence & Public Accountability",
    short_name: "ROADWATCH",
    description:
      "Anonymous civic road hazard reporting, AI visual triage, official SP4N-LAPOR! escalation, and 30/60/90-day repair verification.",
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
