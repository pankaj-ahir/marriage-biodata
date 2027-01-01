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
export const SITE_DESCRIPTION = `Create a marriage biodata online in minutes with BestMarriageBiodata. Pick from ${TEMPLATES.length} templates, fill details in major Indian languages and download a print-ready PDF.`;

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
  { code: "gu", label: "ગુજરાતી" },
  { code: "ta", label: "தமிழ்" },
  { code: "te", label: "తెలుగు" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "ml", label: "മലയാളം" },
  { code: "bn", label: "বাংলা" },
  { code: "pa", label: "ਪੰਜਾਬੀ" },
  { code: "or", label: "ଓଡ଼ିଆ" },
  { code: "as", label: "অসমীয়া" },
  { code: "ur", label: "اردو" },
] as const;

export const FAQS: ReadonlyArray<readonly [string, string]> = [
  ["Can I download my biodata as PDF?", "Yes. BestMarriageBiodata creates a print-ready PDF you can save and share."],
  ["What formats can I download?", "Print-ready PDF only (optimized for A4 printing)."],
  ["What languages do you support?", "English, Hindi, Marathi, Gujarati, Tamil, Telugu, Kannada, Malayalam, Bengali, Punjabi, Odia, Assamese, and Urdu."],
  ["Do I need to sign up?", "No registration required. Fill details and download directly."],
  ["Is my data secure?", "Yes. Information is processed securely and not shared with third parties."],
];
