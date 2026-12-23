import { z } from "zod/v4";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(6).max(4096),
});

export async function registerStaff(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 400 });
  const input = credentials.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const { email, password } = input.data;
  const { data: staff, error } = await supabaseAdmin
    .from("staff_emails")
    .select("email")
    .eq("email", email)
    .maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!staff) return new Response(null, { status: 409 });

  // Let Auth enforce uniqueness atomically. Never update an existing password.
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
  });
  if (created.error) {
    if (created.error.code === "email_exists" || created.error.code === "user_already_exists")
      return new Response(null, { status: 409 });
    if (created.error.code === "weak_password") return new Response(null, { status: 422 });
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 201 });
}
