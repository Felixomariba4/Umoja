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
