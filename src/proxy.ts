import { NextResponse, type NextRequest } from "next/server";

/**
 * Mode coming soon: bila COMING_SOON=true, semua halaman toko menampilkan
 * /coming-soon/index.html, kecuali pengunjung punya cookie preview yang valid.
 */
export function proxy(req: NextRequest) {
  if (process.env.COMING_SOON !== "true") return NextResponse.next();
  const token = process.env.PREVIEW_TOKEN;
  if (token && req.cookies.get("serravia_preview")?.value === token) return NextResponse.next();
  return NextResponse.rewrite(new URL("/coming-soon/index.html", req.url));
}

export const config = {
  // Lewati API, aset Next, file statis (yang punya titik), dan folder coming-soon itu sendiri.
  matcher: ["/((?!api|_next|coming-soon|brand|images|favicon.ico|apple-icon.png|robots.txt|sitemap.xml|.*\\..*).*)"],
};
