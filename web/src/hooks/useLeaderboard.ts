import { withInput } from "@/player/client";
import { useRead } from "./usePlayer";
export function useLeaderboard(period: string) {
  const board = useRead<{
    entries: {
      rank: number;
      name: string;
      wonCents: number;
      played: number;
      correct: number;
      isMe: boolean;
    }[];
  }>(withInput("leaderboard", { period }));
  return board;
}
