import { z } from "zod/v4";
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
export const Generated = z.object({
  questions: z.array(
    z.object({
      question: z.string().trim().min(8).max(240),
      options: z
        .array(z.string().trim().min(1).max(80))
        .length(4)
        .refine(
          (items) =>
            new Set(items.map((s) => s.toLowerCase().replace(/\s+/g, " ")))
              .size === 4,
        ),
      correctIndex: z.number().int().min(0).max(3),
      difficulty: z.enum(["easy", "medium", "hard"]),
    }),
  ),
});

export function parseQuestions(input: unknown, count: number) {
  const parsed = Generated.parse(input);
  return parsed.questions.slice(0, count).map((item) => {
    const answer = item.options[item.correctIndex] ?? "";
    const options = [...item.options];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j] as string, options[i] as string];
    }
    return { ...item, options, correctIndex: options.indexOf(answer) };
  });
}
