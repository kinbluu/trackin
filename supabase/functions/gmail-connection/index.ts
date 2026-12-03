import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const env = (name: string) => Deno.env.get(name) ?? "";
const origin = env("TRACKIN_APP_ORIGIN");
const owner = env("TRACKIN_GMAIL_OWNER_EMAIL").trim().toLowerCase();
const scope = "https://www.googleapis.com/auth/gmail.readonly";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decode(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}

async function key() {
  const bytes = decode(env("TRACKIN_GMAIL_TOKEN_KEY"));
  if (bytes.length !== 32) throw new Error("Invalid token encryption key");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(token: string, userId: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(userId) },
    await key(),
    encoder.encode(token),
  );
  return encode(iv) + "." + encode(new Uint8Array(encrypted));
}

async function unseal(ciphertext: string, userId: string) {
  const [iv, token] = ciphertext.split(".");
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(iv), additionalData: encoder.encode(userId) },
    await key(),
    decode(token),
  );
  return decoder.decode(decrypted);
}

type GoogleToken = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
};

async function getGoogleToken(params: Record<string, string>): Promise<GoogleToken> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      ...params,
      client_id: env("TRACKIN_GOOGLE_CLIENT_ID"),
      client_secret: env("TRACKIN_GOOGLE_CLIENT_SECRET"),
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const failure: GoogleToken = await response.json().catch(() => ({}));
    return { error: failure.error ?? "google" };
  }
  return await response.json();
}

Deno.serve(async (request) => {
  if (!origin || request.headers.get("origin") !== origin) {
    return new Response(null, { status: 403 });
  }
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const reply = (body: object, status = 200) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply({ error: "method" }, 405);

  const jwt = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!jwt) return reply({ error: "unauthorized" }, 401);
  if (!owner || !env("TRACKIN_GOOGLE_CLIENT_ID") || !env("TRACKIN_GOOGLE_CLIENT_SECRET")) {
    return reply({ error: "configuration" }, 503);
  }

  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await db.auth.getUser(jwt);
    if (authError || !user) return reply({ error: "unauthorized" }, 401);
    if (user.email?.toLowerCase() !== owner) return reply({ error: "owner" }, 403);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("action" in body)) {
      return reply({ error: "request" }, 400);
    }
    const connections = db.from("gmail_connections");
    const { data: saved, error: readError } = await connections
      .select("refresh_token").eq("user_id", user.id).maybeSingle();
    if (readError) throw readError;

    if (body.action === "connect") {
      if (!("code" in body) || typeof body.code !== "string" || !body.code || body.code.length > 2048) {
        return reply({ error: "request" }, 400);
      }
      const token = await getGoogleToken({
        grant_type: "authorization_code",
        redirect_uri: origin,
        code: body.code,
      });
      if (!token.access_token || !token.scope?.split(" ").includes(scope)) {
        return reply({ error: "consent" }, 400);
      }
      const profile = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
        headers: { Authorization: "Bearer " + token.access_token },
        signal: AbortSignal.timeout(12_000),
      });
      if (!profile.ok) return reply({ error: "profile" }, 502);
      const { emailAddress } = await profile.json();
      if (typeof emailAddress !== "string" || emailAddress.toLowerCase() !== owner) {
        return reply({ error: "gmail_account" }, 403);
      }
      if (!token.refresh_token && !saved) return reply({ error: "refresh_missing" }, 409);
      if (token.refresh_token) {
        const { error } = await connections.upsert({
          user_id: user.id,
          refresh_token: await seal(token.refresh_token, user.id),
        });
        if (error) throw error;
      }
      return reply({ connected: true, accessToken: token.access_token, expiresIn: token.expires_in });
    }

    if (body.action === "disconnect") {
      if (saved) {
        const revoke = await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          body: new URLSearchParams({ token: await unseal(saved.refresh_token, user.id) }),
          signal: AbortSignal.timeout(12_000),
        });
        if (!revoke.ok && revoke.status !== 400) return reply({ error: "google" }, 502);
        const { error } = await connections.delete().eq("user_id", user.id).eq("refresh_token", saved.refresh_token);
        if (error) throw error;
      }
      return reply({ connected: false });
    }

    if (body.action !== "token") return reply({ error: "request" }, 400);
    if (!saved) return reply({ connected: false });
    const token = await getGoogleToken({
      grant_type: "refresh_token",
      refresh_token: await unseal(saved.refresh_token, user.id),
    });
    if (token.error === "invalid_grant") {
      const { error } = await connections.delete().eq("user_id", user.id).eq("refresh_token", saved.refresh_token);
      if (error) throw error;
      return reply({ connected: false, reconnect: true });
    }
    if (!token.access_token) return reply({ error: "google" }, 502);
    return reply({ connected: true, accessToken: token.access_token, expiresIn: token.expires_in });
  } catch {
    return reply({ error: "service" }, 503);
  }
});
