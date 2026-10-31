import { createFileRoute } from "@tanstack/react-router";
import AuthGate from "@/components/hq/auth-gate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ryzova HQ — Private Founder Console (Demo)" },
      { name: "description", content: "Ryzova HQ internal founder management system prototype. Fictional demo records only." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: AuthGate,
});
