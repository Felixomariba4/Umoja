export const CAMPAIGN_CATEGORIES = [
  "Wedding",
  "Graduation",
  "Birthday",
  "Anniversary",
  "Retirement",
  "Initiation",
  "Funeral & burial",
  "Medical & health",
  "Education & school fees",
  "Community & faith",
  "Business & chama",
  "Emergency & relief",
  "Other",
] as const;

export type CampaignCategory = (typeof CAMPAIGN_CATEGORIES)[number];
export type CategoryLocale = "en" | "sw";

export const CATEGORY_GROUPS: ReadonlyArray<{
  label: Record<CategoryLocale, string>;
  categories: ReadonlyArray<CampaignCategory>;
}> = [
  {
    label: { en: "Celebrations & milestones", sw: "Sherehe na hatua muhimu" },
    categories: ["Wedding", "Graduation", "Birthday", "Anniversary", "Retirement", "Initiation"],
  },
  {
    label: { en: "Care, education & community", sw: "Huduma, elimu na jamii" },
    categories: [
      "Funeral & burial",
      "Medical & health",
      "Education & school fees",
      "Community & faith",
      "Business & chama",
      "Emergency & relief",
    ],
  },
];

export const CATEGORY_LABELS: Record<CampaignCategory | "All", Record<CategoryLocale, string>> = {
  All: { en: "All", sw: "Zote" },
  Wedding: { en: "Wedding", sw: "Harusi" },
  Graduation: { en: "Graduation", sw: "Mahafali" },
  Birthday: { en: "Birthday", sw: "Siku ya kuzaliwa" },
  Anniversary: { en: "Anniversary", sw: "Maadhimisho" },
  Retirement: { en: "Retirement", sw: "Kustaafu" },
  Initiation: { en: "Initiation", sw: "Jando na unyago" },
  "Funeral & burial": { en: "Funeral & burial", sw: "Mazishi na rambirambi" },
  "Medical & health": { en: "Medical & health", sw: "Matibabu na afya" },
  "Education & school fees": { en: "Education & school fees", sw: "Elimu na karo" },
  "Community & faith": { en: "Community & faith", sw: "Jamii na imani" },
  "Business & chama": { en: "Business & chama", sw: "Biashara na chama" },
  "Emergency & relief": { en: "Emergency & relief", sw: "Dharura na msaada" },
  Other: { en: "Other", sw: "Nyingine" },
};

export interface CategoryMeta {
  image: string;
  description: Record<CategoryLocale, string>;
}

