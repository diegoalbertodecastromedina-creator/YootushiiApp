import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });
    }

    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const publishableKey = publishableKeys.default || Deno.env.get("SUPABASE_ANON_KEY");
    const secretKey = secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!publishableKey || !secretKey) throw new Error("Supabase server keys are not configured.");

    const url = Deno.env.get("SUPABASE_URL")!;
    const token = authorization.slice("Bearer ".length);
    const userClient = createClient(url, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });

    const body = await req.json();
    const { call_id, conversation_id, recipient_id, mode } = body || {};
    if (![call_id, conversation_id, recipient_id].every(value => typeof value === "string" && uuidPattern.test(value))) {
      return Response.json({ error: "Invalid call identifiers" }, { status: 400, headers: corsHeaders });
    }
    if (mode !== "audio" && mode !== "video") {
      return Response.json({ error: "Invalid call mode" }, { status: 400, headers: corsHeaders });
    }

    // Validate the peer using the existing membership-checked RPC under the caller's JWT.
    const { data: peerId, error: peerError } = await userClient.rpc("vanluc_get_chat_peer", {
      p_conversation_id: conversation_id
    });
    if (peerError || peerId !== recipient_id) {
      return Response.json({ error: "Call recipient is not a member of this conversation" }, { status: 403, headers: corsHeaders });
    }

    const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    // A push can only be emitted for an offer that was already inserted by this caller.
    const { data: offer, error: offerError } = await admin.from("vanluc_call_signals")
      .select("id")
      .eq("call_id", call_id)
      .eq("conversation_id", conversation_id)
      .eq("sender_id", user.id)
      .eq("recipient_id", recipient_id)
      .eq("signal_type", "offer")
      .limit(1)
      .maybeSingle();
    if (offerError || !offer) {
      return Response.json({ error: "No matching outgoing call offer was found" }, { status: 403, headers: corsHeaders });
    }

    const publicKey = "BHpldu7zVYVeZTUGsh4Q3apTs35y6heHgmWGSfieY1xbWHuijJi01WVrUZDLIlYRBjQx9N83wl3szmlkzvYhadE";
    const privateKey = Deno.env.get("YOOTUSHII_VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("YOOTUSHII_VAPID_SUBJECT");
    if (!publicKey || !privateKey || !subject) {
      return Response.json({ error: "Web Push server keys are not configured" }, { status: 503, headers: corsHeaders });
    }

    const { data: callerProfile } = await admin.from("yootushii_profiles")
      .select("full_name, username")
      .eq("user_id", user.id)
      .maybeSingle();
    const callerName = callerProfile?.full_name || callerProfile?.username || "Un contacto";
    const { data: subscriptions, error: subscriptionsError } = await admin.from("yootushii_push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", recipient_id);
    if (subscriptionsError) throw subscriptionsError;
    if (!subscriptions?.length) return Response.json({ sent: 0, reason: "No registered devices" }, { headers: corsHeaders });

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const payload = JSON.stringify({
      type: "incoming-call",
      callId: call_id,
      conversationId: conversation_id,
      mode,
      title: mode === "video" ? "Videollamada entrante · YootushiiApp" : "Llamada entrante · YootushiiApp",
      body: callerName + " te está llamando.",
      url: "./chat.html"
    });

    let sent = 0;
    const staleIds: string[] = [];
    await Promise.all(subscriptions.map(async subscription => {
      try {
        await webpush.sendNotification({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth }
        }, payload, { TTL: 45, urgency: "high" });
        sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) staleIds.push(subscription.id);
        else console.warn("Yootushii push delivery failed:", statusCode || "unknown");
      }
    }));
    if (staleIds.length) {
      await admin.from("yootushii_push_subscriptions").delete().in("id", staleIds);
    }
    return Response.json({ sent, removedExpired: staleIds.length }, { headers: corsHeaders });
  } catch (error) {
    console.error("yootushii-send-call-push:", error);
    return Response.json({ error: "Unable to dispatch call notification" }, { status: 500, headers: corsHeaders });
  }
});
