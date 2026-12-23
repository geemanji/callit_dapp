/**
 * Pure helpers shared by the Group Sessions (Multiplayer) screen, kept free of React Native so they
 * can be unit-tested the same way as lib/calls, lib/wallet, lib/market and lib/session.
 *
 * The snapshot shape is structural (`SessionDetailLike` from lib/session.ts, a subset of
 * `GetSessionOutput`) rather than imported from lib/api.gen.ts, which pulls in the networked client
 * and its auth storage — the same trade the other helper modules make for plain node test runs.
 */
import type { SessionDetailLike } from "./session";

/** One leg of the Group Sessions state machine (design.md "Multiplayer Screen"): list → lobby → live → finished. */
export type SessionsPhase =
  | { kind: "list" }
  | { kind: "lobby"; session: SessionDetailLike }
  | { kind: "live"; session: SessionDetailLike }
  | { kind: "finished"; session: SessionDetailLike };

export type SessionsEvent =
  | { type: "sessionEntered"; session: SessionDetailLike }
  | { type: "sessionRefreshed"; session: SessionDetailLike }
  | { type: "returnedToList" };

/** The stage a session's `status` puts the player in (Requirements 3.6–3.9). */
export type SessionStage = "lobby" | "live" | "finished";

/**
 * Maps a session status onto the screen's stage: "lobby" waits, "live" plays, and "finished",
 * "cancelled" plus any enum value this build was not generated with land somewhere the player can
 * leave from — the finished scoreboard with its "Back to sessions" button.
 */
export function sessionStage(status: string): SessionStage {
  if (status === "lobby") return "lobby";
  if (status === "live") return "live";
  return "finished";
}

function staged(session: SessionDetailLike): SessionsPhase {
  return { kind: sessionStage(session.status), session };
}

/**
 * The Group Sessions screen's phase transitions. Events the current phase cannot act on are ignored,
 * so a late `getSession` poll landing after the player left a session can never reopen it, and a
 * snapshot for a different session (a stale poll from the previous lobby) changes nothing.
 */
export function sessionsPhase(phase: SessionsPhase, event: SessionsEvent): SessionsPhase {
  switch (event.type) {
    case "sessionEntered":
      return staged(event.session);
    case "sessionRefreshed":
      if (phase.kind === "list" || phase.session.id !== event.session.id) return phase;
      return staged(event.session);
    case "returnedToList":
      return { kind: "list" };
  }
}

/** Whether "Create session" may run `createSession`: a topic and a positive whole-cent stake (Requirement 3.3). */
export function startableSession(topic: string | null, stakeCents: number): boolean {
  return topic !== null && Number.isSafeInteger(stakeCents) && stakeCents > 0;
}

/** Trims a typed session code so stray whitespace cannot reach `joinSession` (Requirement 3.4). */
export function sessionCodeInput(code: string): string {
  return code.trim();
}

/** Whether "Join session" may run `joinSession`: any non-blank code (Requirements 3.4, 3.5). */
export function joinableCode(code: string): boolean {
  return sessionCodeInput(code) !== "";
}

// Palette mirrors from lib/theme.ts plus the credit green the wallet helpers already use — no new colours.
export const SESSION_PRIMARY_COLOR = "#eef20a";
export const SESSION_LIVE_COLOR = "#4ade80";
export const SESSION_MUTED_COLOR = "#9aa3ad";
export const SESSION_CANCELLED_COLOR = "#ff5a4f";

/**
 * The status badge copy per session row (Requirement 3.2): Lobby / Live / Finished / Cancelled, with
 * an enum value this build was not generated with reading as a plain "Session" instead of a verdict.
 */
export function sessionStatusLabel(status: string): string {
  switch (status) {
    case "lobby":
      return "Lobby";
    case "live":
      return "Live";
    case "finished":
      return "Finished";
    case "cancelled":
      return "Cancelled";
    default:
      return "Session";
  }
}

/**
 * The status badge colour per session row (Requirement 3.2): floodlight yellow while waiting, the
 * credit green while live, destructive red when cancelled, muted once it is over or unknown.
 */
export function sessionStatusColor(status: string): string {
  switch (status) {
    case "lobby":
      return SESSION_PRIMARY_COLOR;
    case "live":
      return SESSION_LIVE_COLOR;
    case "cancelled":
      return SESSION_CANCELLED_COLOR;
    default:
      return SESSION_MUTED_COLOR;
  }
}
