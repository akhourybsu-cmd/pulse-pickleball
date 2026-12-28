// push-send: fan out a single notification payload as web-push to all of a user's endpoints.
// Auth: validates `x-dispatch-secret` header against private.app_config.push_dispatch_secret.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { sendFcmToUser } from "../_shared/fcm.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-dispatch-secret",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_CONTACT = Deno.env.get("VAPID_CONTACT") ?? "mailto:admin@example.com";

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_CONTACT, VAPID_PUBLIC, VAPID_PRIVATE);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Validate dispatch secret
    const provided = req.headers.get("x-dispatch-secret") ?? "";
    const { data: isValidSecret, error: secretErr } = await admin.rpc(
      "is_valid_push_dispatch_secret",
      { p_secret: provided },
    );
    if (secretErr || isValidSecret !== true) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { user_id, title, body: msg, url, tag, priority } = body ?? {};
    if (!user_id || !title) {
      return new Response(JSON.stringify({ error: "user_id and title required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Web push (VAPID / service worker) — skipped when VAPID isn't configured
    // so native still fires.
    let sent = 0;
    const deadIds: string[] = [];
    if (VAPID_PUBLIC && VAPID_PRIVATE) {
      const { data: subs } = await admin
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .eq("user_id", user_id);

      if (subs && subs.length > 0) {
        const payload = JSON.stringify({ title, body: msg ?? "", url: url ?? "/", tag: tag ?? "pulse", priority: priority ?? "normal" });
        await Promise.all(subs.map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
              { TTL: 60 * 60 * 24, urgency: priority === "high" ? "high" : "normal" },
            );
            sent++;
          } catch (err) {
            const status = err && typeof err === "object" && "statusCode" in err ? err.statusCode : 0;
            if (status === 404 || status === 410) deadIds.push(s.id);
          }
        }));
        if (deadIds.length > 0) {
          await admin.from("push_subscriptions").delete().in("id", deadIds);
        }
      }
    }

    // Native push (FCM device tokens) — no-op until Firebase is configured.
    const fcmSent = await sendFcmToUser(admin, user_id, { title, body: msg, url, tag, priority });

    return new Response(JSON.stringify({ sent, fcm: fcmSent, pruned: deadIds.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("push-send error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "internal" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
