import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_COOKIE_NAME,
  encryptSession,
  getRedirectUri,
  getValidGoogleSession,
} from "@/lib/google-auth";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const state = req.nextUrl.searchParams.get("state");
  const savedState = req.cookies.get("ultron_oauth_state")?.value;

  if (error) {
    return NextResponse.redirect(
      new URL(`/google?error=${encodeURIComponent(error)}`, req.nextUrl.origin)
    );
  }

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(
      new URL("/google?error=invalid_oauth_state", req.nextUrl.origin)
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL("/google?error=missing_google_credentials", req.nextUrl.origin)
    );
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getRedirectUri(req.nextUrl.origin),
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      return NextResponse.redirect(
        new URL(`/google?error=${encodeURIComponent(errText.slice(0, 120))}`, req.nextUrl.origin)
      );
    }

    const tokens = await tokenRes.json();
    const existing = await getValidGoogleSession();

    let userInfo = existing?.user;
    try {
      const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (userRes.ok) {
        const u = await userRes.json();
        userInfo = { name: u.name, email: u.email, picture: u.picture };
      }
    } catch {
      // Optional userinfo
    }

    const sessionPayload = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token || existing?.refresh_token,
      expiry_date: Date.now() + (tokens.expires_in || 3600) * 1000,
      scope: tokens.scope || existing?.scope || "",
      user: userInfo,
    };

    const res = NextResponse.redirect(new URL("/google?connected=1", req.nextUrl.origin));
    res.cookies.delete("ultron_oauth_state");
    res.cookies.set(GOOGLE_COOKIE_NAME, encryptSession(sessionPayload), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    console.error("OAuth callback error:", err);
    return NextResponse.redirect(
      new URL("/google?error=oauth_exchange_failed", req.nextUrl.origin)
    );
  }
}
