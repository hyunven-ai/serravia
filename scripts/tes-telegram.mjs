// Cek bot Telegram: npm run telegram:tes
// Tanpa TELEGRAM_CHAT_ID: menampilkan chat ID dari pesan yang sudah dikirim ke bot.
// Dengan TELEGRAM_CHAT_ID: mengirim satu pesan tes. Token tidak pernah ditampilkan.
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const chatIds = (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((s) => s.trim()).filter(Boolean);

async function call(method, body = {}) {
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Tidak bisa menghubungi api.telegram.org. Cek koneksi internet.");
  }
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`Telegram menolak (${res.status}): ${json.description ?? "tanpa keterangan"}`);
  return json.result;
}

async function main() {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN belum diisi di .env.local.");
  const bot = await call("getMe");
  console.log(`Bot terhubung: @${bot.username}`);

  if (chatIds.length === 0) {
    const updates = await call("getUpdates");
    const chats = new Map();
    for (const u of updates) {
      const chat = (u.message ?? u.my_chat_member ?? u.channel_post)?.chat;
      if (chat) chats.set(chat.id, chat.title ?? [chat.first_name, chat.last_name].filter(Boolean).join(" "));
    }
    if (chats.size === 0) {
      console.log(`Belum ada pesan. Buka https://t.me/${bot.username}, tekan Start, lalu jalankan lagi.`);
      return;
    }
    console.log("Isi TELEGRAM_CHAT_ID di .env.local dengan chat ID milikmu:");
    for (const [id, name] of chats) console.log(`  ${id}  (${name})`);
    return;
  }
  for (const id of chatIds) {
    await call("sendMessage", { chat_id: id, text: "✅ Tes berhasil. Notifikasi pesanan serravia.id akan masuk ke sini." });
    console.log(`Pesan tes terkirim ke ${id}.`);
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
