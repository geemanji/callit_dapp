import { stellar } from "../../../../mobile/lib/stellar-config";

const prefix = "[Callit Wallet]";

export function walletLog(message: string) {
  console.info(prefix, stellar.name, message);
}

export async function traceWallet<T>(step: string, operation: () => Promise<T>): Promise<T> {
  const start = Date.now();
  walletLog(step + " started");
  try {
    const result = await operation();
    walletLog(step + " completed in " + (Date.now() - start) + "ms");
    return result;
  } catch (error) {
    // Provider errors can contain pairing URIs, session keys or signed payloads.
    const code = (error as { code?: unknown } | null)?.code;
    const message = error instanceof Error ? error.message : "";
    const reason = /cancel|reject|declin/i.test(message)
      ? "cancelled or declined"
      : /timeout|timed out/i.test(message)
        ? "timeout"
        : /network|relay|socket|fetch/i.test(message)
          ? "network error"
          : "failed";
    console.error(prefix, stellar.name, step, reason, {
      elapsedMs: Date.now() - start,
      code: typeof code === "number" ? code : undefined,
    });
    throw error;
  }
}
