import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/staff-signup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { registerStaff } = await import("@/lib/staff-signup.server");
        return registerStaff(request);
      },
    },
  },
});
