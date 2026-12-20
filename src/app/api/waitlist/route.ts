import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/server";

const Body = z.object({
  email: z.email().max(254),
  source: z.string().max(40).optional(),
});

/** Simpan email waitlist dari halaman coming soon ke tabel waitlist_subscribers. */
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Email tidak valid" }, { status: 400 });

  const sb = getServiceSupabase();
  if (!sb) return NextResponse.json({ error: "Database belum dikonfigurasi" }, { status: 503 });

  const { error } = await sb
    .from("waitlist_subscribers")
    .upsert({ email: parsed.data.email.toLowerCase(), source: parsed.data.source ?? "coming-soon" }, { onConflict: "email", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Gagal menyimpan" }, { status: 502 });
  return NextResponse.json({ ok: true });
}
