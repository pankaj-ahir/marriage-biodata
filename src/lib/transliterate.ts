import type { Language } from "./types";

/** True when the text still contains Latin words that can be converted. */
export function hasLatinWords(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

/** Phonetic conversion via /api/transliterate. Returns null on any failure. */
export async function transliterate(text: string, to: Language): Promise<string | null> {
  if (to === "en" || !hasLatinWords(text)) return null;
  try {
    const res = await fetch("/api/transliterate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, to, num: 1 }),
    });
    const data = await res.json();
    const out = String(data?.text || "").trim();
    return out && out !== text ? out : null;
  } catch {
    return null;
  }
}

/** Multiple script suggestions for the last Latin word (Google Input Tools style). */
export async function transliterateSuggestions(
  text: string,
  to: Language,
  num = 5
): Promise<{ text: string; suggestions: string[] }> {
  if (to === "en" || !hasLatinWords(text)) {
    return { text, suggestions: [] };
  }
  try {
    const res = await fetch("/api/transliterate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, to, num }),
    });
    const data = await res.json();
    return {
      text: String(data?.text || text),
      suggestions: Array.isArray(data?.suggestions)
        ? data.suggestions.map(String).filter(Boolean)
        : [],
    };
  } catch {
    return { text, suggestions: [] };
  }
}

export const LANG_SHORT: Record<Language, string> = {
  en: "en",
  hi: "hi",
  mr: "mr",
  gu: "gu",
  ta: "ta",
  te: "te",
  kn: "kn",
  ml: "ml",
  bn: "bn",
  pa: "pa",
  or: "or",
  as: "as",
  ur: "ur",
};
