/**
 * Input rules per field key: which characters can be typed, which keyboard a phone shows,
 * and the format checks done on "Next". Letters means any script (Gujarati, Hindi, ...).
 */
export const DIGIT_KEYS = new Set(["phone", "whatsapp", "alternatePhone", "contactPersonMobile"]);
export const COUNT_KEYS = new Set(["brothers", "marriedBrothers", "sisters", "marriedSisters"]);
export const EMAIL_KEYS = new Set(["email", "additionalEmail", "contactPersonEmail"]);
export const MONEY_KEYS = new Set(["annualIncome", "monthlyIncome", "annualFamilyIncome"]);
export const LETTER_KEYS = new Set([
  "fullName", "fatherName", "motherName", "fatherOccupation", "motherOccupation", "occupation",
  "caste", "subCaste", "motherTongue", "gotra", "rashi", "nakshatra", "gana", "complexion",
  "nationality", "country", "state", "city", "district", "birthPlace", "currentLocation", "familyLocation",
  "nativePlace", "nativePlaceExtra", "workingLocation", "contactPersonName", "relationship",
  "brotherNames", "sisterNames", "fatherDesignation", "motherProfession", "jobTitle", "languagesKnown",
  "degreeName", "college", "additionalQualification", "employmentType", "disabilityStatus",
  "hobbies", "interests", "personality", "diet", "smoking", "drinking", "familyBusiness",
]);

const LETTERS = /[^\p{L}\p{M}\s.,'’&()\/-]/gu;

export function sanitizeValue(key: string, v: string): string {
  if (DIGIT_KEYS.has(key)) return v.replace(/[^0-9+\s-]/g, "").slice(0, 16);
  if (key === "age") return v.replace(/\D/g, "").slice(0, 3);
  if (key === "pinCode") return v.replace(/\D/g, "").slice(0, 10);
  if (COUNT_KEYS.has(key)) return v.replace(/\D/g, "").slice(0, 2);
  if (EMAIL_KEYS.has(key)) return v.replace(/\s/g, "").slice(0, 80);
  if (key === "height") return v.replace(/[^0-9'"’.,\s/cmftinCMFTIN]/g, "").slice(0, 14);
  if (key === "weight") return v.replace(/[^0-9.\skglbsKGLBS]/g, "").slice(0, 10);
  if (key === "bloodGroup") return v.replace(/[^A-Za-z+\-\s]/g, "").slice(0, 16);
  if (key === "birthTime") return v.replace(/[^0-9:\s.APMapm]/g, "").slice(0, 10);
  if (MONEY_KEYS.has(key)) return v.replace(/[^\p{L}\p{M}\p{N}.,\s₹/+-]/gu, "").slice(0, 30);
  if (LETTER_KEYS.has(key)) return v.replace(LETTERS, "");
  return v;
}

/** Keyboard hint + limits for the <input> */
export function inputAttrs(key: string): { inputMode?: "numeric" | "email" | "decimal" | "tel"; maxLength?: number } {
  if (DIGIT_KEYS.has(key)) return { inputMode: "tel", maxLength: 16 };
  if (key === "age") return { inputMode: "numeric", maxLength: 3 };
  if (key === "pinCode" || COUNT_KEYS.has(key)) return { inputMode: "numeric" };
  if (EMAIL_KEYS.has(key)) return { inputMode: "email", maxLength: 80 };
  if (key === "weight" || MONEY_KEYS.has(key)) return { inputMode: "decimal" };
  return {};
}

/** Format check on Next; returns an error message or "" */
export function validateValue(key: string, value: string, label: string): string {
  const v = (value || "").trim();
  if (!v) return "";
  if (DIGIT_KEYS.has(key) && v.replace(/\D/g, "").length < 10) return `${label}: please enter at least 10 digits.`;
  if (key === "pinCode" && !/^\d{4,10}$/.test(v)) return `${label}: please enter a valid PIN code.`;
  if (EMAIL_KEYS.has(key) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return `${label}: please enter a valid email address.`;
  if (key === "age" && (Number(v) < 1 || Number(v) > 120)) return `${label}: please enter a valid age.`;
  if (key === "dob") {
    const d = new Date(v);
    const now = new Date();
    if (Number.isNaN(d.getTime())) return `${label}: please enter a valid date.`;
    if (d > now) return `${label} cannot be in the future.`;
    if (now.getFullYear() - d.getFullYear() > 100) return `${label}: please check the year.`;
  }
  return "";
}
