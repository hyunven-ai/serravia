/**
 * Deskripsi dari form produk Tokol menggabungkan cerita, atribut ("Bahan: ...") dan ukuran
 * ("Ukuran:" lalu satu baris per ukuran) dalam satu teks. Di sini dipisah lagi supaya bisa
 * ditampilkan sebagai paragraf, daftar, dan tabel. Teks yang tidak cocok polanya tetap jadi paragraf.
 */
export type SizeTable = { columns: string[]; rows: string[][] };

export type ParsedStory = {
  paragraphs: string[];
  specs: { label: string; value: string }[];
  sizes: SizeTable | null;
  /** Baris ukuran asli, untuk mengenali catatan ukuran yang isinya sama. */
  sizeLines: string[];
};

const SPEC_LINE = /^([\p{L}][\p{L} /&-]{1,30}):\s+(\S.*)$/u;

/** "SPANDEK RAYON PREMIUM" menjadi "Spandek rayon premium"; teks biasa tidak diubah. */
export function tidyCase(text: string): string {
  const t = text.trim();
  if (t.length < 5 || t !== t.toUpperCase() || t === t.toLowerCase()) return t;
  const lower = t.toLowerCase();
  return lower.replace(/\p{L}/u, (c) => c.toUpperCase());
}

/** "76-100cm" menjadi "76–100 cm"; angka tanpa satuan dianggap sentimeter. */
function tidyMeasure(text: string): string {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?\s*(?:cm)?$/i);
  return m ? `${m[1]}${m[2] ? `–${m[2]}` : ""} cm` : text.trim();
}

function parseSizes(lines: string[]): SizeTable | null {
  const columns: string[] = [];
  const parsed: { size: string; cells: Map<string, string> }[] = [];
  for (const line of lines) {
    const row = line.match(/^([^:]{1,30}):\s*(.+)$/);
    if (!row) return null;
    const cells = new Map<string, string>();
    for (const part of row[2].split(/,\s+/)) {
      const cell = part.match(/^(\D+?)\s+(\d.*)$/);
      if (!cell) return null;
      const label = cell[1].charAt(0).toUpperCase() + cell[1].slice(1);
      if (!columns.includes(label)) columns.push(label);
      cells.set(label, tidyMeasure(cell[2]));
    }
    parsed.push({ size: row[1].trim(), cells });
  }
  if (!parsed.length) return null;
  return {
    columns: ["Ukuran", ...columns],
    rows: parsed.map((r) => [r.size, ...columns.map((c) => r.cells.get(c) ?? "–")]),
  };
}

export function parseStory(story: string): ParsedStory {
  const out: ParsedStory = { paragraphs: [], specs: [], sizes: null, sizeLines: [] };
  for (const block of story.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (/^ukuran:$/i.test(lines[0]) && lines.length > 1) {
      const sizes = parseSizes(lines.slice(1));
      if (sizes) {
        out.sizes = sizes;
        out.sizeLines = lines.slice(1);
        continue;
      }
    }
    const specs = lines.map((l) => l.match(SPEC_LINE));
    if (specs.every((m) => m !== null)) {
      for (const m of specs) out.specs.push({ label: m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase(), value: tidyCase(m[2]) });
      continue;
    }
    out.paragraphs.push(lines.join(" "));
  }
  return out;
}
