import { stellar } from "@/utils/stellar-config";
import { signTerms } from "../../../../cron-server/src/jobs/stellar/terms.ts";

export const signStakeTerms = signTerms.bind(null, stellar);
