import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { corsHeaders } from "npm:@supabase/supabase-js@2.119.2/cors";

const projectUrl = Deno.env.get("SUPABASE_URL");
const publishableKeys: Record<string, string> = JSON.parse(
  Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}",
);
const publishableKey = publishableKeys.default ??
  Deno.env.get("SUPABASE_ANON_KEY");
const secretKeys: Record<string, string> = JSON.parse(
  Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}",
);
const secretKey = secretKeys.default ??
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const auth = {
  autoRefreshToken: false,
  detectSessionInUrl: false,
  persistSession: false,
};
const supabaseAdmin = projectUrl && secretKey
  ? createClient(projectUrl, secretKey, { auth })
  : null;

const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function inviteError(status: number, error: string): Response {
  return Response.json({ error }, { status, headers });
}

function readField(value: unknown, maxLength: number): string | null {
  const field = typeof value === "string" ? value.trim() : "";
  return field && field.length <= maxLength ? field : null;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") return inviteError(405, "method_not_allowed");

  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)
    ?.[1];
  if (!token) return inviteError(401, "sign_in_required");
  if (!projectUrl || !publishableKey || !supabaseAdmin) {
    return inviteError(500, "invite_unavailable");
  }

  const supabase = createClient(projectUrl, publishableKey, {
    auth,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser(
    token,
  );
  if (authError?.status && authError.status >= 500) {
    return inviteError(502, "invite_unavailable");
  }
  if (authError || !user) return inviteError(401, "sign_in_required");
  if (!user.invited_at || !user.email_confirmed_at || user.is_anonymous) {
    return inviteError(403, "admin_required");
  }

  const { data: membership, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) {
    console.error("Could not verify the inviter role", roleError.code);
    return inviteError(502, "invite_unavailable");
  }
  if (membership?.role !== "admin") return inviteError(403, "admin_required");

  const input: {
    email?: unknown;
    data?: { first_name?: unknown; last_name?: unknown };
  } | null = await request.json().catch(() => null);
  const email = readField(input?.email, 254);
  const firstName = readField(input?.data?.first_name, 100);
  const lastName = readField(input?.data?.last_name, 100);
  if (!email || !firstName || !lastName) {
    return inviteError(400, "invalid_invitation");
  }

  const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    data: { first_name: firstName, last_name: lastName },
  });
  if (error?.code === "email_exists" || error?.code === "user_already_exists") {
    return inviteError(409, "account_exists");
  }
  if (error?.status === 429) return inviteError(429, "invite_rate_limit");
  if (
    error?.code === "email_address_invalid" ||
    error?.code === "validation_failed"
  ) {
    return inviteError(400, "invalid_invitation");
  }
  if (error) {
    console.error("Could not send the invitation", error.code);
    return inviteError(502, "invite_unavailable");
  }

  return new Response(null, { status: 204, headers });
});