export const CATEGORY_DETAILS: Record<CampaignCategory | "All", CategoryMeta> = {
  All: {
    image: "/categories/all.svg",
    description: {
      en: "Browse every active celebration and community harambee across Kenya.",
      sw: "Tazama sherehe zote na harambee za jamii kote nchini Kenya.",
    },
  },
  Wedding: {
    image: "/categories/wedding.jpg",
    description: {
      en: "Weddings, ruracio, dowry negotiations, and reception support.",
      sw: "Harusi, ruracio, mahari, na maandalizi ya sherehe.",
    },
  },
  Graduation: {
    image: "/categories/graduation.jpg",
    description: {
      en: "University, college, or TVET graduation celebrations and milestones.",
      sw: "Sherehe za mahafali za chuo kikuu, chuo cha ufundi, au shule.",
    },
  },
  Birthday: {
    image: "/categories/birthday.jpg",
    description: {
      en: "Milestone birthdays, family gatherings, and surprise celebrations.",
      sw: "Sherehe za siku ya kuzaliwa na mikusanyiko ya familia.",
    },
  },
  Anniversary: {
    image: "/categories/anniversary.jpg",
    description: {
      en: "Marriage, family, or community milestone anniversaries.",
      sw: "Maadhimisho ya ndoa, familia, au hatua muhimu za jamii.",
    },
  },
  Retirement: {
    image: "/categories/retirement.jpg",
    description: {
      en: "Honoring years of service with a warm send-off gift or gathering.",
      sw: "Kusherehekea miaka ya utumishi kwa zawadi au hafla ya kuagana.",
    },
  },
  Initiation: {
    image: "/categories/initiation.svg",
    description: {
      en: "Cultural rites of passage and coming-of-age ceremonies (with family consent).",
      sw: "Sherehe za kitamaduni za kuvuka hatua ya maisha (kwa idhini ya familia).",
    },
  },
  "Funeral & burial": {
    image: "/categories/funeral.jpg",
    description: {
      en: "Dignified funeral, transport, and bereavement support (requires family consent).",
      sw: "Msaada wa mazishi, usafiri, na rambirambi (kwa idhini ya familia).",
    },
  },
  "Medical & health": {
    image: "/categories/medical.jpg",
    description: {
      en: "Hospital bills, surgery, medication, and urgent medical care.",
      sw: "Gharama za hospitali, upasuaji, dawa, na matibabu ya dharura.",
    },
  },
  "Education & school fees": {
    image: "/categories/education.jpg",
    description: {
      en: "Tuition, school fees, books, uniforms, and student scholarships.",
      sw: "Karo ya shule, ada za masomo, vitabu, sare, na ufadhili wa wanafunzi.",
    },
  },
  "Community & faith": {
    image: "/categories/community.jpg",
    description: {
      en: "Church, mosque, borehole, and neighborhood harambee projects.",
      sw: "Miradi ya kanisa, msikiti, maji, na maendeleo ya jamii.",
    },
  },
  "Business & chama": {
    image: "/categories/business.jpg",
    description: {
      en: "Lawful small business capital, tools, and chama group initiatives.",
      sw: "Mtaji halali wa biashara ndogo, vifaa, na miradi ya chama.",
    },
  },
  "Emergency & relief": {
    image: "/categories/emergency.jpg",
    description: {
      en: "Urgent fire, flood, housing, or sudden crisis recovery support.",
      sw: "Msaada wa dharura kwa moto, mafuriko, makazi, au majanga ya ghafla.",
    },
  },
  Other: {
    image: "/categories/other.svg",
    description: {
      en: "Any other lawful Kenyan celebration or community cause (enter a custom name).",
      sw: "Sababu nyingine halali ya sherehe au jamii (weka jina lako maalumu).",
    },
  },
};

/** Returns the image path and localized description for a category. */
export function getCategoryInfo(category: string, locale: CategoryLocale): { image: string; description: string } {
  if (category in CATEGORY_DETAILS) {
    const meta = CATEGORY_DETAILS[category as keyof typeof CATEGORY_DETAILS];
    return { image: meta.image, description: meta.description[locale] };
  }
  return { image: CATEGORY_DETAILS.Other.image, description: CATEGORY_DETAILS.Other.description[locale] };
}

/** Returns the localized display label for a campaign category, preferring a custom name for "Other". */
export function getCategoryLabel(category: string, locale: CategoryLocale, customCategory?: string): string {
  const custom = customCategory?.trim();
  if (category === "Other" && custom) return custom;
  if (category in CATEGORY_LABELS) {
    return CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS][locale];
  }
  return category;
}

/** Normalizes category + customCategory pairs, clearing customCategory unless category is "Other". */
export function resolveCategoryFields(
  category: CampaignCategory,
  customCategory?: string,
): { category: CampaignCategory; customCategory?: string } {
  const trimmed = customCategory?.trim();
  if (category === "Other") {
    return { category, customCategory: trimmed || undefined };
  }
  return { category, customCategory: undefined };
}

/** Validates that a custom name of at least 2 characters is supplied when category is "Other". */
export function isValidCategorySelection(category: string, customCategory?: string): boolean {
  if (category !== "Other") return true;
  const trimmed = customCategory?.trim() ?? "";
  return trimmed.length >= 2 && trimmed.length <= 80;
}
