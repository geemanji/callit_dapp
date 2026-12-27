import { expect, it, vi } from "vitest";
import { planMarkets, publishMarkets } from "../../../cron-server/src/jobs/questions/markets";

const candidate = {
  topic: "crypto",
  question: "Will XLM volume increase?",
  options: ["Yes", "No"],
  closesAt: "2099-01-01T01:00:00+01:00",
};
const staffId = "11111111-1111-4111-8111-111111111111";
function mockDb(authorized: boolean) {
  const stored: { question: string; id: string }[] = [];
  const db = {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: authorized ? { user_id: staffId } : null }),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(async () => ({ data: stored })),
    insert: vi.fn((rows: typeof stored) => {
      stored.push(...rows);
      return { select: async () => ({ data: rows }) };
    }),
  };
  return { db: db as unknown as Parameters<typeof publishMarkets>[0], stored, insert: db.insert };
}
it("filters topics and skips closed markets at the exact cutoff", () => {
  const plan = planMarkets(
    [
      candidate,
      { ...candidate, topic: "music" },
      { ...candidate, question: "Expired question?", closesAt: "2027-01-01T01:00:00+01:00" },
    ],
    "crypto",
    Date.parse("2027-01-01T00:00:00Z"),
  );
  expect(plan.expired).toBe(1);
  expect(plan.upcoming).toHaveLength(1);
  expect(plan.upcoming[0]?.closes_at).toBe("2099-01-01T00:00:00.000Z");
});
it("rejects duplicate questions and choices", () => {
  expect(() =>
    planMarkets([candidate, { ...candidate, question: candidate.question.toUpperCase() }]),
  ).toThrow(/Duplicate/);
  expect(() => planMarkets([{ ...candidate, options: ["YES", " yes "] }])).toThrow(/Repeated/);
});
it("refuses publishing for a non-staff account", async () => {
  const { db, insert } = mockDb(false);
  await expect(publishMarkets(db, staffId, planMarkets([candidate]).upcoming)).rejects.toThrow(
    /staff/,
  );
  expect(insert).not.toHaveBeenCalled();
});
it("attributes new markets to staff and skips repeat imports", async () => {
  const { db, stored } = mockDb(true);
  const { upcoming } = planMarkets([candidate]);
  expect(await publishMarkets(db, staffId, upcoming)).toBe(1);
  expect(await publishMarkets(db, staffId, upcoming)).toBe(0);
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ created_by: staffId, question: candidate.question });
});
