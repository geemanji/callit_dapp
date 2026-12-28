import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { request as apiRequest, withInput } from "@/player/client";
import { useWallet } from "@/hooks/useWallet";
import type { SessionState } from "@/lib/api-schemas/game";
import { useAction, useRead } from "./usePlayer";
type Preview = {
  id: string;
  code: string;
  topic: string;
  funding: string;
  stakeCents: number;
  hostName: string;
  joined: boolean;
  players: number;
  status: string;
};
export function useSessions() {
  const { money, request, cents, setLocked } = useWallet();
  const [id, open] = useState(""),
    [preview, show] = useState<Preview>();
  const list = useRead<{
    publicRooms?: Omit<Preview, "id" | "joined" | "status">[];
    sessions: {
      id: string;
      topic: string;
      status: string;
      players: number;
      potCents: number;
      code: string;
      payoutCents: number;
      isCreator: boolean;
    }[];
    invites: { code: string; topic: string; hostName: string }[];
  }>("sessions", id ? false : 10000);
  const action = useAction();
  useEffect(() => {
    setLocked(action.isPending || Boolean(id));
    return () => setLocked(false);
  }, [action.isPending, id, setLocked]);
  function inspect(code: string) {
    show(undefined);
    action.mutate(async () => {
      show(await request<Preview>(withInput("sessions/preview", { code })));
    });
  }
  function create(data: FormData) {
    action.mutate(async () => {
      open(
        (
          await request<{ id: string }>("sessions", {
            topic: data.get("topic"),
            stakeCents: cents(data),
            funding: data.get("funding"),
            ...(data.get("publicRoom") && { publicRoom: true }),
          })
        ).id,
      );
    });
  }
  function join(preview: Preview) {
    action.mutate(async () => {
      open(
        preview.joined
          ? preview.id
          : (await request<{ id: string }>("sessions/join", { code: preview.code })).id,
      );
    });
  }
  return { money, id, open, preview, show, list, action, inspect, create, join };
}
export function useRoom(id: string, close: () => void) {
  const { money, request, asset } = useWallet();
  const client = useQueryClient();
  const path = "sessions/" + encodeURIComponent(id);
  const [ended, setEnded] = useState(false);
  const room = useRead<typeof SessionState._output>(path, ended ? false : 2000),
    action = useAction();
  const s = room.data,
    q = s?.question;
  const [notice, setNotice] = useState("");
  const [answered, setAnswered] = useState<number>();
  const [now, setNow] = useState(Date.now);
  const deadline = room.dataUpdatedAt + (q?.secondsLeft ?? 0) * 1000;
  const left = Math.max(0, Math.ceil((deadline - Math.max(now, room.dataUpdatedAt)) / 1000));
  useEffect(() => {
    if (!q) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [q]);
  useEffect(() => {
    if (s?.status !== "finished" && s?.status !== "cancelled") return;
    setEnded(true);
    void client.invalidateQueries({ queryKey: ["player", asset.id, "me"] });
  }, [s?.status, client, asset.id]);
  const { mutate } = action;
  useEffect(() => {
    if (!q || left > 0 || answered === q.index || action.isPending || action.error) return;
    mutate(async () => {
      await request(path + "/answer", { index: q.index, pickedIndex: null });
      setAnswered(q.index);
      setNotice("Time’s up.");
    });
  }, [q, left, answered, action.isPending, action.error, mutate, request, path]);
  const me = s?.players.find((p) => p.isMe);
  function invite(email: FormDataEntryValue | null) {
    setNotice("");
    action.mutate(async () => {
      const result = await apiRequest<{ emailSent: boolean }>(path + "/invites", {
        email: String(email ?? "").trim(),
      });
      setNotice(
        result.emailSent
          ? "Invite email queued. The invitation is also saved in Callit."
          : "Invitation saved in Callit. Email wasn’t sent. Copy the invite link and share it directly.",
      );
    });
  }
  function start() {
    action.mutate(async () => {
      await request(path + "/start", {});
      setNotice("");
    });
  }
  function leave() {
    action.mutate(async () => {
      await request(path + "/leave", {});
      close();
    });
  }
  function answer(i: number) {
    if (!q) return;
    action.mutate(async () => {
      const result = await request<{ correct: boolean; correctIndex: number }>(path + "/answer", {
        index: q.index,
        pickedIndex: Date.now() < deadline ? i : null,
      });
      setAnswered(q.index);
      setNotice(
        result.correct
          ? `Question ${q.index + 1} · Correct!`
          : `Question ${q.index + 1} · Correct answer · ${q.options[result.correctIndex]}`,
      );
    });
  }
  return {
    money,
    room,
    action,
    s,
    q,
    notice,
    setNotice,
    answered,
    ended,
    left,
    me,
    invite,
    start,
    leave,
    answer,
  };
}
