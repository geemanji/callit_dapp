import { z } from "zod/v4";
import { NGN } from "../../../../mobile/lib/assets";

// The topics players can follow and take quiz calls on. Ids are stored on questions and profiles: never rename one.
export const TOPICS = [
  { id: "football", name: "Football" },
  { id: "basketball", name: "Basketball" },
  { id: "music", name: "Music" },
  { id: "movies", name: "Movies & TV" },
  { id: "science", name: "Science" },
  { id: "history", name: "History" },
  { id: "geography", name: "Geography" },
  { id: "tech", name: "Tech" },
  { id: "crypto", name: "Crypto" },
  { id: "general", name: "General knowledge" },
] as const;

export const TOPIC_IDS = TOPICS.map((topic) => topic.id);
export const MarketInput = z.object({
  topic: z.enum(TOPIC_IDS),
  question: z.string().trim().min(8).max(200),
  options: z.array(z.string().trim().min(1).max(40)).min(2).max(4),
  closesAt: z.iso.datetime({ offset: true }),
});
export const topicName = (id: string) => TOPICS.find((topic) => topic.id === id)?.name ?? id;

// Only the NGN endpoints accept stakes in whole kobo.
export const StakeCents = z.number().int().min(Number(NGN.minStake)).max(Number(NGN.maxStake));

export const Me = z.object({
  id: z.uuid(),
  displayName: z.string(),
  email: z.string(),
  topics: z.array(z.string()),
  balanceCents: z.number(),
  played: z.number(),
  correct: z.number(),
  wonCents: z.number(),
  sessionsWon: z.number(),
  isStaff: z.boolean(),
  topicCatalog: z.array(z.object({ id: z.string(), name: z.string() })),
});

export const Round = z.object({
  id: z.uuid(),
  topic: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  difficulty: z.string(),
  multiplier: z.number(),
  stakeCents: z.number(),
  seconds: z.number(),
});

export const SessionState = z.object({
  id: z.uuid(),
  code: z.string(),
  topic: z.string(),
  stakeCents: z.number(),
  funding: z.enum(["creator", "each"]),
  status: z.enum(["lobby", "live", "finished", "cancelled"]),
  potCents: z.number(),
  questionCount: z.number(),
  isCreator: z.boolean(),
  finished: z.boolean(),
  question: z
    .object({
      index: z.number(),
      question: z.string(),
      options: z.array(z.string()),
      secondsLeft: z.number(),
    })
    .nullable(),
  players: z.array(
    z.object({
      name: z.string(),
      score: z.number(),
      finished: z.boolean(),
      isMe: z.boolean(),
      isHost: z.boolean(),
      payoutCents: z.number(),
    }),
  ),
  invites: z.array(z.string()),
});

export const Market = z.object({
  id: z.uuid(),
  topic: z.string(),
  question: z.string(),
  closesAt: z.iso.datetime({ offset: true }),
  // open: taking calls. closed: waiting for the result. settled: paid out. void: cancelled, stakes returned.
  status: z.enum(["open", "closed", "settled", "void"]),
  resultIndex: z.number().nullable(),
  poolCents: z.number(),
  myPayoutCents: z.number(),
  options: z.array(
    z.object({ label: z.string(), poolCents: z.number(), myStakeCents: z.number() }),
  ),
});
