import { describe, expect, it } from "vitest";

import type { SessionDetailLike } from "../lib/session";
import {
  joinableCode,
  sessionCodeInput,
  sessionStage,
  sessionStatusColor,
  sessionStatusLabel,
  sessionsPhase,
  startableSession,
  type SessionsEvent,
  type SessionsPhase,
} from "../lib/sessions";

function snapshot(
  overrides: Partial<SessionDetailLike> = {},
): SessionDetailLike {
  return {
    id: "session-1",
    code: "ABC123",
    topic: "football",
    stakeCents: 25,
    funding: "each",
    status: "lobby",
    potCents: 100,
    questionCount: 5,
    isCreator: true,
    finished: false,
    question: null,
    players: [
      { name: "Ada", score: 0, finished: false, isMe: true, isHost: true, payoutCents: 0 },
      { name: "Bo", score: 0, finished: false, isMe: false, isHost: false, payoutCents: 0 },
    ],
    invites: [],
    ...overrides,
  };
}

/** Drives the screen's phase machine the way its handlers dispatch, one event at a time. */
function run(start: SessionsPhase, ...events: SessionsEvent[]): SessionsPhase {
  return events.reduce((phase, event) => sessionsPhase(phase, event), start);
}

describe("group sessions screen state machine", () => {
  it("maps every session status onto the stage the player lands in (Validates: Requirements 3.6, 3.7, 3.8, 3.9)", () => {
    const expected: Record<string, "lobby" | "live" | "finished"> = {
      lobby: "lobby",
      live: "live",
      finished: "finished",
      // Cancelled and any enum value this build was not generated with still leave the player a way
      // back to the list, so they land on the finished scoreboard with its back button.
      cancelled: "finished",
      __unknown__: "finished",
    };
    for (const [status, stage] of Object.entries(expected)) {
      expect(sessionStage(status)).toBe(stage);
      const phase = run({ kind: "list" }, { type: "sessionEntered", session: snapshot({ status }) });
      expect(phase).toEqual({ kind: stage, session: snapshot({ status }) });
    }
  });

  it("walks the flow list → lobby → live → finished and back to the list (Validates: Requirements 3.3, 3.4, 3.7, 3.9)", () => {
    const lobby = run(
      { kind: "list" },
      { type: "sessionEntered", session: snapshot() },
    );
    expect(lobby.kind).toBe("lobby");
    const live = run(
      lobby,
      { type: "sessionRefreshed", session: snapshot({ status: "live", finished: false }) },
    );
    expect(live.kind).toBe("live");
    const finished = run(
      live,
      { type: "sessionRefreshed", session: snapshot({ status: "finished", finished: true }) },
    );
    expect(finished.kind).toBe("finished");
    // "Back to sessions" resets from every phase, including straight out of the lobby.
    for (const phase of [lobby, live, finished]) {
      expect(run(phase, { type: "returnedToList" })).toEqual({ kind: "list" });
    }
  });

  it("ignores refreshes the current phase cannot act on, so late polls cannot reopen a session (Validates: Requirements 3.2, 3.6)", () => {
    const lobby = run({ kind: "list" }, { type: "sessionEntered", session: snapshot() });
    // A poll landing after the player left changes nothing.
    expect(run({ kind: "list" }, { type: "sessionRefreshed", session: snapshot({ status: "live" }) })).toEqual(
      { kind: "list" },
    );
    // A stale poll from the previous session cannot swap the live question for another session's.
    expect(
      run(
        run(lobby, { type: "sessionRefreshed", session: snapshot({ status: "live" }) }),
        { type: "sessionRefreshed", session: snapshot({ id: "session-2", status: "lobby" }) },
      ),
    ).toEqual(run(lobby, { type: "sessionRefreshed", session: snapshot({ status: "live" }) }));
    // Entering a session always wins, whatever came before it.
    expect(
      run(
        lobby,
        { type: "sessionEntered", session: snapshot({ id: "session-9", status: "finished", finished: true }) },
      ),
    ).toEqual({ kind: "finished", session: snapshot({ id: "session-9", status: "finished", finished: true }) });
  });

  it("labels and colours each session status, falling back on unknown enum values (Validates: Requirement 3.2)", () => {
    const labels: Record<string, string> = {
      lobby: "Lobby",
      live: "Live",
      finished: "Finished",
      cancelled: "Cancelled",
      __unknown__: "Session",
    };
    for (const [status, label] of Object.entries(labels)) {
      expect(sessionStatusLabel(status)).toBe(label);
      expect(typeof sessionStatusColor(status)).toBe("string");
      expect(sessionStatusColor(status)).not.toBe("");
    }
    expect(sessionStatusColor("lobby")).toBe(sessionStatusColor("lobby"));
    expect(sessionStatusColor("live")).not.toBe(sessionStatusColor("lobby"));
  });

  it("only a picked topic with a positive whole-cent stake can create a session (Validates: Requirement 3.3)", () => {
    for (const topic of [
      null,
      "football",
      "basketball",
      "music",
      "movies",
      "science",
      "history",
      "geography",
      "tech",
      "crypto",
      "general",
    ]) {
      for (const stakeCents of [-100, -1, 0, 0.5, 10, 25, 50, 100, 10_000]) {
        const expected = topic !== null && Number.isSafeInteger(stakeCents) && stakeCents > 0;
        expect(startableSession(topic, stakeCents)).toBe(expected);
      }
    }
  });

  it("joins only on a non-blank code, and never sends stray whitespace to the endpoint (Validates: Requirements 3.4, 3.5, 3.11)", () => {
    for (const code of ["", " ", "\t", "\n"]) {
      expect(sessionCodeInput(code)).toBe("");
      expect(joinableCode(code)).toBe(false);
    }
    for (const code of ["ABC123", " ABC123 ", "abc 123", "1"]) {
      expect(joinableCode(code)).toBe(true);
      expect(sessionCodeInput(code)).toBe(code.trim());
    }
  });
});
