import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { buildGoogleAuthUrl } from "@/lib/google-auth";

export async function GET(req: NextRequest) {
  try {
    const upgradeParam = req.nextUrl.searchParams.get("upgrade");
    const upgrade =
      upgradeParam === "calendar" || upgradeParam === "youtube" || upgradeParam === "all"
        ? upgradeParam
        : null;

    const state = crypto.randomBytes(16).toString("hex");
    const origin = req.nextUrl.origin;
    const url = buildGoogleAuthUrl({ origin, upgrade, state });

    const res = NextResponse.redirect(url);
    res.cookies.set("ultron_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return res;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "OAuth configuration error";
    return NextResponse.redirect(
      new URL(`/google?error=${encodeURIComponent(msg)}`, req.nextUrl.origin)
    );
  }
}
