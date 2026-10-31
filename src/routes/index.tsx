import { createFileRoute } from "@tanstack/react-router";
import AuthGate from "@/components/hq/auth-gate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ryzova HQ — Private Founder Console" },
      { name: "description", content: "Ryzova HQ private operating console. Owner-only access with mandatory MFA when configured." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: AuthGate,
});
