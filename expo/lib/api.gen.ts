// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface OpenSportsbookOutput {
  connected: boolean;
  url: string | null;
  practice: boolean;
}
/** A link that opens Hub88's sportsbook for the signed-in player. */
export function openSportsbook(): Promise<OpenSportsbookOutput> {
  return api.post<OpenSportsbookOutput>(`/api/public/sportsbook`);
}
