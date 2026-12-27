import { generateBatch } from "../jobs/questions/generation.ts";

console.log(JSON.stringify(await generateBatch(), null, 2));
