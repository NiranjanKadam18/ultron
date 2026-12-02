import crypto from "crypto";
import { cookies } from "next/headers";

export const GOOGLE_COOKIE_NAME = "ultron_google_session";

export const READ_ONLY_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
];

export const CALENDAR_WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const YOUTUBE_WRITE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";

export interface StoredGoogleSession {
  access_token: string;
  refresh_token?: string;
  expiry_date: number;
  scope: string;
  user?: {
    name?: string;
    email?: string;
    picture?: string;
  };
}

function getEncryptionKey(): Buffer {
  const secret = process.env.AUTH_SECRET || "ultron-fallback-dev-secret-do-not-use-prod";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSession(session: StoredGoogleSession): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(session);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptSession(token: string): StoredGoogleSession | null {
  try {
    const buf = Buffer.from(token, "base64url");
    if (buf.length < 28) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const encrypted = buf.subarray(28);
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8")) as StoredGoogleSession;
  } catch {
    return null;
  }
}

export function getRedirectUri(origin?: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || origin || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  return `${base}/api/auth/callback`;
}

export function buildGoogleAuthUrl(options: {
  origin?: string;
  upgrade?: "calendar" | "youtube" | "all" | null;
  state: string;
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const scopes = [...READ_ONLY_SCOPES];
  if (options.upgrade === "calendar" || options.upgrade === "all") {
    scopes.push(CALENDAR_WRITE_SCOPE);
  }
  if (options.upgrade === "youtube" || options.upgrade === "all") {
    scopes.push(YOUTUBE_WRITE_SCOPE);
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(options.origin),
    response_type: "code",
    scope: scopes.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state: options.state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function getValidGoogleSession(): Promise<StoredGoogleSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GOOGLE_COOKIE_NAME)?.value;
  if (!raw) return null;

  const session = decryptSession(raw);
  if (!session) return null;

  // Refresh if expiring within 2 minutes
  if (session.expiry_date && Date.now() > session.expiry_date - 120_000 && session.refresh_token) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) return session;

    try {
      const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: session.refresh_token,
          grant_type: "refresh_token",
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const updated: StoredGoogleSession = {
          ...session,
          access_token: data.access_token,
          expiry_date: Date.now() + (data.expires_in || 3600) * 1000,
          scope: data.scope || session.scope,
        };
        try {
          cookieStore.set(GOOGLE_COOKIE_NAME, encryptSession(updated), {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 60 * 60 * 24 * 30,
          });
        } catch {
          // Cookie mutation may fail in read-only contexts; return updated token anyway
        }
        return updated;
      }
    } catch {
      return session;
    }
  }

  return session;
}

export function hasScope(session: StoredGoogleSession | null, scope: string): boolean {
  if (!session?.scope) return false;
  return session.scope.split(/\s+/).includes(scope);
}
