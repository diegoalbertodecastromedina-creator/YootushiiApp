import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://diegoalbertodecastromedina-creator.github.io",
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
  if (request.method !== "POST") return json(405, { error: "Método no permitido." });

  const origin = request.headers.get("origin");
  if (origin && origin !== corsHeaders["Access-Control-Allow-Origin"]) {
    return json(403, { error: "Origen no autorizado." });
  }

  const match = (request.headers.get("authorization") || "").match(/^Bearer\\s+(.+)$/i);
  if (!match) return json(401, { error: "Debes iniciar sesión nuevamente." });
  const token = match[1];

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: "La función no tiene la configuración segura del servidor." });
  }

  let claims: Record<string, unknown>;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(atob(payload)) as Record<string, unknown>;
  } catch {
    return json(401, { error: "La sesión no es válida." });
  }
  const issuedAt = Number(claims.iat) * 1000;
  const age = Date.now() - issuedAt;
  if (!Number.isFinite(issuedAt) || age < -60_000 || age > 10 * 60_000) {
    return json(401, { error: "Por seguridad, verifica de nuevo tu número antes de eliminar la cuenta." });
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json(400, { error: "Solicitud inválida." }); }
  if (body.confirmation !== "ELIMINAR") {
    return json(400, { error: "Escribe ELIMINAR para confirmar esta acción." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json(401, { error: "No pudimos validar tu sesión. Vuelve a entrar." });

  const userId = userData.user.id;
  const { data: profile } = await admin.from("yootushii_profiles")
    .select("avatar_path").eq("user_id", userId).maybeSingle();

  if (profile?.avatar_path && profile.avatar_path.startsWith(userId + "/") && !profile.avatar_path.includes("..")) {
    const { error: storageError } = await admin.storage.from("yootushii-avatars").remove([profile.avatar_path]);
    if (storageError && !/bucket not found|not found/i.test(storageError.message)) {
      return json(500, { error: "No se pudieron limpiar los archivos de tu perfil. La cuenta sigue intacta." });
    }
  }

  const { error: revokeError } = await admin.auth.admin.signOut(token, "global");
  if (revokeError) return json(500, { error: "No pudimos cerrar las sesiones de tu cuenta. No se eliminó ningún dato." });

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return json(500, { error: "No se pudo completar la eliminación." });
  return json(200, { success: true, message: "La cuenta y los datos asociados de YootushiiApp fueron eliminados." });
});
