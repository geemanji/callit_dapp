import { supabase } from "@/integrations/supabase/client";
import { API_VERSION } from "../../../mobile/lib/lovable-api-version";
export { TOPICS, topicName } from "@/lib/api-schemas/game";

export async function request<T>(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Sign in again to continue.");
  const res = await fetch("/api/public/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + session.access_token,
      "API-Version": API_VERSION,
      "App-Platform": "web",
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Request failed. Try again.");
  return result;
}
export function withInput(path: string, params: object) {
  return path + "?input=" + encodeURIComponent(JSON.stringify(params));
}
