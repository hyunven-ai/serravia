import { NextResponse, type NextRequest } from "next/server";

export const PREVIEW_COOKIE = "serravia_preview";

/** Buka /api/preview?token=<PREVIEW_TOKEN> untuk melihat toko saat mode coming soon aktif. ?off=1 untuk keluar. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const res = NextResponse.redirect(new URL("/", url));
  if (url.searchParams.get("off")) {
    res.cookies.delete(PREVIEW_COOKIE);
    return res;
  }
  const token = process.env.PREVIEW_TOKEN;
  if (!token || url.searchParams.get("token") !== token) {
    return NextResponse.json({ error: "Token salah" }, { status: 401 });
  }
  res.cookies.set(PREVIEW_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 30, path: "/" });
  return res;
}
