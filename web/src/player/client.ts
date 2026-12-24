import { supabase } from "@/integrations/supabase/client";
import { API_VERSION } from "../../../mobile/lib/lovable-api-version";
export { TOPICS, topicName } from "@/lib/api-schemas/game";

const refreshing = new Map<string, Promise<string>>();

async function renew(token: string, userId: string) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw Error("Sign in again to continue.");
  if (session.access_token !== token) return session.access_token;
  const pending = refreshing.get(token);
  if (pending) return pending;
  const task = supabase.auth
    .refreshSession()
    .then(({ data, error }) => {
      if (error || !data.session || data.session.user.id !== userId)
        throw Error("Sign in again to continue.");
      return data.session.access_token;
    })
    .finally(() => refreshing.delete(token));
  refreshing.set(token, task);
  return task;
}

export async function request<T>(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Sign in again to continue.");
  const send = (token: string) =>
    fetch("/api/public/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "API-Version": API_VERSION,
        "App-Platform": "web",
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const nearExpiry = !!session.expires_at && session.expires_at * 1000 <= Date.now() + 30000;
  const token = nearExpiry
    ? await renew(session.access_token, session.user.id)
    : session.access_token;
  let res = await send(token);
  if (res.status === 401 && !nearExpiry) {
    const fresh = await renew(token, session.user.id);
    // The asset adapter wraps reads in a POST. Never replay a mutation.
    if (
      method === "GET" ||
      (path === "assets" && body && "method" in body && body.method === "GET")
    )
      res = await send(fresh);
    else throw Error("Session refreshed. Check the result before trying again.");
  }
  if (res.status === 401) throw Error("Sign in again to continue.");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Request failed. Try again.");
  return result;
}
export function withInput(path: string, params: object) {
  return path + "?input=" + encodeURIComponent(JSON.stringify(params));
}
