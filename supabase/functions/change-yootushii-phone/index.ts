import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const allowedOrigin = "https://diegoalbertodecastromedina-creator.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

function normalizePhone(value: unknown): string | null {
  const phone = String(value || "").trim().replace(/[\\s().-]/g, "");
  return /^\\+[1-9]\\d{7,14}$/.test(phone) ? phone : null;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Método no permitido." });

  const origin = request.headers.get("origin");
  if (origin && origin !== allowedOrigin) return json(403, { error: "Origen no autorizado." });

  const match = (request.headers.get("authorization") || "").match(/^Bearer\\s+(.+)$/i);
  if (!match) return json(401, { error: "Inicia sesión para cambiar tu número." });
  const accessToken = match[1];

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json(400, { error: "Solicitud inválida." }); }

  const newPhone = normalizePhone(body.newPhone);
  const currentPassword = String(body.currentPassword || "");
  if (!newPhone) return json(400, { error: "Escribe el nuevo número con código internacional, por ejemplo +573001234567." });
  if (currentPassword.length < 8) return json(400, { error: "La contraseña actual no es válida." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return json(500, { error: "Falta la configuración segura del servidor." });
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
  const { data: current, error: currentError } = await userClient.auth.getUser(accessToken);
  if (currentError || !current.user || !current.user.phone) {
    return json(401, { error: "No pudimos validar tu cuenta. Vuelve a iniciar sesión." });
  }

  const passwordCheck = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: verified, error: passwordError } = await passwordCheck.auth.signInWithPassword({
    phone: current.user.phone,
    password: currentPassword
  });
  if (passwordError || verified.user?.id !== current.user.id) {
    return json(401, { error: "La contraseña actual no coincide." });
  }
  if (newPhone === current.user.phone) return json(400, { error: "Ese ya es tu número actual." });

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(
    current.user.id,
    { phone: newPhone, phone_confirm: true }
  );
  if (updateError) {
    const message = /already|unique|duplicate/i.test(updateError.message)
      ? "Ese número ya está asociado a otra cuenta."
      : "No se pudo actualizar el número. Tu cuenta y tus conversaciones siguen intactas.";
    return json(409, { error: message });
  }

  return json(200, {
    success: true,
    message: "Número actualizado. Tu identificador de cuenta y tus conversaciones se conservaron.",
    user: {
      id: updated.user.id,
      phone: updated.user.phone,
      user_metadata: updated.user.user_metadata
    }
  });
});
