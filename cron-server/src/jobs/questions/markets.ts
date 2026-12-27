import { createHash } from "node:crypto";

import type { createClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { MarketInput, TOPIC_IDS } from "./schemas.ts";

const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function planMarkets(input: unknown, topic?: string, now = Date.now()) {
  if (topic !== undefined) z.enum(TOPIC_IDS).parse(topic);
  const seen = new Set<string>();
  const rows = MarketInput.strict()
    .array()
    .nonempty()
    .parse(input)
    .filter((row) => !topic || row.topic === topic);
  const upcoming = [];
  for (const row of rows) {
    const key = normalize(row.question);
    if (seen.has(key)) throw Error("Duplicate question: " + row.question);
    seen.add(key);
    if (new Set(row.options.map(normalize)).size !== row.options.length)
      throw Error("Repeated option: " + row.question);
    if (Date.parse(row.closesAt) <= now) continue;
    // Stable UUIDs prevent duplicate inserts when two imports run together.
    const hash = createHash("sha256")
      .update("callit:market:" + key)
      .digest("hex");
    const id = [
      hash.slice(0, 8),
      hash.slice(8, 12),
      "8" + hash.slice(13, 16),
      "a" + hash.slice(17, 20),
      hash.slice(20, 32),
    ].join("-");
    upcoming.push({
      id,
      topic: row.topic,
      question: row.question,
      options: row.options,
      closes_at: new Date(row.closesAt).toISOString(),
    });
  }
  upcoming.sort((a, b) => a.closes_at.localeCompare(b.closes_at));
  return { upcoming, expired: rows.length - upcoming.length };
}

export async function publishMarkets(
  db: ReturnType<typeof createClient<any>>,
  staffId: string,
  rows: ReturnType<typeof planMarkets>["upcoming"],
) {
  const staff = await db
    .from("user_roles")
    .select("user_id")
    .eq("role", "staff")
    .eq("user_id", z.uuid().parse(staffId))
    .maybeSingle();
  if (staff.error || !staff.data)
    throw Error("A verified staff user ID is required.");
  const existing = new Set<string>();
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .from("markets")
      .select("question")
      .order("id")
      .range(offset, offset + 499);
    if (error) throw Error(error.message);
    for (const row of data) existing.add(normalize(row.question));
    if (data.length < 500) break;
  }
  const fresh = rows
    .filter(
      (row) =>
        !existing.has(normalize(row.question)) &&
        Date.parse(row.closes_at) > Date.now(),
    )
    .map((row) => ({ ...row, created_by: staffId }));
  if (!fresh.length) return 0;
  const { data, error } = await db.from("markets").insert(fresh).select("id");
  if (error) throw Error(error.message);
  const ids = new Set(data.map((row) => row.id));
  if (!fresh.every((row) => ids.has(row.id)))
    throw Error("Check inserted markets in Admin before retrying.");
  return data.length;
}
