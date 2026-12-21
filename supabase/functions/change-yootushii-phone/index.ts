import "jsr:@supabase/functions-js/edge-runtime.d.ts";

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

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const origin = request.headers.get("origin");
  if (origin && origin !== allowedOrigin) return json(403, { error: "Origen no autorizado." });
  if (request.method !== "POST") return json(405, { error: "Método no permitido." });
  if (!(request.headers.get("authorization") || "").toLowerCase().startsWith("bearer ")) {
    return json(401, { error: "Inicia sesión para cambiar tu número." });
  }

  // Phone changes must use the authenticated browser client so Supabase Auth
  // can send and verify the phone_change OTP in the user's existing session.
  // This endpoint deliberately performs no account mutation.
  return json(410, {
    error: "Usa la sesión autenticada de YootushiiApp para solicitar el código de cambio de número."
  });
});
