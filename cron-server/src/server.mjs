import { createServer } from "node:http";
import { createScheduler } from "./scheduler.mjs";

export function startServer(env = process.env, seed) {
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
  server.listen(Number(env.PORT || 3001), () => {
    scheduler.start();
    console.log(
      "Callit cron server listening on",
      server.address().port,
      scheduler.status(),
    );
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
