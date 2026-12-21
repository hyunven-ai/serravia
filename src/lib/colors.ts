const COLOR_MAP: Record<string, string> = {
  sand: "#DFD3C3",
  krem: "#EAE2D6",
  cream: "#EAE2D6",
  ivory: "#F7F4EC",
  gading: "#F7F4EC",
  putih: "#FAF9F6",
  white: "#FAF9F6",
  natural: "#D6CBB8",
  oatmeal: "#D8CEBE",
  camel: "#B8946B",
  taupe: "#9A8B7A",
  coklat: "#6F4E37",
  brown: "#6F4E37",
  espresso: "#3B2820",
  hitam: "#1C1917",
  black: "#1C1917",
  charcoal: "#373532",
  abu: "#9E9B95",
  grey: "#9E9B95",
  sage: "#9CAF9C",
  olive: "#6E7351",
  navy: "#1F2A44",
};

export function colorHex(name: string): string {
  const key = name.trim().toLowerCase();
  for (const [k, hex] of Object.entries(COLOR_MAP)) {
    if (key.includes(k)) return hex;
  }
  return "#C8BFB0";
}
