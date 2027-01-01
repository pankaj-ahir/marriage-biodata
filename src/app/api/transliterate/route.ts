import { NextRequest, NextResponse } from "next/server";

/** Google Input Tools transliteration codes (phonetic Roman -> native script) */
const ITC: Record<string, string> = {
  hi: "hi-t-i0-und",
  mr: "mr-t-i0-und",
  gu: "gu-t-i0-und",
  ta: "ta-t-i0-und",
  te: "te-t-i0-und",
  kn: "kn-t-i0-und",
  ml: "ml-t-i0-und",
  bn: "bn-t-i0-und",
  pa: "pa-t-i0-und",
  or: "or-t-i0-und",
  as: "as-t-i0-und",
  ur: "ur-t-i0-und",
};

const cache = new Map<string, string[]>();
const LATIN = /^[A-Za-z]+$/;

async function suggestionsForWord(word: string, to: string, num: number): Promise<string[]> {
  const key = `${to}:${num}:${word.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const url =
      "https://inputtools.google.com/request?" +
      new URLSearchParams({
        text: word,
        itc: ITC[to],
        num: String(Math.min(Math.max(num, 1), 8)),
        cp: "0",
        cs: "1",
        ie: "utf-8",
        oe: "utf-8",
        app: "test",
      }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    if (!res.ok) return [word];
    const data = await res.json();
    const list: string[] =
      data?.[0] === "SUCCESS" ? (data?.[1]?.[0]?.[1] || []).map(String).filter(Boolean) : [];
    const uniq = Array.from(new Set(list.length ? list : [word]));
    if (cache.size > 1500) cache.clear();
    cache.set(key, uniq);
    return uniq;
  } catch {
    return [word];
  }
}

/**
 * POST { text, to, num? } -> { text, suggestions }
 * text = first suggestion (full phrase), suggestions = options for the last Latin word
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body?.text ?? "").slice(0, 300);
    const to = String(body?.to ?? "");
    const num = Math.min(Math.max(Number(body?.num) || 5, 1), 8);
    if (!text.trim() || !ITC[to]) {
      return NextResponse.json({ text, suggestions: [] as string[] });
    }

    const parts = text.split(/(\s+|[,;/()])/);
    // Transliterate each Latin word; for suggestions use last Latin word
    let lastLatinIdx = -1;
    for (let i = 0; i < parts.length; i++) {
      if (LATIN.test(parts[i])) lastLatinIdx = i;
    }

    const outParts = await Promise.all(
      parts.map(async (p, i) => {
        if (!LATIN.test(p)) return p;
        const opts = await suggestionsForWord(p, to, i === lastLatinIdx ? num : 1);
        return opts[0] || p;
      })
    );

    let suggestions: string[] = [];
    if (lastLatinIdx >= 0) {
      suggestions = await suggestionsForWord(parts[lastLatinIdx], to, num);
    }

    return NextResponse.json({
      text: outParts.join(""),
      suggestions,
    });
  } catch {
    return NextResponse.json({ text: "", suggestions: [] }, { status: 200 });
  }
}
