import { apiError } from "@/lib/api-route";

// What the database's game rules raise, in the player's words.
const PROBLEMS: Record<string, { status: number; message: string }> = {
  INSUFFICIENT_FUNDS: { status: 402, message: "You don't have enough in your wallet for that." },
  BAD_AMOUNT: { status: 400, message: "That amount isn't allowed." },
  NOT_FOUND: { status: 404, message: "We couldn't find that." },
  NOT_LOBBY: { status: 409, message: "This session has already started." },
  SESSION_FULL: { status: 409, message: "This session is full." },
  NEED_PLAYERS: { status: 409, message: "A session needs at least two players to start." },
  NOT_CURRENT: { status: 409, message: "That question has already been answered." },
  MARKET_CLOSED: { status: 409, message: "This question is closed for new calls." },
  NOT_STAFF: { status: 403, message: "Only callit staff can do that." },
  NOT_SIGNED_IN: { status: 401, message: "Sign in to continue." },
};

/** Turns a database error into the answer the phone shows; anything unknown stays a server error. */
export function checkSessionError(error: { code?: string; message?: string } | null) {
  if (error?.code === "PGRST303" || error?.code === "PGRST301")
    throw apiError(401, "Sign in again to continue.");
}

export function gameError(error: { code?: string; message?: string } | null): never {
  checkSessionError(error);
  const text = error?.message ?? "";
  for (const [code, problem] of Object.entries(PROBLEMS)) {
    if (text.includes(code)) throw apiError(problem.status, problem.message);
  }
  throw error ?? new Error("Unknown database error");
}
