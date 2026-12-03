// Shared labels for the admin traffic-sign screens.

export const SIGN_CATEGORY_LABELS: Record<string, Record<string, string>> = {
  A: {
    en: "Danger Signs",
    ar: "علامات الخطر",
    nl: "Gevaarsborden",
    fr: "Panneaux de danger",
  },
  B: {
    en: "Priority Signs",
    ar: "علامات الأولوية",
    nl: "Voorrangsborden",
    fr: "Panneaux de priorité",
  },
  C: {
    en: "Prohibition Signs",
    ar: "علامات المنع",
    nl: "Verbodsborden",
    fr: "Panneaux d'interdiction",
  },
  D: {
    en: "Mandatory Signs",
    ar: "علامات الإلزام",
    nl: "Gebodsborden",
    fr: "Panneaux d'obligation",
  },
  E: {
    en: "Parking Signs",
    ar: "الوقوف والركن",
    nl: "Parkeren / Stilstaan",
    fr: "Stationnement",
  },
  F: {
    en: "Information Signs",
    ar: "إرشادات",
    nl: "Aanwijzingsborden",
    fr: "Panneaux d'indication",
  },
  G: {
    en: "Supplementary Panels",
    ar: "لوحات إضافية",
    nl: "Onderborden",
    fr: "Panneaux additionnels",
  },
  M: {
    en: "Cycle / Moped Panels",
    ar: "لوحات الدراجات والدراجات البخارية",
    nl: "Fiets / Bromfiets onderborden",
    fr: "Panneaux vélos / cyclomoteurs",
  },
  T: {
    en: "Delineation Signs",
    ar: "علامات الإرشاد الطرقي",
    nl: "Afbakeningsborden",
    fr: "Panneaux de balisage",
  },
  Z: {
    en: "Zone Signs",
    ar: "علامات المناطق",
    nl: "Zoneborden",
    fr: "Panneaux de zone",
  },
  H: {
    en: "Information and Temporary Traffic Signs",
    ar: "علامات المعلومات والإجراءات المرورية المؤقتة",
    nl: "Informatieborden en tijdelijke verkeersmaatregelen",
    fr: "Panneaux d'information et mesures de circulation temporaires",
  },
  ROAD_MANAGEMENT: {
    en: "Road-management Signs",
    ar: "علامات إدارة الطريق",
    nl: "Borden voor wegbeheer",
    fr: "Panneaux de gestion de la circulation",
  },
};

// The sign-quiz API returns the category as an enum name; the admin screens use letter codes.
const SIGN_CATEGORY_ENUM_TO_CODE: Record<string, string> = {
  DANGER: "A",
  PRIORITY: "B",
  PROHIBITION: "C",
  MANDATORY: "D",
  PARKING: "E",
  INFORMATION: "F",
  ADDITIONAL: "G",
  CYCLIST: "M",
  DELINEATION: "T",
  ZONE: "Z",
};

export function normalizeSignCategory(category: string | null | undefined): string {
  const value = (category ?? "").trim().toUpperCase();
  return SIGN_CATEGORY_ENUM_TO_CODE[value] ?? value;
}

export const SIGN_DIFFICULTY_LABELS: Record<string, Record<string, string>> = {
  EASY: { en: "Easy", ar: "سهل", nl: "Makkelijk", fr: "Facile" },
  MEDIUM: { en: "Medium", ar: "متوسط", nl: "Gemiddeld", fr: "Moyen" },
  HARD: { en: "Hard", ar: "صعب", nl: "Moeilijk", fr: "Difficile" },
};

export const SIGN_DIFFICULTY_CLASSES: Record<string, string> = {
  EASY: "bg-green-500/10 text-green-600",
  MEDIUM: "bg-amber-500/10 text-amber-600",
  HARD: "bg-destructive/10 text-destructive",
};

export function getSignCategoryLabel(code: string, language: string): string {
  return (
    SIGN_CATEGORY_LABELS[code]?.[language] ||
    SIGN_CATEGORY_LABELS[code]?.en ||
    code
  );
}

export function getSignDifficultyLabel(level: string, language: string): string {
  return (
    SIGN_DIFFICULTY_LABELS[level]?.[language] ||
    SIGN_DIFFICULTY_LABELS[level]?.en ||
    level
  );
}
