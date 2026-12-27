export async function settleMarkets(db, settle) {
  let completed = 0,
    deferred = 0,
    continued = 0;
  const table = "stellar_settlements";
  const { data, error } = await db
    .from(table)
    .select("*")
    .is("completed_at", null)
    .lte("next_attempt", new Date().toISOString())
    .order("next_attempt")
    .limit(20);
  if (error) throw Error("Cannot read settlement jobs");
  for (const job of data ?? []) {
    const id = job.market_id;
    const reservedUntil = new Date(Date.now() + 300000).toISOString();
    const lock = await db
      .from(table)
      .update({ next_attempt: reservedUntil })
      .eq("market_id", id)
      .eq("next_attempt", job.next_attempt)
      .is("completed_at", null)
      .select("market_id");
    if (lock.error) throw Error("Cannot reserve settlement job");
    if (!lock.data.length) continue;
    try {
      const done = await settle(job);
      const now = new Date().toISOString();
      const update = await db
        .from(table)
        .update(done ? { completed_at: now } : { next_attempt: now })
        .eq("market_id", id)
        .eq("next_attempt", reservedUntil)
        .is("completed_at", null)
        .select("market_id");
      if (update.error || !update.data.length)
        throw Error("Cannot record settlement");
      if (done) completed++;
      else continued++;
    } catch {
      console.error("Settlement deferred", id);
      deferred++;
    }
  }
  return { completed, continued, deferred };
}
