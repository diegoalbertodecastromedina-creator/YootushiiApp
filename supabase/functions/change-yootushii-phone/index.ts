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

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json(400, { error: "Solicitud inválida." }); }

  const newPhone = normalizePhone(body.newPhone);
  if (!newPhone) return json(400, { error: "Escribe el nuevo número con código internacional, por ejemplo +573001234567." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !publishableKey) {
    return json(500, { error: "Falta la configuración segura del servidor." });
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${match[1]}` } }
  });
  const { data: current, error: currentError } = await userClient.auth.getUser(match[1]);
  if (currentError || !current.user) {
    return json(401, { error: "No pudimos validar tu cuenta. Vuelve a iniciar sesión." });
  }
  if (newPhone === current.user.phone) return json(400, { error: "Ese ya es tu número actual." });

  // Supabase sends a phone_change OTP to the new number. Do not use the
  // service-role admin API or mark phone_confirmed: ownership must be proven.
  const { data, error } = await userClient.auth.updateUser({ phone: newPhone });
  if (error) {
    const message = /already|unique|duplicate/i.test(error.message)
      ? "Ese número ya está asociado a otra cuenta."
      : "No se pudo enviar el código al nuevo número. Tu cuenta y conversaciones siguen intactas.";
    return json(400, { error: message });
  }

  return json(200, {
    success: true,
    verificationRequired: true,
    message: "Enviamos un código al nuevo número. Verifícalo para completar el cambio y conservar tu cuenta.",
    userId: data.user?.id || current.user.id
  });
});
