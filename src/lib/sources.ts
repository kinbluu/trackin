export type Source = {
  id: string;
  label: string;
  keywords: string[];
};

export const SOURCES: Source[] = [
  {
    id: "mandiri",
    label: "Mandiri",
    keywords: ["mandiri", "livin", "livin by mandiri"],
  },
  { id: "bca", label: "BCA", keywords: ["bca", "blu by bca", "mybca"] },
  { id: "bri", label: "BRI", keywords: ["bri", "brimo", "briva"] },
  { id: "bni", label: "BNI", keywords: ["bni", "wondr"] },
  { id: "permata", label: "Permata", keywords: ["permata", "permata mobile"] },
  { id: "cimb", label: "CIMB Niaga", keywords: ["cimb", "octo", "octoclicks"] },
  { id: "jago", label: "Jago", keywords: ["jago"] },
  { id: "seabank", label: "SeaBank", keywords: ["seabank", "sea bank"] },
  { id: "jenius", label: "Jenius", keywords: ["jenius"] },
  { id: "btpn", label: "BTPN", keywords: ["btpn"] },
  { id: "gopay", label: "GoPay", keywords: ["gopay", "go-pay", "gojek"] },
  { id: "ovo", label: "OVO", keywords: ["ovo"] },
  { id: "dana", label: "DANA", keywords: ["dana"] },
  {
    id: "shopeepay",
    label: "ShopeePay",
    keywords: ["shopeepay", "shopee pay", "spay"],
  },
  { id: "linkaja", label: "LinkAja", keywords: ["linkaja"] },
  { id: "astrapay", label: "AstraPay", keywords: ["astrapay"] },
  {
    id: "kartu",
    label: "Kartu kredit",
    keywords: ["kartu kredit", "credit card"],
  },
  { id: "qris", label: "QRIS", keywords: ["qris"] },
  { id: "manual", label: "Manual", keywords: [] },
  { id: "lain", label: "Lainnya", keywords: [] },
];

export function sourceLabel(id: string): string {
  return SOURCES.find((source) => source.id === id)?.label ?? id;
}

export function detectSource(
  text: string,
  custom: Record<string, string> = {},
): string {
  for (const [keyword, source] of Object.entries(custom)) {
    const needle = keyword.trim().toLowerCase();
    if (source !== "manual" && needle && text.toLowerCase().includes(needle)) return source;
  }

  const lower = text.toLowerCase();
  for (const source of SOURCES) {
    for (const keyword of source.keywords) {
      if (matches(text, lower, keyword)) return source.id;
    }
  }
  return "lain";
}

// Nama pendek seperti "dana", "ovo", "bca" juga kata biasa dalam bahasa Indonesia,
// jadi hanya bentuk kapital ("DANA", "OVO", "BCA") yang dihitung sebagai penanda sumber.
function matches(raw: string, lower: string, keyword: string): boolean {
  if (keyword.length >= 5 || keyword.includes(" "))
    return lower.includes(keyword);
  const capitalised = keyword.charAt(0).toUpperCase() + keyword.slice(1);
  const forms = [keyword.toUpperCase(), capitalised].join("|");
  return new RegExp("(^|[^A-Za-z])(" + forms + ")([^A-Za-z]|$)").test(raw);
}

/** The sources as the items a Select takes. */
export const SOURCE_ITEMS = SOURCES.filter((source) => source.id !== "manual")
  .map((source) => ({ value: source.id, label: source.label }));
