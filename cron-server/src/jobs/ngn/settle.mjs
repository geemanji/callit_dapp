// Sweep predictions that were never answered and whose 20-second window has
// expired. This mirrors what start_round() does inline when a player starts a
// new round, but covers players who closed the app mid-round without ever
// calling answer_round() or start_round() again.
//
// The grace period is 30 seconds (20-second question window + 10-second buffer)
// to avoid racing with legitimate in-flight answer_round() calls.

const GRACE_SECONDS = 30;
const BATCH = 100;

export async function settleNgnPredictions(db) {
  const cutoff = new Date(Date.now() - GRACE_SECONDS * 1000).toISOString();
  let settled = 0;

  // Work in batches to avoid a single giant UPDATE holding a lock.
  for (;;) {
    const { data, error } = await db
      .from("predictions")
      .select("id")
      .eq("status", "open")
      .lt("started_at", cutoff)
      .limit(BATCH);

    if (error) throw Error("Cannot read stale predictions: " + error.message);
    if (!data.length) break;

    const ids = data.map((r) => r.id);
    const { error: upErr, count } = await db
      .from("predictions")
      .update({ status: "lost", answered_at: new Date().toISOString() })
      .in("id", ids)
      .eq("status", "open") // guard: skip any that were resolved concurrently
      .select("id", { count: "exact", head: true });

    if (upErr) throw Error("Cannot settle stale predictions: " + upErr.message);
    settled += count ?? 0;

    // If the batch was not full, there are no more rows to process.
    if (data.length < BATCH) break;
  }

  return { settled };
}
