import { createFileRoute } from "@tanstack/react-router";
import { HQEntry } from "@/components/hq/private-gate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ryzova HQ — Founder Console" },
      { name: "description", content: "Ryzova HQ internal founder management system candidate." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: HQEntry,
});
