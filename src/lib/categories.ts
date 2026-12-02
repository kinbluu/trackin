export type Category = {
  id: string;
  label: string;
  rules: string[];
};

export const CATEGORIES: Category[] = [
  {
    id: "makan",
    label: "Makan & Minum",
    rules: [
      "indomaret",
      "alfamart",
      "alfamidi",
      "lawson",
      "kopi",
      "cafe",
      "kafe",
      "coffee",
      "resto",
      "restoran",
      "warung",
      "warteg",
      "bakery",
      "makan",
      "gofood",
      "grabfood",
      "shopeefood",
      "kfc",
      "mcd",
      "burger",
      "pizza",
      "bakso",
      "sate",
      "nasi",
      "kuliner",
      "janji jiwa",
      "tomoro",
      "starbucks",
      "chatime",
      "mixue",
    ],
  },
  {
    id: "transport",
    label: "Transport",
    rules: [
      "grab",
      "gojek",
      "goride",
      "gocar",
      "bluebird",
      "taksi",
      "taxi",
      "ojek",
      "bensin",
      "pertamina",
      "shell",
      "parkir",
      "jalan tol",
      "tol ",
      "krl",
      "mrt",
      "lrt",
      "transjakarta",
      "tiket",
      "traveloka",
      "tiket.com",
      "bengkel",
      "servis",
    ],
  },
  {
    id: "belanja",
    label: "Belanja",
    rules: [
      "shopee",
      "tokopedia",
      "lazada",
      "blibli",
      "tiktok shop",
      "uniqlo",
      "zalora",
      "ikea",
      "ace hardware",
      "informa",
      "mr diy",
      "superindo",
      "hypermart",
      "transmart",
      "lotte",
      "belanja",
    ],
  },
  {
    id: "tagihan",
    label: "Tagihan",
    rules: [
      "pln",
      "listrik",
      "token listrik",
      "pdam",
      "indihome",
      "biznet",
      "myrepublic",
      "internet",
      "telkomsel",
      "indosat",
      "smartfren",
      "pulsa",
      "paket data",
      "kuota",
      "bpjs",
      "asuransi",
      "sewa",
      "kos",
      "cicilan",
      "kartu kredit",
      "tagihan",
      "iuran",
    ],
  },
  {
    id: "hiburan",
    label: "Hiburan",
    rules: [
      "netflix",
      "spotify",
      "youtube",
      "disney",
      "viu",
      "vidio",
      "steam",
      "top up game",
      "mobile legends",
      "bioskop",
      "cgv",
      "xxi",
      "cinema",
      "konser",
    ],
  },
  {
    id: "kesehatan",
    label: "Kesehatan",
    rules: [
      "apotek",
      "apotik",
      "kimia farma",
      "guardian",
      "watsons",
      "klinik",
      "dokter",
      "rumah sakit",
      "vitamin",
      "halodoc",
      "alodokter",
    ],
  },
  {
    id: "lain",
    label: "Lain-lain",
    rules: [],
  },
];

export const FALLBACK_CATEGORY = "lain";

export function categorize(text: string): string {
  const haystack = text.toLowerCase();
  for (const category of CATEGORIES) {
    for (const rule of category.rules) {
      if (haystack.includes(rule)) return category.id;
    }
  }
  return FALLBACK_CATEGORY;
}

export function categoryOf(id: string): Category {
  const found = CATEGORIES.find((category) => category.id === id);
  return found ?? CATEGORIES[CATEGORIES.length - 1];
}

/** The categories as the items a Select takes. */
export const CATEGORY_ITEMS = CATEGORIES.map((category) => ({
  value: category.id,
  label: category.label,
}));
