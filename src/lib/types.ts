export type Language = "en" | "hi" | "mr" | "gu" | "ta" | "te" | "kn" | "ml" | "bn" | "pa" | "or" | "as" | "ur";

export type Religion =
  | "hindu"
  | "muslim"
  | "christian"
  | "sikh"
  | "buddhist"
  | "jain"
  | "other"
  | "";

export type Manglik = "yes" | "no" | "anshik" | "";

export interface CustomField {
  id: string;
  label: string;
  value: string;
  include?: boolean;
  section?: "personal" | "education" | "family" | "contact";
}

/** Single form row: editable label, value, include, order */
export interface FormFieldRow {
  id: string;
  key: string; // maps to BiodataFormData key or custom
  label: string;
  value: string;
  include: boolean;
  type?: "text" | "date" | "select" | "textarea";
  options?: string[];
  placeholder?: string;
  required?: boolean;
  /** computed field (e.g. age) — not editable */
  readOnly?: boolean;
  section: "personal" | "education" | "family" | "contact";
  /** Original (Roman) text typed by the user, kept so a language switch converts from the source, not from a previous conversion */
  latin?: string;
  /** The converted value that was produced from `latin` (if value still equals this, `latin` is the true source) */
  latinOut?: string;
}

export interface BiodataFormData {
  language: Language;
  fullName: string;
  dob: string;
  /** Canonical English option text, e.g. "Male", "Transgender Female" (translated when shown) */
  gender: string;
  height: string;
  religion: Religion;
  caste: string;
  rashi: string;
  nakshatra: string;
  gotra: string;
  manglik: Manglik;
  education: string;
  occupation: string;
  fatherName: string;
  fatherOccupation: string;
  motherName: string;
  motherOccupation: string;
  siblings: string;
  nativePlace: string;
  familyDetails: string;
  phone: string;
  email: string;
  address: string;
  partnerPreferences: string;
  templateId: string;
  biodataTitle?: string;
  mantra?: string;
  /** Backward-compatible primary photo */
  photoDataUrl?: string;
  /** Up to 3 profile photos; first photo is the primary photo */
  photoDataUrls?: string[];
  /** Corner radius of the photos on the photo pages, % of the shorter side (0 = square). Default 3. */
  photoRadius?: number;
  /** Size of the photo inside the safe area of its page, % (100 = full, 80, 60). Default 100. */
  photoSize?: number;
  godImage?: string; // image path (/gods/*.svg) or data URL (legacy: emoji)
  /** false = hide the god symbol in preview and PDF (default: shown) */
  showGodImage?: boolean;
  customFields: CustomField[];
  /** User-arranged row order per section. Keys: built-in field key, or `custom:<id>` */
  fieldOrder?: Partial<Record<"personal" | "education" | "family" | "contact", string[]>>;
}

export type TemplateCategory =
  | "hindu"
  | "muslim"
  | "sikh"
  | "christian"
  | "jain"
  | "buddhist"
  | "parsi"
  | "jewish"
  | "regional"
  | "modern"
  | "premium"
  | "simple";

export interface Template {
  id: string;
  category: TemplateCategory;
  name: string;
  description: string;
  accent: string;
  headerBg: string;
  borderColor: string;
  previewClass: string;
}
