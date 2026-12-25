import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { webhook } = await import("@/integrations/paystack/paystack.server");
        return webhook(request);
      },
    },
  },
});
