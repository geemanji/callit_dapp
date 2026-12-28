import { readModel } from "../config.ts";
import { generateBatch } from "../jobs/questions/generation.ts";

console.log(JSON.stringify(await generateBatch(readModel()), null, 2));
