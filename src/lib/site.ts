import { TEMPLATES } from "./templates";

/** Single source of truth for site-wide SEO values. Change the brand/domain here only. */
export const SITE_URL = "https://bestmarriagebiodata.com";
export const SITE_NAME = "BestMarriageBiodata";
export const BRAND_NAME = "BestMarriageBiodata";

/** Branded support contacts (audit: avoid personal Gmail as primary) */
export const SUPPORT_EMAIL = "support@bestmarriagebiodata.com";
export const SUPPORT_WHATSAPP = "919773424517";
export const SUPPORT_WHATSAPP_DISPLAY = "+91 97734 24517";


export const SITE_TITLE = "BestMarriageBiodata – Create Marriage Biodata PDF Online";
export const SITE_DESCRIPTION = `Create a marriage biodata online in minutes with BestMarriageBiodata. Pick from ${TEMPLATES.length} templates, fill details in 6 languages and download a print-ready PDF. No signup needed.`;

export const LANGUAGES = [
  { code: "mr", label: "मराठी" },
  { code: "hi", label: "हिंदी" },
  { code: "gu", label: "ગુજરાતી" },
  { code: "te", label: "తెలుగు" },
  { code: "bn", label: "বাংলা" },
  { code: "en", label: "English" },
] as const;

export const FAQS: ReadonlyArray<readonly [string, string]> = [
  ["Is BestMarriageBiodata really free?", "Yes, basic templates are completely free. Premium formats (PDF/Word) are available for a small fee."],
  ["What formats can I download?", "PDF, Word document, or high-quality image."],
  ["What languages do you support?", "English, Hindi, Marathi, Gujarati, Telugu, and Bengali."],
  ["Do I need to sign up?", "No registration required. Fill details and download directly."],
  ["Is my data secure?", "Yes. Information is processed securely and not shared with third parties."],
];
