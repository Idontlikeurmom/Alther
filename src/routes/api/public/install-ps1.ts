import { createFileRoute } from "@tanstack/react-router";
import { generateInstallPs1 } from "@/lib/alther/cli-bundle";

export const Route = createFileRoute("/api/public/install-ps1")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        return new Response(generateInstallPs1(origin), {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      },
    },
  },
});