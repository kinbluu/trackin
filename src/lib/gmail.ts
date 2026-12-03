const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const TOKEN_KEY = "trackin.gmail.token";
const AUTO_SENDER = import.meta.env.VITE_GMAIL_AUTO_SENDER?.trim().toLowerCase() ?? "";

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
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode: "popup";
    callback: (response: { code?: string; error?: string }) => void;
    error_callback: () => void;
  }) => { requestCode: () => void };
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
  headers?: { name: string; value: string }[];
  parts?: MessagePart[];
};

type Message = {
  payload?: MessagePart;
};

export type Notification = {
  id: string;
  text: string;
  html: boolean;
  from: string;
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

export function acceptGmailToken(accessToken: string, expiresIn = 3600) {
  cached = { accessToken, expiresAt: Date.now() + expiresIn * 1000 };
}

export function clearGmailToken() {
  cached = null;
}

export async function requestGmailCode(): Promise<string> {
  const clientId = CLIENT_ID;
  if (!clientId) throw new Error("Google Client ID belum diset.");
  await loadGis();
  return new Promise((resolve, reject) => {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) {
      reject(new Error("Google Identity Services tidak termuat."));
      return;
    }
    oauth.initCodeClient({
      client_id: clientId,
      scope: SCOPE,
      ux_mode: "popup",
      callback: (response) => response.code
        ? resolve(response.code)
        : reject(new Error("Izin baca Gmail belum diberikan.")),
      error_callback: () => reject(new Error("Jendela izin Gmail ditutup atau diblokir.")),
    }).requestCode();
  });
}

export function loadGis(): Promise<void> {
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

export async function fetchNotifications(
  query: string,
  limit = 20,
  automatic?: { seen: ReadonlySet<string>; accessToken: string },
): Promise<Notification[]> {
  const accessToken = automatic?.accessToken ?? gmailToken()?.accessToken;
  if (!accessToken) throw new Error("Gmail belum terhubung");

  const listUrl =
    "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=" +
    String(limit) +
    "&q=" +
    encodeURIComponent(query + (automatic
      ? " from:" + (/^[^\s@]+@[a-z0-9.-]+$/.test(AUTO_SENDER) ? AUTO_SENDER : "bankmandiri.co.id")
      : ""));

  const headers = { Authorization: "Bearer " + accessToken };
  const ids: string[] = [];
  let nextPage: string | undefined;
  do {
    const url = nextPage ? listUrl + "&pageToken=" + encodeURIComponent(nextPage) : listUrl;
    const listResponse = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
    if (!listResponse.ok) throw new Error("Gmail menolak permintaan: " + listResponse.status);
    const list: { messages?: { id: string }[]; nextPageToken?: string } = await listResponse.json();
    for (const { id } of list.messages ?? []) if (!automatic?.seen.has(id)) ids.push(id);
    nextPage = list.nextPageToken;
  } while (automatic && nextPage);

  const notifications: Notification[] = [];
  for (let first = 0; first < ids.length; first += 10) {
    const batch = await Promise.all(ids.slice(first, first + 10).map(async (id) => {
      const messageResponse = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/" +
          id +
          "?format=full",
        { headers, signal: AbortSignal.timeout(15_000) },
      );
      if (!messageResponse.ok) {
        if (messageResponse.status === 404) return null;
        throw new Error("Email tidak bisa dibaca: " + messageResponse.status);
      }
      const { payload } = (await messageResponse.json()) as Message;
      const content = extractContent(payload);
      if (!content) return null;
      const from = payload?.headers?.find(
        (header) => header.name.toLowerCase() === "from",
      )?.value ?? "";
      return { ...content, id, from };
    }));
    notifications.push(...batch.filter((item) => item !== null));
  }
  return notifications;
}

export function isAutomaticSender(from: string) {
  const address = (/<([^<>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
  return AUTO_SENDER ? address === AUTO_SENDER : /^[^\s@]+@(?:[a-z0-9-]+\.)*bankmandiri\.co\.id$/.test(address);
}

function extractContent(part?: MessagePart): Pick<Notification, "text" | "html"> | null {
  if (!part) return null;
  const text = part.body?.data ? decode(part.body.data).trim() : "";
  if (text && part.mimeType === "text/plain") return { text, html: false };
  if (text && part.mimeType === "text/html") {
    const extracted = htmlToText(text);
    return extracted ? { text: extracted, html: true } : null;
  }
  const children = part.parts?.map(extractContent).filter((item) => item !== null);
  return children?.find((item) => !item.html) ?? children?.[0] ?? null;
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

function htmlToText(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  const { content } = template;
  content.querySelectorAll("style, script, title, noscript").forEach((node) => node.remove());
  content.querySelectorAll("br").forEach((node) => node.replaceWith("\n"));
  content.querySelectorAll("td, th").forEach((node) => node.append("\t"));
  content.querySelectorAll("address, div, h1, h2, h3, li, p, tr").forEach((node) => {
    node.prepend("\n");
    node.append("\n");
  });
  return (content.textContent ?? "")
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
