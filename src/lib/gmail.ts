const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const TOKEN_KEY = "trackin.gmail.token";

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
};

type TokenClient = {
  requestAccessToken: (options?: { prompt?: string }) => void;
};

type OAuth2 = {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
  }) => TokenClient;
};

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: OAuth2 } };
  }
}

type StoredToken = {
  accessToken: string;
  expiresAt: number;
};

type MessagePart = {
  mimeType?: string;
  body?: { data?: string };
  parts?: MessagePart[];
};

type Message = {
  payload?: MessagePart;
  snippet?: string;
};

export function gmailConfigured(): boolean {
  return Boolean(CLIENT_ID);
}

// In memory only: the token lives about an hour anyway, and browser storage
// would let any script on the page read a credential.
let cached: StoredToken | null = null;

export function gmailToken(): StoredToken | null {
  if (!cached || cached.expiresAt < Date.now() + 30_000) return null;
  return cached;
}

export function gmailConnected(): boolean {
  return gmailToken() !== null;
}

// Up to the version that kept the token in memory, it lived in localStorage.
// Clear that leftover at startup so an upgraded browser stops carrying it.
export function clearStoredGmailToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be blocked; then there is nothing to clear.
  }
}

export async function connectGmail(): Promise<void> {
  if (!CLIENT_ID)
    throw new Error("VITE_GOOGLE_CLIENT_ID belum diset di .env.local");
  await loadGis();

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error("Google Identity Services tidak termuat"));
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (response) => {
        if (!response.access_token) {
          reject(new Error(response.error ?? "akses ditolak"));
          return;
        }
        cached = {
          accessToken: response.access_token,
          expiresAt: Date.now() + (response.expires_in ?? 3600) * 1000,
        };
        resolve();
      },
    });

    client.requestAccessToken({ prompt: "consent" });
  });
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing =
      document.querySelector<HTMLScriptElement>("script[data-gis]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("gagal memuat Google Identity Services")),
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.gis = "true";
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error("gagal memuat Google Identity Services"));
    document.head.appendChild(script);
  });
}

export async function fetchNotificationTexts(
  query: string,
  limit = 20,
): Promise<string[]> {
  const token = gmailToken();
  if (!token) throw new Error("Gmail belum terhubung");

  const listUrl =
    "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=" +
    String(limit) +
    "&q=" +
    encodeURIComponent(query);

  const listResponse = await fetch(listUrl, {
    headers: { Authorization: "Bearer " + token.accessToken },
  });
  if (!listResponse.ok)
    throw new Error("Gmail menolak permintaan: " + listResponse.status);

  const list = (await listResponse.json()) as { messages?: { id: string }[] };
  const ids = (list.messages ?? []).map((message) => message.id);

  const texts = await Promise.all(
    ids.map(async (id) => {
      const messageResponse = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/" +
          id +
          "?format=full",
        { headers: { Authorization: "Bearer " + token.accessToken } },
      );
      if (!messageResponse.ok) return "";
      const message = (await messageResponse.json()) as Message;
      return extractText(message.payload).trim();
    }),
  );

  return texts.filter(Boolean);
}

export function extractText(part?: MessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data)
    return decode(part.body.data);
  if (part.parts) {
    const plain = part.parts
      .filter((child) => child.mimeType === "text/plain")
      .map((child) => extractText(child))
      .join("\n");
    if (plain.trim()) return plain;
    return part.parts.map((child) => extractText(child)).join("\n");
  }
  if (part.mimeType === "text/html" && part.body?.data)
    return stripHtml(decode(part.body.data));
  return "";
}

function decode(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0),
    );
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");
}
