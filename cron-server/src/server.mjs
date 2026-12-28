import { readPort } from "./config.ts";
import { createServer } from "node:http";
import { createScheduler } from "./scheduler.mjs";

export function startServer(env, seed) {
  const port = readPort(env);
  const scheduler = createScheduler(env, seed);
  const server = createServer((req, res) => {
    if (req.method !== "GET" || req.url?.split("?")[0] !== "/health") {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(scheduler.status()));
  });
  server.listen(port, () => {
    scheduler.start();
    console.log("Callit cron server listening on port", server.address().port);
    const { settlements, ngnSettlements, ...questions } = scheduler.status();
    for (const [name, job] of [
      ["Question generation", questions],
      ["Stellar settlement", settlements],
      ["NGN prediction settlement", ngnSettlements],
    ]) {
      if (job.error) continue; // The scheduler already logged the configuration issue.
      console.log(
        name,
        job.enabled ? "next run " + job.nextRun?.toISOString() : "disabled",
      );
    }
  });
  server.once("close", scheduler.stop);
  return server;
}

if (import.meta.main) {
  const server = startServer();
  const shutdown = () => server.close();
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
