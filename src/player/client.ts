import { supabase } from "@/integrations/supabase/client";
import { API_VERSION } from "../../expo/lib/lovable-api-version";
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
export const money = (kobo: number) => naira.format(kobo / 100);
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
export function cents(form: FormData) {
  return Math.round(Number(form.get("amount")) * 100);
}
