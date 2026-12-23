/**
 * Pure helpers shared by the Session lobby, live-question and scoreboard components, kept free of
 * React Native so they can be unit-tested the same way as lib/round-timer and lib/market.
 *
 * The session shape is described structurally (a subset of `GetSessionOutput`) rather than imported
 * from lib/api.gen.ts, which pulls in the networked client and its auth storage. `ApiError` from
 * lib/lovable-api.ts is likewise matched structurally (an Error named "ApiError" carrying `body`)
 * so this module stays importable from plain node test runs.
 */
export interface SessionPlayerLike {
  name: string;
  score: number;
  finished: boolean;
  isMe: boolean;
  isHost: boolean;
  payoutCents: number;
}

export interface SessionLike {
  funding: string;
  players: SessionPlayerLike[];
}

/** The live question `getSession` deals while a session runs (Requirement 3.8), described structurally. */
export interface SessionQuestionLike {
  index: number;
  question: string;
  options: string[];
  secondsLeft: number;
}

/**
 * A session snapshot as `getSession` returns it, described structurally (a subset of
 * `GetSessionOutput`) so the Group Sessions screen's pure flow helpers and the lobby / live /
 * scoreboard components can share one type without importing the networked api.gen client. Real
 * snapshots stay assignable: the generated enum unions narrow into the string fields below.
 */
export interface SessionDetailLike extends SessionLike {
  id: string;
  code: string;
  topic: string;
  stakeCents: number;
  status: string;
  potCents: number;
  questionCount: number;
  isCreator: boolean;
  finished: boolean;
  question: SessionQuestionLike | null;
  invites: string[];
}

/** Funding-mode copy (Requirement 3.3): who pays the stake into the pot. Unknown enum values fall back. */
export function fundingLabel(funding: string): string {
  switch (funding) {
    case "creator":
      return "Creator pays";
    case "each":
      return "Each player pays";
    default:
      return "Stake split";
  }
}

/**
 * The lobby and final scoreboard order: players by score, highest first. Ties keep the server's
 * order (the sort is stable) and the input array is never mutated.
 */
export function rankPlayers(players: SessionPlayerLike[]): SessionPlayerLike[] {
  return [...players].sort((a, b) => b.score - a.score);
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th"; teens stay "-th" (11th, 112th). */
export function ordinal(rank: number): string {
  const safe = Math.floor(rank);
  if (!Number.isFinite(safe) || safe <= 0) return String(rank);
  const tens = safe % 100;
  if (tens >= 11 && tens <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

function bodyMessage(body: unknown): string | null {
  if (typeof body === "string") {
    const trimmed = body.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (body !== null && typeof body === "object") {
    const record = body as { message?: unknown; error?: unknown };
    for (const value of [record.message, record.error]) {
      if (typeof value === "string" && value.trim() !== "") return value.trim();
    }
  }
  return null;
}

/**
 * Turns a caught API failure into inline copy (Requirements 3.10 / 3.11 style): an ApiError's body
 * message when the backend sent one, otherwise the error's own message, otherwise the fallback.
 */
export function apiErrorText(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    // An ApiError's own message is only "Request failed with status N" — status copy the player can
    // not act on — so it resolves to the caller's fallback unless the body carried a real message.
    if (error.name === "ApiError") {
      return bodyMessage((error as { body?: unknown }).body) ?? fallback;
    }
    const own = error.message.trim();
    if (own !== "") return own;
  }
  return fallback;
}
