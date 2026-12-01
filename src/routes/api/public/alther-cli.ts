import { createFileRoute } from "@tanstack/react-router";
import { generateCliRuntimeJs } from "@/lib/alther/cli-bundle";

export const Route = createFileRoute("/api/public/alther-cli")({
  server: {
    handlers: {
      GET: async () => {
        return new Response(generateCliRuntimeJs(), {
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Content-Disposition": 'inline; filename="alther.mjs"',
            "Cache-Control": "no-cache",
          },
        });
      },
    },
  },
});