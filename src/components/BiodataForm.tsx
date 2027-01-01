"use client";

import { useState, useRef, useCallback, useMemo, useEffect, type KeyboardEvent } from "react";
import { BiodataFormData, FormFieldRow, Language } from "@/lib/types";
import TemplateCarousel from "./TemplateCarousel";
import BiodataPreview from "./BiodataPreview";
import PreviewProtection from "./PreviewProtection";
import ExtraPhotosPreview from "./ExtraPhotosPreview";
import PhotoLivePreview from "./PhotoLivePreview";
import PaymentReceiptModal from "./PaymentReceiptModal";
import { PAYMENT_CONFIG, formatInr, type PaymentReceipt } from "@/lib/paymentConfig";
import { loadAccess, clearAccess, authorizeDownload, payForDownload, confirmPendingPayment, getPendingPayment, PendingVerification, NetworkProblem, sameIdentity, PaymentCancelled, type StoredAccess, type Identity } from "@/lib/payment/client";
import { loadPaidSnapshot, savePaidSnapshot, clearPaidSnapshot } from "@/lib/paidSnapshot";
import { translateKnown } from "@/lib/valueDictionary";
import { transliterate, hasLatinWords, transliterateSuggestions, LANG_SHORT } from "@/lib/transliterate";
import { cn } from "@/lib/utils";
import { savePhotos, loadPhotos, clearPhotos } from "@/lib/photoStore";
import { MAIN_FIELDS, OPTIONAL_GROUPS, findDef, calcAge, type FieldDef } from "@/lib/formSchema";
import { optionLabel, canonicalOption } from "@/lib/fieldTranslations";
import { sanitizeValue, inputAttrs, validateValue, EMAIL_KEYS, DIGIT_KEYS } from "@/lib/inputRules";
import { GOD_IMAGES, DEFAULT_GOD_SRC, resolveGodSrc, isGodVisible } from "@/lib/godImages";

import { t, fieldLabel, fieldPlaceholder } from "@/lib/i18n";

const LANGS = [
  { id: "en", label: "EN" },
  { id: "hi", label: "हिंदी" },
  { id: "mr", label: "मराठी" },
  { id: "gu", label: "ગુજરાતી" },
  { id: "ta", label: "தமிழ்" },
  { id: "te", label: "తెలుగు" },
  { id: "kn", label: "ಕನ್ನಡ" },
  { id: "ml", label: "മലയാളം" },
  { id: "bn", label: "বাংলা" },
  { id: "pa", label: "ਪੰਜਾਬੀ" },
  { id: "or", label: "ଓଡ଼ିଆ" },
  { id: "as", label: "অসমীয়া" },
  { id: "ur", label: "اردو" },
] as const;




const fieldClass =
  "w-full min-h-[44px] max-w-full rounded-xl border border-[#e8e0d4] bg-white px-3 py-2.5 text-base text-[#1c1917] shadow-[0_1px_2px_rgba(28,25,23,0.04)] outline-none transition placeholder:text-[#78716c] focus:border-[#c4a35a] focus:shadow-[0_0_0_3px_rgba(196,163,90,0.18)] sm:min-h-[42px] sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm touch-manipulation appearance-none";


const SESSION_KEY = "fbm-biodata-session-v1";

type SessionSnapshot = {
  data: BiodataFormData;
  step: number;
  personalFields: FormFieldRow[];
  educationFields: FormFieldRow[];
  familyFields: FormFieldRow[];
  contactFields: FormFieldRow[];
  showPreview: boolean;
};

const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours draft retention

function loadSession(): SessionSnapshot | null {
  if (typeof window === "undefined") return null;
  // localStorage: survives reload + browser close (12h). New blank only after expiry.
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const raw = store().getItem(SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as SessionSnapshot & { savedAt?: number };
      if (!parsed || typeof parsed !== "object") continue;
      if (parsed.savedAt && Date.now() - parsed.savedAt > SESSION_MAX_AGE_MS) {
        try { store().removeItem(SESSION_KEY); } catch { /* ignore */ }
        continue;
      }
      return parsed;
    } catch {
      /* try next */
    }
  }
  return null;
}

function saveSession(snap: SessionSnapshot) {
  if (typeof window === "undefined") return;
  // Photos are stored separately in IndexedDB (too big for web storage)
  const light = {
    ...snap,
    data: { ...snap.data, photoDataUrls: [], photoDataUrl: undefined },
    savedAt: Date.now(),
  };
  const json = JSON.stringify(light);
  try {
    localStorage.setItem(SESSION_KEY, json);
  } catch {
    /* quota / private mode */
  }
  try {
    sessionStorage.setItem(SESSION_KEY, json);
  } catch {
    /* ignore */
  }
}

function makeId() {
  // Client-only (custom fields after user click) — never use in SSR defaults
  return `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function rowFromDef(d: FieldDef, section: FormFieldRow["section"]): FormFieldRow {
  // Stable id so server HTML matches client first paint (avoids hydration mismatch)
  return {
    id: `f-${section}-${d.key}`,
    key: d.key,
    label: d.label,
    value: "",
    include: true,
    required: d.required,
    readOnly: d.readOnly,
    type: d.type,
    options: d.options,
    placeholder: d.placeholder,
    section,
  };
}

const defaultPersonalFields = (): FormFieldRow[] => MAIN_FIELDS.personal.map((d) => rowFromDef(d, "personal"));
const defaultEducationFields = (): FormFieldRow[] => MAIN_FIELDS.education.map((d) => rowFromDef(d, "education"));
const defaultFamilyFields = (): FormFieldRow[] => MAIN_FIELDS.family.map((d) => rowFromDef(d, "family"));
const defaultContactFields = (): FormFieldRow[] => MAIN_FIELDS.contact.map((d) => rowFromDef(d, "contact"));

const initialData: BiodataFormData = {
  language: "en",
  fullName: "",
  dob: "",
  gender: "",
  height: "",
  religion: "",
  caste: "",
  rashi: "",
  nakshatra: "",
  gotra: "",
  manglik: "",
  education: "",
  occupation: "",
  fatherName: "",
  fatherOccupation: "",
  motherName: "",
  motherOccupation: "",
  siblings: "",
  nativePlace: "",
  familyDetails: "",
  phone: "",
  email: "",
  address: "",
  partnerPreferences: "",
  templateId: "abstract-orange",
  biodataTitle: "Biodata",
  mantra: "|| Shri Ganeshaya Namah ||",
  godImage: DEFAULT_GOD_SRC,
  showGodImage: true,
  photoDataUrls: [],
  customFields: [],
};

const STEP_KEYS = ["stepInfo", "stepEducation", "stepFamily", "stepContact"] as const;

/** Data keys that are backed by a form row (see the default field lists) */
const ROW_DATA_KEYS = [
  "dob", "gender", "height", "nativePlace", "religion", "caste", "education", "occupation",
  "fatherName", "fatherOccupation", "motherName", "motherOccupation", "siblings",
  "phone", "email", "address", "rashi", "nakshatra", "gotra", "manglik",
] as const;

/** Fields that should never be auto-translated */
const SKIP_TRANSLATE_KEYS = new Set([
  "dob", "gender", "height", "phone", "email", "age", "pinCode", "bloodGroup", "weight",
  "whatsapp", "alternatePhone", "contactPersonMobile", "additionalEmail", "contactPersonEmail",
  "brothers", "marriedBrothers", "sisters", "marriedSisters", "birthTime",
]);

/** Field row: label + Include + input + up/down — aligned like original */
function FieldRow({
  field,
  onChange,
  onMove,
  onRemove,
  isFirst,
  isLast,
  includeText = "Include",
  selectText = "Select",
  language = "en",
  onTranslateValue,
  fieldError,
  onValidate,
}: {
  field: FormFieldRow;
  onChange: (id: string, patch: Partial<FormFieldRow>) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove?: (id: string) => void;
  isFirst: boolean;
  isLast: boolean;
  includeText?: string;
  selectText?: string;
  language?: Language;
  onTranslateValue?: (id: string, value: string, src?: string) => void;
  fieldError?: string;
  onValidate?: (id: string, message: string | null) => void;
}) {
  const [editingLabel, setEditingLabel] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const valueRef = useRef(field.value);
  useEffect(() => {
    valueRef.current = field.value;
  }, [field.value]);

  const canSuggest =
    language !== "en" &&
    !SKIP_TRANSLATE_KEYS.has(field.key) &&
    field.type !== "date" &&
    field.type !== "select" &&
    !DIGIT_KEYS.has(field.key) &&
    !EMAIL_KEYS.has(field.key);

  const fetchSuggestions = (raw: string) => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    if (!canSuggest || !hasLatinWords(raw)) {
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }
    setSuggestLoading(true);
    suggestTimer.current = setTimeout(async () => {
      const { suggestions: list } = await transliterateSuggestions(raw, language, 5);
      if (valueRef.current === raw) {
        setSuggestions(list);
        setSuggestLoading(false);
      }
    }, 280);
  };

  const applySuggestion = (choice: string) => {
    // Replace the last Latin word with the chosen script form; keep rest of text
    const v = field.value || "";
    const m = v.match(/^(.*?)([A-Za-z]+)([^A-Za-z]*)$/);
    let next = choice;
    if (m) {
      next = `${m[1]}${choice}${m[3]}`;
    }
    onChange(field.id, { value: next, latin: v, latinOut: next });
    setSuggestions([]);
    if (onTranslateValue) onTranslateValue(field.id, next, v);
  };

  /** Known answers via dictionary, everything else (names, places) by sound. */
  const tryAutoTranslate = async () => {
    if (!onTranslateValue) return;
    if (language === "en") return;
    if (SKIP_TRANSLATE_KEYS.has(field.key)) return;
    if (field.type === "date" || field.type === "select") return;
    const v = field.value?.trim();
    if (!v) return;
    const known = translateKnown(v, language);
    if (known) {
      if (known !== v) onTranslateValue(field.id, known, v);
      setSuggestions([]);
      return;
    }
    if (!hasLatinWords(v)) {
      setSuggestions([]);
      return;
    }
    const converted = await transliterate(v, language);
    if (converted && valueRef.current?.trim() === v) {
      onTranslateValue(field.id, converted, v);
      setSuggestions([]);
    }
  };

  const onLatinKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!suggestions.length) return;
    if (e.key === "Enter" || e.key === "," || e.key === "ArrowRight") {
      e.preventDefault();
      applySuggestion(suggestions[0]);
    } else if (e.key === "Escape") {
      setSuggestions([]);
    }
  };

  const btnIcon =
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e8e0d4] bg-[#faf8f5] text-[#7a5c14] transition active:scale-95 disabled:opacity-25 touch-manipulation sm:h-8 sm:w-8";

  return (
    <div
      id={`field-row-${field.id}`}
      data-field-id={field.id}
      className="w-full max-w-full overflow-hidden rounded-xl border border-[#ebe4d8] bg-white p-3 shadow-[0_1px_4px_rgba(28,25,23,0.04)] sm:rounded-2xl sm:p-4"
    >
      {/* Row 1: Label + Include — tight on mobile */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {editingLabel ? (
            <input
              autoFocus
              aria-label="Field label"
              className="min-w-0 flex-1 rounded-lg border border-[#c4a35a] bg-white px-2 py-1.5 text-base font-semibold text-stone-800 outline-none focus:ring-2 focus:ring-[#c4a35a]/20 sm:text-sm"
              value={field.label}
              onChange={(e) => onChange(field.id, { label: e.target.value })}
              onBlur={() => setEditingLabel(false)}
              onKeyDown={(e) => e.key === "Enter" && setEditingLabel(false)}
            />
          ) : (
            <>
              <span className="truncate text-[13px] font-semibold leading-tight text-stone-700 sm:text-sm">
                {field.label}
                {(field.required || field.key === "fullName") && (
                  <span className="text-[#7a5c14]" aria-hidden="true"> *</span>
                )}
              </span>
              <button
                type="button"
                title="Edit label"
                aria-label={`Edit label: ${field.label}`}
                onClick={() => setEditingLabel(true)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-stone-400 touch-manipulation hover:bg-[#faf6eb] hover:text-[#7a5c14] sm:h-7 sm:w-7"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
            </>
          )}
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#7a5c14] touch-manipulation sm:text-xs">
          <input
            type="checkbox"
            checked={field.include}
            onChange={(e) => onChange(field.id, { include: e.target.checked })}
            className="h-5 w-5 rounded border-[#c4a35a] accent-[#7a5c14] focus:ring-[#c4a35a]"
          />
          <span>{includeText}</span>
        </label>
      </div>

      {/* Row 2: Input full width + actions on same line for sm+ */}
      <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        <div className={cn("min-w-0 flex-1 transition-opacity", !field.include && "opacity-50")}>
          {field.type === "select" ? (
            <select
              aria-label={field.label}
              className={cn(fieldClass, "pr-8", fieldError && "border-red-400")}
              value={canonicalOption(field.value)}
              data-field-key={field.key}
              onChange={(e) => onChange(field.id, { value: e.target.value })}
              onBlur={() => {
                if (!onValidate) return;
                const isReq = !!(field.required || field.key === "fullName");
                if (field.include && isReq && !(field.value || "").trim()) {
                  onValidate(field.id, `${field.label} is required`);
                } else {
                  onValidate(field.id, null);
                }
              }}
            >
              <option value="">{selectText}</option>
              {(field.options || []).map((o) => (
                <option key={o} value={o}>
                  {optionLabel(language, o)}
                </option>
              ))}
            </select>
          ) : field.type === "textarea" ? (
            <textarea
              aria-label={field.label}
              className={cn(fieldClass, "min-h-[80px] resize-y")}
              value={field.value}
              onChange={(e) => onChange(field.id, { value: sanitizeValue(field.key, e.target.value) })}
              onBlur={() => void tryAutoTranslate()}
              placeholder={field.placeholder}
              rows={3}
            />
          ) : (
            <input
              aria-label={field.label}
              type={field.type === "date" ? "date" : EMAIL_KEYS.has(field.key) ? "email" : DIGIT_KEYS.has(field.key) ? "tel" : "text"}
              {...inputAttrs(field.key)}
              {...(field.type === "date" ? { min: "1940-01-01", max: new Date().toISOString().slice(0, 10) } : {})}
              readOnly={field.readOnly}
              className={cn(
                fieldClass,
                field.type === "date" &&
                  "min-h-[44px] [color-scheme:light] [-webkit-appearance:none] appearance-none",
                field.readOnly && "bg-stone-100 text-stone-600"
              )}
              value={field.value}
              data-field-key={field.key}
              onChange={(e) => {
                const val = field.type === "date" ? e.target.value : sanitizeValue(field.key, e.target.value);
                onChange(field.id, { value: val });
                if (field.type !== "date") fetchSuggestions(val);
              }}
              onKeyDown={onLatinKeyDown}
              onBlur={() => {
                // small delay so click on suggestion still registers
                setTimeout(() => setSuggestions([]), 180);
                void tryAutoTranslate();
                if (!onValidate) return;
                const isReq = !!(field.required || field.key === "fullName");
                if (field.include && isReq && !(field.value || "").trim()) {
                  onValidate(field.id, `${field.label} is required`);
                  return;
                }
                const fmt = validateValue(field.key, field.value, field.label);
                onValidate(field.id, fmt || null);
              }}
              placeholder={field.placeholder}
              autoComplete="off"
            />
          )}
        </div>

        {/* Actions: under input on phone, beside on desktop */}
        <div className="flex items-center justify-end gap-1.5 sm:justify-start">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onMove(field.id, -1)}
            className={btnIcon}
            title="Move up"
            aria-label="Move field up"
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M5 12l5-5 5 5H5z" />
            </svg>
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={() => onMove(field.id, 1)}
            className={btnIcon}
            title="Move down"
            aria-label="Move field down"
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M5 8l5 5 5-5H5z" />
            </svg>
          </button>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(field.id)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-red-500 transition hover:bg-red-50 active:scale-95 touch-manipulation sm:h-8 sm:w-8"
              title="Remove field"
              aria-label="Remove field"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Suggestions ALWAYS below the input field */}
      {canSuggest && suggestions.length > 0 && (
        <div className="mt-2 w-full rounded-xl border border-[#ebe4d8] bg-[#faf8f5] px-3 py-2 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Suggestions
              <span className="ml-1 rounded bg-stone-200/80 px-1.5 py-0.5 text-[9px] font-semibold normal-case text-stone-600">
                ({LANG_SHORT[language] || language})
              </span>
            </span>
            <span className="text-[10px] text-stone-400">
              {suggestLoading ? "…" : "Enter / , → picks first"}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s, i) => (
              <button
                key={`${s}-${i}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySuggestion(s)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-sm font-medium transition touch-manipulation",
                  i === 0
                    ? "bg-gradient-to-r from-[#f43f5e] to-[#fb923c] text-white shadow-sm"
                    : "border border-stone-200 bg-white text-stone-800 hover:border-[#c4a35a] hover:bg-[#faf6eb]"
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {fieldError ? (
        <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          {fieldError}
        </p>
      ) : null}
    </div>
  );
}

export default function BiodataForm() {
  // sessionStorage keeps data across steps; auto-clears when tab/window closes
  const [data, setData] = useState<BiodataFormData>(initialData);
  const [step, setStep] = useState(0);
  const [personalFields, setPersonalFields] = useState<FormFieldRow[]>(defaultPersonalFields);
  const [educationFields, setEducationFields] = useState<FormFieldRow[]>(defaultEducationFields);
  const [familyFields, setFamilyFields] = useState<FormFieldRow[]>(defaultFamilyFields);
  const [contactFields, setContactFields] = useState<FormFieldRow[]>(defaultContactFields);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showGodModal, setShowGodModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState("");
  const [fieldAddedMsg, setFieldAddedMsg] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [photosReady, setPhotosReady] = useState(false);
  // Age is filled from the date of birth whenever the date changes; the user can still type or correct it.
  const lastDobRef = useRef<string | null>(null);
  useEffect(() => {
    const dob = personalFields.find((f) => f.key === "dob")?.value || "";
    if (lastDobRef.current === null) {
      lastDobRef.current = dob; // first run (e.g. restored draft): keep whatever is saved
      return;
    }
    if (dob === lastDobRef.current) return;
    lastDobRef.current = dob;
    const age = calcAge(dob);
    if (age) {
      setPersonalFields((prev) => prev.map((f) => (f.key === "age" ? { ...f, value: age } : f)));
    }
  }, [personalFields]);

  const [paying, setPaying] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [accessExp, setAccessExp] = useState<number | null>(null); // end of the free-edit window
  const [paidIdentity, setPaidIdentity] = useState<Identity | undefined>(undefined);
  const [snapshotExists, setSnapshotExists] = useState(false);
  /** After “New biodata”, hide Edit until user explicitly restores paid data */
  const [workingFresh, setWorkingFresh] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null); // paid, but not confirmed yet
  const [confirming, setConfirming] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const paid = accessExp !== null && accessExp > now;

  useEffect(() => {
    if (!PAYMENT_CONFIG.enabled) return;
    const a = loadAccess();
    if (a) {
      setAccessExp(a.exp);
      setPaidIdentity(a.identity);
      setReceipt(a.receipt);
      void loadPaidSnapshot().then((snap) => setSnapshotExists(!!snap));
    } else {
      void clearPaidSnapshot(); // the free-edit window is over: nothing is kept
      // payment went through but confirming it was interrupted earlier: finish it now
      const pend = getPendingPayment();
      if (pend) {
        setPendingId(pend.paymentId);
        void confirmPending(true);
      }
    }
  }, []);

  useEffect(() => {
    if (accessExp === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [accessExp]);

  /** name / date of birth / mobile of the biodata that is on screen right now */
  const currentIdentity = () => ({
    name: data.fullName || getFields("personal").find((f) => f.key === "fullName")?.value || "",
    dob: getFields("personal").find((f) => f.key === "dob")?.value || data.dob || "",
    phone: (getFields("contact").find((f) => f.key === "phone")?.value || "").replace(/\D/g, "").slice(-10),
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  /** After Next/Back: show the start of THIS form (step tabs), not the top of the whole page. */
  const scrollToFormTop = () => {
    window.setTimeout(() => {
      try {
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {
        /* ignore */
      }
    }, 60);
  };

  // Client hydrate (avoid SSR mismatch)
  useEffect(() => {
    const s = loadSession();
    let preferred: string | null = null;
    try {
      preferred = sessionStorage.getItem("fbm-preferred-template");
    } catch {
      preferred = null;
    }
    if (s) {
      if (s.data) {
        const migratedPhotos = Array.isArray(s.data.photoDataUrls)
          ? s.data.photoDataUrls.filter(Boolean).slice(0, 3)
          : s.data.photoDataUrl
            ? [s.data.photoDataUrl]
            : [];
        setData({
          ...s.data,
          photoDataUrls: migratedPhotos,
          photoDataUrl: migratedPhotos[0],
          templateId: preferred || s.data.templateId || "abstract-orange",
        });
      } else if (preferred) {
        setData((prev) => ({ ...prev, templateId: preferred! }));
      }
      if (typeof s.step === "number") setStep(s.step);
      // Removing a field only lasts for the current visit: after a reload every default field is back
      const withDefaults = (saved: FormFieldRow[] | undefined, defaults: FormFieldRow[]) => {
        // Rows saved by an older version get the current type / options / required flag of their field
        const list = (saved?.length ? [...saved] : []).map((r) => {
          const def = findDef(r.key);
          if (!def) return r;
          const isSelect = def.type === "select";
          return {
            ...r,
            // Normalize known fields to stable ids (fixes old random ids in localStorage)
            id: r.key.startsWith("custom-") ? r.id : `f-${r.section || "personal"}-${r.key}`,
            type: def.type ?? r.type,
            options: def.options ?? r.options,
            required: !!def.required,
            readOnly: def.readOnly,
            value: isSelect ? canonicalOption(r.value) : r.value,
          };
        });
        const have = new Set(list.map((f) => f.key));
        for (const d of defaults) if (!have.has(d.key)) list.push(d);
        return list;
      };
      setPersonalFields(withDefaults(s.personalFields, defaultPersonalFields()));
      setEducationFields(withDefaults(s.educationFields || [], defaultEducationFields()));
      setFamilyFields(withDefaults(s.familyFields, defaultFamilyFields()));
      setContactFields(withDefaults(s.contactFields, defaultContactFields()));
      // A template picked on /templates opens the form (not a stale preview of the old design)
      const pickedNew = !!preferred && preferred !== s.data?.templateId;
      if (typeof s.showPreview === "boolean") setShowPreview(pickedNew ? false : s.showPreview);
    } else if (preferred) {
      setData((prev) => ({ ...prev, templateId: preferred! }));
    }
    setHydrated(true);
    // Keep draft in localStorage (12h) so reload + browser close still restore data.
    // Do NOT clear storage after load — saveSession will refresh it on every change.
    if (!s) {
      // No saved draft: empty form, clear any leftover photos
      void clearPhotos().finally(() => setPhotosReady(true));
      return;
    }
    // Restore photos from IndexedDB (too large for localStorage)
    void loadPhotos().then((photos) => {
      if (photos.length) {
        setData((prev) =>
          (prev.photoDataUrls || []).filter(Boolean).length
            ? prev
            : { ...prev, photoDataUrls: photos, photoDataUrl: photos[0] }
        );
      }
      setPhotosReady(true);
    });
  }, []);

  // Homepage "Choose Your Perfect Template" → apply selection live
  useEffect(() => {
    const onPick = (e: Event) => {
      const ce = e as CustomEvent<{ templateId?: string }>;
      const id = ce?.detail?.templateId;
      if (!id) return;
      setData((prev) => ({ ...prev, templateId: id }));
      setShowPreview(false);
      try {
        sessionStorage.setItem("fbm-preferred-template", id);
      } catch {
        /* ignore */
      }
      // Jump to form create section
      try {
        document.getElementById("create")?.scrollIntoView({ behavior: "smooth" });
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("fbm-template-select", onPick as EventListener);
    return () => window.removeEventListener("fbm-template-select", onPick as EventListener);
  }, []);

  // Persist all form + steps to sessionStorage on every change
  useEffect(() => {
    if (!hydrated) return;
    saveSession({
      data,
      step,
      personalFields,
      educationFields,
      familyFields,
      contactFields,
      showPreview,
    });
  }, [hydrated, data, step, personalFields, educationFields, familyFields, contactFields, showPreview]);

  // Persist photos to IndexedDB (only after restore finished, so we never overwrite with empty)
  useEffect(() => {
    if (!photosReady) return;
    void savePhotos((data.photoDataUrls || []).filter(Boolean));
  }, [photosReady, data.photoDataUrls]);

  // Flush latest draft immediately when the page is hidden/closed (screenshot, app switch, reload)
  const latestRef = useRef<SessionSnapshot | null>(null);
  latestRef.current = { data, step, personalFields, educationFields, familyFields, contactFields, showPreview };
  useEffect(() => {
    if (!hydrated) return;
    const flush = () => {
      if (latestRef.current) saveSession(latestRef.current);
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
    };
  }, [hydrated]);

  const update = useCallback(
    <K extends keyof BiodataFormData>(key: K, value: BiodataFormData[K]) => {
      setData((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const lang = data.language as Language;

  /** Apply translated labels + placeholders when language changes */
  const applyLangToFields = useCallback((list: FormFieldRow[], language: Language) => {
    const ALL_LANGS: Language[] = ["en", "hi", "mr", "gu", "ta", "te", "kn", "ml", "bn", "pa", "or", "as", "ur"];
    return list.map((f) => {
      const translated = fieldLabel(language, f.key);
      const ph = fieldPlaceholder(language, f.key);
      let label = translated && translated !== f.key ? translated : f.label;
      // Untouched custom field ("New Field") follows the selected language too
      if (f.key.startsWith("custom-") && ALL_LANGS.some((l) => t(l, "newField") === f.label)) {
        label = t(language, "newField");
      }
      return {
        ...f,
        label,
        placeholder: f.type === "date" || f.type === "select" ? f.placeholder : ph,
      };
    });
  }, []);

  /** True source text of a row: the original Roman text if the value is still our own conversion. */
  const sourceOf = (f: FormFieldRow) =>
    f.latin && f.value === f.latinOut ? f.latin : f.value || "";

  /** Re-label fields and convert well-known answers; typed names/places are never touched. */
  const convertFields = useCallback(
    (list: FormFieldRow[], to: Language) =>
      list.map((f) => {
        const labeled = applyLangToFields([f], to)[0];
        if (SKIP_TRANSLATE_KEYS.has(f.key) || f.type === "date" || f.type === "select") return labeled;
        const src = sourceOf(f);
        if (to === "en") {
          // Back to English: restore what the user originally typed
          if (src !== f.value) return { ...labeled, value: src, latin: undefined, latinOut: undefined };
          const converted = translateKnown(src, to);
          return converted ? { ...labeled, value: converted } : labeled;
        }
        const converted = translateKnown(src, to);
        return converted
          ? { ...labeled, value: converted, latin: src, latinOut: converted }
          : labeled;
      }),
    [applyLangToFields]
  );

  const setLanguage = useCallback(
    (next: Language) => {
      const fromLang = (data.language as Language) || "en";
      if (fromLang === next) return;

      // Values that the dictionary cannot convert are converted by sound (names, places ...)
      const pending: { id: string; src: string; current: string }[] = [];
      if (next !== "en") {
        for (const f of [...personalFields, ...educationFields, ...familyFields, ...contactFields]) {
          if (SKIP_TRANSLATE_KEYS.has(f.key) || f.type === "date" || f.type === "select") continue;
          const src = sourceOf(f).trim();
          if (!src) continue;
          if (!translateKnown(src, next) && hasLatinWords(src)) {
            pending.push({ id: f.id, src, current: f.value });
          } else if (!translateKnown(src, next) && f.latin) {
            // already converted earlier from Roman text: re-convert from the source
            pending.push({ id: f.id, src: f.latin, current: f.value });
          }
        }
      }

      setPersonalFields((prev) => convertFields(prev, next));
      setEducationFields((prev) => convertFields(prev, next));
      setFamilyFields((prev) => convertFields(prev, next));
      setContactFields((prev) => convertFields(prev, next));

      for (const { id, src, current } of pending) {
        void transliterate(src, next).then((out) => {
          if (!out) return;
          const apply = (list: FormFieldRow[]) =>
            list.map((f) =>
              f.id === id && f.value === current
                ? { ...f, value: out, latin: src, latinOut: out }
                : f
            );
          setPersonalFields(apply);
          setEducationFields(apply);
          setFamilyFields(apply);
          setContactFields(apply);
        });
      }

      // Title + Mantra: swap only the untouched defaults
      setData((prev) => {
        const defaultEnTitle = "Biodata";
        const defaultEnMantra = "|| Shri Ganeshaya Namah ||";
        const prevDefaultTitle = t(fromLang, "defaultTitle") || defaultEnTitle;
        const prevDefaultMantra = t(fromLang, "defaultMantra") || defaultEnMantra;
        const title = (prev.biodataTitle || "").trim();
        const mantra = (prev.mantra || "").trim();
        const isDefaultTitle = !title || title === defaultEnTitle || title === prevDefaultTitle;
        const isDefaultMantra = !mantra || mantra === defaultEnMantra || mantra === prevDefaultMantra;
        return {
          ...prev,
          language: next,
          biodataTitle: isDefaultTitle ? t(next, "defaultTitle") || defaultEnTitle : prev.biodataTitle,
          mantra: isDefaultMantra ? t(next, "defaultMantra") || defaultEnMantra : prev.mantra,
        };
      });
    },
    [convertFields, data.language, personalFields, educationFields, familyFields, contactFields]
  );

  // Keep labels in sync on first mount for default language
  useEffect(() => {
    setPersonalFields((prev) => applyLangToFields(prev, lang));
    setEducationFields((prev) => applyLangToFields(prev, lang));
    setFamilyFields((prev) => applyLangToFields(prev, lang));
    setContactFields((prev) => applyLangToFields(prev, lang));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const current = Array.isArray(data.photoDataUrls)
      ? data.photoDataUrls.filter(Boolean)
      : data.photoDataUrl
        ? [data.photoDataUrl]
        : [];
    const slots = Math.max(0, 3 - current.length);
    if (!slots) {
      e.target.value = "";
      setError("You can add up to 3 profile photos.");
      return;
    }

    const selected = files.slice(0, slots);
    let remaining = selected.length;
    const added: string[] = [];
    selected.forEach((file) => {
      if (!file.type.startsWith("image/")) {
        remaining -= 1;
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        added.push(String(reader.result));
        remaining -= 1;
        if (remaining === 0) {
          setData((prev) => {
            const existing = Array.isArray(prev.photoDataUrls)
              ? prev.photoDataUrls.filter(Boolean)
              : prev.photoDataUrl
                ? [prev.photoDataUrl]
                : [];
            const photos = [...existing, ...added].slice(0, 3);
            return { ...prev, photoDataUrls: photos, photoDataUrl: photos[0] };
          });
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const removePhoto = (index: number) => {
    setData((prev) => {
      const photos = (Array.isArray(prev.photoDataUrls)
        ? prev.photoDataUrls
        : prev.photoDataUrl
          ? [prev.photoDataUrl]
          : []
      ).filter((_, i) => i !== index);
      return { ...prev, photoDataUrls: photos, photoDataUrl: photos[0] };
    });
  };

  const setPrimaryPhoto = (index: number) => {
    setData((prev) => {
      const photos = [...(prev.photoDataUrls || (prev.photoDataUrl ? [prev.photoDataUrl] : []))];
      if (!photos[index]) return prev;
      const [primary] = photos.splice(index, 1);
      photos.unshift(primary);
      return { ...prev, photoDataUrls: photos, photoDataUrl: photos[0] };
    });
  };

  const setFieldsForStep = (section: FormFieldRow["section"], next: FormFieldRow[]) => {
    if (section === "personal") setPersonalFields(next);
    else if (section === "education") setEducationFields(next);
    else if (section === "family") setFamilyFields(next);
    else setContactFields(next);
  };

  const getFields = (section: FormFieldRow["section"]) => {
    if (section === "personal") return personalFields;
    if (section === "education") return educationFields;
    if (section === "family") return familyFields;
    return contactFields;
  };

  const onFieldChange = (section: FormFieldRow["section"], id: string, patch: Partial<FormFieldRow>) => {
    const list = getFields(section);
    const next = list.map((f) => (f.id === id ? { ...f, ...patch } : f));
    setFieldsForStep(section, next);

    const row = next.find((f) => f.id === id);
    if (row && row.key in initialData) {
      const k = row.key as keyof BiodataFormData;
      if (k === "gender") {
        update("gender", canonicalOption(row.value));
      } else if (typeof (initialData as unknown as Record<string, unknown>)[k] === "string") {
        update(k, row.value as never);
      }
    }
  };

  const onFieldMove = (section: FormFieldRow["section"], id: string, dir: -1 | 1) => {
    const list = [...getFields(section)];
    const i = list.findIndex((f) => f.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setFieldsForStep(section, list);
  };

  const onFieldRemove = (section: FormFieldRow["section"], id: string) => {
    setFieldsForStep(
      section,
      getFields(section).filter((f) => f.id !== id)
    );
  };

  const scrollToField = (id: string, label?: string) => {
    setFieldAddedMsg(label ? `Added: ${label}` : "Field added — scrolled up");
    window.setTimeout(() => setFieldAddedMsg(""), 2500);
    // Wait for React to paint the new row, then scroll + focus
    window.setTimeout(() => {
      const el = document.getElementById(`field-row-${id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-[#c4a35a]", "ring-offset-2");
        window.setTimeout(() => {
          el.classList.remove("ring-2", "ring-[#c4a35a]", "ring-offset-2");
        }, 1600);
        const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          "input:not([type=checkbox]), textarea, select"
        );
        input?.focus({ preventScroll: true });
      }
    }, 80);
  };

  const addField = (section: FormFieldRow["section"], preset?: FieldDef) => {
    const list = getFields(section);
    if (preset && list.some((f) => f.key === preset.key)) {
      // Already added — scroll to existing so user sees it
      const existing = list.find((f) => f.key === preset.key);
      if (existing) scrollToField(existing.id, existing.label);
      return;
    }
    if (preset) {
      const base = rowFromDef(preset, section);
      const translated = fieldLabel(lang, preset.key);
      const row = {
        ...base,
        label: translated !== preset.key ? translated : preset.label,
        placeholder: lang === "en" ? preset.placeholder : fieldPlaceholder(lang, preset.key),
      };
      setFieldsForStep(section, [...list, row]);
      scrollToField(row.id, row.label);
      return;
    }
    const row: FormFieldRow = {
      id: makeId(),
      key: `custom-${Date.now()}`,
      label: t(lang, "newField"),
      value: "",
      include: true,
      section,
      placeholder: t(lang, "enterValue"),
    };
    setFieldsForStep(section, [...list, row]);
    scrollToField(row.id, row.label);
  };

  /** Bring back a main field the user removed earlier. */
  const restoreDefault = (section: FormFieldRow["section"], def: FieldDef) => {
    const existing = getFields(section).find((f) => f.key === def.key);
    if (existing) {
      scrollToField(existing.id);
      return;
    }
    const [row] = applyLangToFields([rowFromDef(def, section)], lang);
    setFieldsForStep(section, [...getFields(section), row]);
    scrollToField(row.id);
  };

  const buildDataFromFields = useCallback((): BiodataFormData => {
    const all = [...personalFields, ...educationFields, ...familyFields, ...contactFields];
    const next: BiodataFormData = { ...data };
    // Reset every value that has a form row, so unchecked or deleted rows vanish from the preview
    for (const k of ROW_DATA_KEYS) (next as unknown as Record<string, unknown>)[k] = "";
    const customs: BiodataFormData["customFields"] = [];
    const fieldOrder: NonNullable<BiodataFormData["fieldOrder"]> = {
      personal: [],
      education: [],
      family: [],
      contact: [],
    };

    for (const f of all) {
      if (!f.include) continue;
      // Dropdown values are stored in English; the biodata shows them in the selected language
      const shown = f.type === "select" ? optionLabel(data.language, canonicalOption(f.value)) : f.value;
      const known =
        f.key in initialData &&
        !f.key.startsWith("custom-") &&
        !["maritalStatus", "gana", "diet", "disability", "complexion", "blood", "salary", "nativePlaceExtra", "hobbies", "expectations"].includes(f.key);

      const isCustom = !(f.key === "rashi" || f.key === "nakshatra" || f.key === "gotra" || f.key === "manglik" || known);
      const sectionKey = f.section || "personal";
      if (!fieldOrder[sectionKey]) fieldOrder[sectionKey] = [];
      fieldOrder[sectionKey]!.push(isCustom ? `custom:${f.id}` : f.key);

      if (f.key === "rashi" || f.key === "nakshatra" || f.key === "gotra") {
        (next as unknown as Record<string, unknown>)[f.key] = shown;
      } else if (f.key === "manglik") {
        next.manglik = (f.value as BiodataFormData["manglik"]) || "";
      } else if (known) {
        const k = f.key as keyof BiodataFormData;
        if (k === "gender") {
          next.gender = canonicalOption(f.value);
        } else if (typeof next[k] === "string" || next[k] === undefined) {
          (next as unknown as Record<string, unknown>)[k] = shown;
        }
      } else if (f.label.trim() && shown.trim()) {
        customs.push({ id: f.id, label: f.label, value: shown, include: true, section: f.section });
      }
    }
    next.customFields = customs;
    next.fieldOrder = fieldOrder;
    next.fullName = personalFields.find((f) => f.key === "fullName")?.value || data.fullName;
    return next;
  }, [data, personalFields, educationFields, familyFields, contactFields]);

  const next = () => {
    setError("");

    // Current step fields that are included must be filled before Next
    const sectionFields =
      step === 0
        ? personalFields
        : step === 1
          ? educationFields
          : step === 2
            ? familyFields
            : contactFields;

    const missing = sectionFields.filter(
      (f) => f.include && (f.required || findDef(f.key)?.required) && !(f.value || "").trim()
    );

    if (missing.length > 0) {
      const errs: Record<string, string> = {};
      for (const f of missing) {
        errs[f.id] = `${f.label} is required`;
      }
      setFieldErrors(errs);
      const names = missing.map((f) => f.label).slice(0, 4).join(", ");
      const more = missing.length > 4 ? ` +${missing.length - 4} more` : "";
      setError(`Please fill required fields: ${names}${more}`);
      try {
        const key = missing[0]?.key;
        if (key) {
          const el = document.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
            `[data-field-key="${key}"]`
          );
          el?.focus();
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } catch {
        /* ignore */
      }
      return;
    }
    setFieldErrors({});

    // Format checks (phone length, email, PIN, date of birth) — show under each field
    {
      const formatErrs: Record<string, string> = {};
      for (const f of sectionFields) {
        if (!f.include) continue;
        const err = validateValue(f.key, f.value, f.label);
        if (err) formatErrs[f.id] = err;
      }
      if (Object.keys(formatErrs).length > 0) {
        setFieldErrors(formatErrs);
        const first = sectionFields.find((f) => formatErrs[f.id]);
        setError(first ? formatErrs[first.id] : "Please fix the highlighted fields");
        try {
          const key = first?.key;
          if (key) {
            document
              .querySelector<HTMLInputElement>(`[data-field-key="${key}"]`)
              ?.focus();
          }
        } catch {
          /* ignore */
        }
        return;
      }
    }

    // Sync full name into data
    if (step === 0) {
      const name =
        personalFields.find((f) => f.key === "fullName")?.value?.trim() ||
        data.fullName;
      if (name) setData((prev) => ({ ...prev, fullName: name }));
    }

    // Save snapshot into main data, then advance
    setData(buildDataFromFields());

    // 4 steps: 0 personal → 1 education → 2 family → 3 contact → preview
    if (step < 3) {
      setStep(step + 1);
      scrollToFormTop();
      return;
    }
    setShowPreview(true);
    scrollToFormTop();
  };

  const prev = () => {
    if (showPreview) {
      // Always return to the form so the user can edit any field
      setShowPreview(false);
      setError("");
      // Stay on last form step (Contact / template) so they can re-preview quickly
      setStep(3);
      scrollToFormTop();
      return;
    }
    if (step > 0) {
      setStep(step - 1);
      scrollToFormTop();
    }
  };

  /** Applies a verified payment (new or recovered) to the screen. */
  const applyAccess = (a: StoredAccess) => {
    setAccessExp(a.exp);
    setPaidIdentity(a.identity);
    setNow(Date.now());
    setReceipt(a.receipt);
    setPendingId(null);

    // Persist the exact biodata that was paid for immediately, not only after the
    // debounced autosave effect. This protects the edit copy if the customer closes
    // the tab straight after payment/download.
    if (a.exp > Date.now() && sameIdentity(a.identity, currentIdentity())) {
      void savePaidSnapshot({
        data: { ...buildDataFromFields(), templateId: data.templateId },
        personalFields,
        educationFields: educationFields,
        familyFields,
        contactFields,
        exp: a.exp,
        at: Date.now(),
      }).then(() => setSnapshotExists(true));
    }
  };

  /** Confirms a payment that was taken but not confirmed yet (network dropped, app switch ...). */
  const confirmPending = async (silent = false): Promise<boolean> => {
    if (confirming || !getPendingPayment()) return false;
    setConfirming(true);
    try {
      const r = await confirmPendingPayment();
      if (r.status === "ok") {
        applyAccess(r.access);
        setError("");
        setShowReceipt(true);
        return true;
      }
      if (r.status === "failed") {
        setPendingId(getPendingPayment()?.paymentId ?? null);
        if (!silent) {
          setError(`We could not confirm payment ${r.paymentId} yet: ${r.message}. Your money is safe. Tap “Confirm payment” again in a moment.`);
        }
      } else {
        setPendingId(null);
      }
      return false;
    } finally {
      setConfirming(false);
    }
  };

  // Coming back from a UPI app / getting the internet back: confirm any waiting payment right away
  useEffect(() => {
    if (!PAYMENT_CONFIG.enabled) return;
    const retry = () => {
      if (document.visibilityState === "visible" && getPendingPayment()) void confirmPending(true);
    };
    document.addEventListener("visibilitychange", retry);
    window.addEventListener("online", retry);
    return () => {
      document.removeEventListener("visibilitychange", retry);
      window.removeEventListener("online", retry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirming]);

  // While the paid window is open, keep the paid biodata (and every edit of it) so that "Edit" can bring it back.
  // A DIFFERENT biodata (a "New" one) is never saved over it.
  useEffect(() => {
    if (!PAYMENT_CONFIG.enabled || !paid || !hydrated || accessExp === null) return;
    if (!sameIdentity(paidIdentity, currentIdentity())) return;
    const tm = window.setTimeout(() => {
      void savePaidSnapshot({
        data,
        personalFields,
        educationFields: educationFields,
        familyFields,
        contactFields,
        exp: accessExp,
        at: Date.now(),
      }).then(() => setSnapshotExists(true));
    }, 800);
    return () => window.clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid, hydrated, data, personalFields, educationFields, familyFields, contactFields, accessExp, paidIdentity]);

  // The window ended: Edit disappears and the stored biodata is deleted. Only "New" is left.
  useEffect(() => {
    if (accessExp === null) return;
    const wait = Math.max(0, accessExp - Date.now());
    const tm = window.setTimeout(() => {
      clearAccess();
      void clearPaidSnapshot();
      setAccessExp(null);
      setPaidIdentity(undefined);
      setSnapshotExists(false);
      setShowReceipt(false);
    }, wait + 200);
    return () => window.clearTimeout(tm);
  }, [accessExp]);

  const canRestorePaid = PAYMENT_CONFIG.enabled && paid && snapshotExists;
  const canEdit = canRestorePaid && !workingFresh;
  const minutesLeft = accessExp !== null ? Math.max(1, Math.ceil((accessExp - now) / 60000)) : 0;

  /** "New biodata": a clean form (a new biodata needs its own payment). */
  const startNew = () => {
    const hasData = !!(data.fullName?.trim() || getFields("contact").some((f) => f.key === "phone" && f.value));
    if (
      hasData &&
      !window.confirm(
        "Start a NEW biodata? Everything on the screen now will be cleared." +
          (canRestorePaid ? `\n\nYour paid biodata can be restored later for ${minutesLeft} more min.` : "")
      )
    ) {
      return;
    }
    try {
      try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
      try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    } catch {
      /* ignore */
    }
    void clearPhotos();
    const lng = data.language as Language;
    setData({
      ...initialData,
      language: lng,
      templateId: data.templateId,
      biodataTitle: t(lng, "defaultTitle") || initialData.biodataTitle,
      mantra: t(lng, "defaultMantra") || initialData.mantra,
    });
    setPersonalFields(applyLangToFields(defaultPersonalFields(), lng));
    setEducationFields(applyLangToFields(defaultEducationFields(), lng));
    setFamilyFields(applyLangToFields(defaultFamilyFields(), lng));
    setContactFields(applyLangToFields(defaultContactFields(), lng));
    setStep(0);
    setShowPreview(false);
    setShowReceipt(false);
    setError("");
    setWorkingFresh(true); // hide “Edit my biodata” while creating a new one
    scrollToFormTop();
  };

  /** "Edit": bring back the biodata that was paid for (only while the 12-hour window is open). */
  const editPaid = async () => {
    const snap = await loadPaidSnapshot();
    if (!snap) {
      setSnapshotExists(false);
      setError("The paid biodata is no longer available. Please create a new one.");
      return;
    }
    const cur = data.fullName?.trim();
    if (cur && cur !== snap.data.fullName && !window.confirm("Replace what is on the screen with your paid biodata?")) return;
    setData(snap.data);
    setPersonalFields(snap.personalFields);
    setEducationFields(snap.educationFields?.length ? snap.educationFields : defaultEducationFields());
    setFamilyFields(snap.familyFields);
    setContactFields(snap.contactFields);
    setStep(0);
    setShowPreview(false);
    setShowReceipt(false);
    setError("");
    setWorkingFresh(false);
    scrollToFormTop();
  };

  /** Builds the clean PDF from the preview and saves it. */
  const generatePdf = async () => {
    const card =
      document.getElementById("biodata-preview-card") ||
      document.querySelector<HTMLElement>("[data-biodata-preview]");
    if (!card) {
      setError("Preview card not found. Open Preview again.");
      return;
    }
    setIsGenerating(true);
    try {
      // Direct PDF download (no print dialog): card -> canvas -> A4 PDF -> save
      const { captureElementToPdf } = await import("@/lib/capturePreviewPdf");
      const safe = (data.fullName || data.biodataTitle || "biodata")
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase()
        .slice(0, 40);
      await captureElementToPdf(card, `${safe || "biodata"}-marriage-biodata.pdf`);
    } catch (err) {
      console.error(err);
      setError("PDF failed: " + (err instanceof Error ? err.message : "unknown"));
    } finally {
      setIsGenerating(false);
    }
  };

  /** Pay, then show the receipt. Never downloads by itself: a failed / cancelled payment ends in an error. */
  const startPayment = async () => {
    setPaying(true);
    try {
      const id = currentIdentity();
      const emailRow = getFields("contact").find((f) => f.key === "email" && f.value);
      const access = await payForDownload({
        name: id.name || undefined,
        dob: id.dob || undefined,
        email: emailRow?.value || undefined,
        contact: id.phone || undefined,
      });
      applyAccess(access);
      setShowReceipt(true); // receipt + "Download" button (a fresh tap works on every phone)
    } catch (err) {
      if (err instanceof PaymentCancelled) {
        setError("Payment was cancelled, so the PDF was not downloaded.");
      } else if (err instanceof PendingVerification) {
        // the money was taken: never ask for a second payment, just confirm this one
        setPendingId(err.paymentId);
        setError("Payment received. Confirming it… if this takes long, tap “Confirm payment”.");
        void confirmPending(true);
      } else if (err instanceof NetworkProblem) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Payment failed");
      }
    } finally {
      setPaying(false);
    }
  };

  /**
   * The ONLY way to a PDF when payment is on: the server must approve (paid window open + same biodata).
   * Anything else — expired, different person, network error — never produces a file.
   */
  const downloadWithAccess = async () => {
    const stored = loadAccess();
    const verdict = await authorizeDownload(stored, currentIdentity());
    if (verdict === "ok") {
      setAccessExp(stored!.exp);
      setPaidIdentity(stored!.identity);
      setReceipt(stored!.receipt);
      await generatePdf();
      return;
    }
    if (verdict === "error") {
      setError("Could not reach the server to check your payment. Please check your internet and tap Download again.");
      return;
    }
    // expired or a different biodata: a new payment is needed
    if (verdict === "expired") {
      clearAccess();
      void clearPaidSnapshot();
      setAccessExp(null);
      setSnapshotExists(false);
    }
    const msg =
      verdict === "different_person"
        ? `This looks like a NEW biodata (name, date of birth or mobile changed). Your earlier payment covers only the same biodata for ${PAYMENT_CONFIG.accessMinutes} minutes.\n\nPay ${formatInr(PAYMENT_CONFIG.priceInr * 100)} to download this one?`
        : `Your ${PAYMENT_CONFIG.accessMinutes}-minute edit window has ended.\n\nPay ${formatInr(PAYMENT_CONFIG.priceInr * 100)} to download again?`;
    if (window.confirm(msg)) await startPayment();
  };

  /** Download button */
  const downloadPdf = async () => {
    setError("");
    if (!showPreview) {
      setError("Please open Preview first, then Download.");
      return;
    }
    if (!PAYMENT_CONFIG.enabled) {
      await generatePdf();
      return;
    }
    if (getPendingPayment()) {
      // already paid, only the confirmation is missing: do NOT charge again
      if (!(await confirmPending())) return;
      return;
    }
    if (loadAccess()) {
      await downloadWithAccess();
      return;
    }
    await startPayment();
  };

  const currentSection: FormFieldRow["section"] =
    step === 0 ? "personal" : step === 1 ? "education" : step === 2 ? "family" : "contact";
  const currentFields = getFields(currentSection);

  const usedChipKeys = new Set(currentFields.map((f) => f.key));
  const labelOf = (d: FieldDef) => (fieldLabel(lang, d.key) !== d.key ? fieldLabel(lang, d.key) : d.label);
  const removedDefaults = MAIN_FIELDS[currentSection].filter((d) => !usedChipKeys.has(d.key));

  const previewData = useMemo(() => {
    if (!showPreview) return data;
    // Always keep the user-selected template
    return { ...buildDataFromFields(), templateId: data.templateId };
  }, [showPreview, data, buildDataFromFields]);

  return (
    <div ref={topRef} className="mx-auto w-full max-w-5xl min-w-0 scroll-mt-16 px-0 overflow-x-hidden">
      {/* Edit + New biodata side by side */}
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2.5">
        {canEdit && (
          <button
            type="button"
            onClick={() => void editPaid()}
            className="inline-flex items-center gap-2 rounded-full bg-[#7a5c14] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1c1917]"
          >
            <span aria-hidden>✎</span> Edit my biodata
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">{minutesLeft} min left</span>
          </button>
        )}
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-2 rounded-full border border-[#c4a35a] bg-white px-5 py-2.5 text-sm font-semibold text-[#7a5c14] shadow-sm transition hover:bg-[#faf6eb]"
        >
          <span aria-hidden>＋</span> New biodata
        </button>
      </div>
      {!showPreview && (
        <div className="mb-6 flex flex-wrap items-center justify-center gap-2 sm:mb-8">
          {STEP_KEYS.map((key, i) => (
            <button
              key={key}
              type="button"
              onClick={() => setStep(i)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition",
                step === i
                  ? "bg-stone-900 text-white shadow-md"
                  : step > i
                    ? "bg-[#f0ebe3] text-[#1c1917]"
                    : "bg-stone-100 text-stone-400"
              )}
            >
              {i + 1}. {t(lang, key)}
            </button>
          ))}
        </div>
      )}

      {!showPreview ? (
        <div className="w-full max-w-full overflow-hidden rounded-xl border border-[#e7e5e4]/80 bg-[#faf8f5] shadow-xl shadow-[#f0ebe3]/40 sm:rounded-2xl">
          <div className="h-1 bg-gradient-to-r from-[#c4a35a] via-[#c4a35a] to-[#c4a35a]" />

          <div className="p-3 sm:p-6 lg:p-8">
            {step === 0 && (
              <div className="mb-6 space-y-5">
                {/* Languages */}
                <div className="flex flex-wrap gap-2">
                  {LANGS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setLanguage(l.id as Language)}
                      aria-pressed={data.language === l.id}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition",
                        data.language === l.id
                          ? "bg-[#1c1917] text-[#e8d5a3]"
                          : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                {data.language !== "en" && (
                  <p className="-mt-3 text-xs text-stone-600">
                    Tip: type in English — suggestion words appear under each field. Tap a chip or press
                    Enter / comma to insert the first suggestion. Spelling is checked when you leave the field.
                  </p>
                )}

                {/* Profile photos — up to 3 */}
                <div className="rounded-xl border border-dashed border-[#c4a35a]/70 bg-gradient-to-br from-[#f0ebe3]/30/80 to-stone-50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-stone-700">{t(lang, "choosePhoto")}</p>
                    <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7a5c14] ring-1 ring-[#e7e5e4]">
                      {(data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).length}/3
                    </span>
                  </div>
                  <div className="flex flex-wrap items-start gap-3">
                    {(data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).map((photo, index) => (
                      <div key={`${photo.slice(0, 20)}-${index}`} className="group relative">
                        <div className={cn(
                          "flex h-24 w-20 items-center justify-center overflow-hidden rounded-xl bg-stone-200/80 ring-1",
                          index === 0 ? "ring-[#c4a35a] ring-2" : "ring-[#e7e5e4]"
                        )}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photo} alt={`Profile ${index + 1}`} draggable={false} className="h-full w-full select-none object-contain object-center" onContextMenu={(e) => e.preventDefault()} />
                        </div>
                        {index === 0 ? (
                          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#1c1917] px-2 py-0.5 text-[9px] font-bold text-white">Primary</span>
                        ) : (
                          <button type="button" onClick={() => setPrimaryPhoto(index)} className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[9px] font-semibold text-[#7a5c14] shadow ring-1 ring-[#e7e5e4]">Use primary</button>
                        )}
                        <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => removePhoto(index)} className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white shadow">×</button>
                      </div>
                    ))}
                    {((data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).length < 3) && (
                      <button
                        type="button"
                        aria-label="Add photo"
                        onClick={() => fileRef.current?.click()}
                        className="flex h-24 w-20 items-center justify-center rounded-xl border-2 border-dashed border-[#c4a35a] bg-white/70 transition hover:bg-[#faf6eb] active:scale-95"
                      >
                        <span className="text-2xl text-[#7a5c14]">+</span>
                      </button>
                    )}
                    <div className="mt-3 min-w-[180px] flex-1">
                      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhoto} />
                      {(data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).length < 3 && (
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="rounded-lg bg-[#7a5c14] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1c1917]"
                        >
                          Add photo
                        </button>
                      )}
                      <p className="mt-1 text-xs text-stone-500">{(data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).length < 3 ? "Add up to 3 photos. " : "3 photos added. "} The first/Primary photo is used in the main photo position.</p>
                      {(data.photoDataUrls || (data.photoDataUrl ? [data.photoDataUrl] : [])).length > 0 && (
                        <div className="mt-3 flex flex-wrap items-start gap-4">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Photo corners">
                              <span className="mr-1 w-14 text-xs font-semibold text-stone-600">Corners:</span>
                              {([["Square", 0], ["Rounded", 3], ["Extra round", 8]] as const).map(([label, r]) => (
                                <button
                                  key={label}
                                  type="button"
                                  role="radio"
                                  aria-checked={(data.photoRadius ?? 3) === r}
                                  onClick={() => update("photoRadius", r)}
                                  className={cn(
                                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                                    (data.photoRadius ?? 3) === r
                                      ? "border-[#7a5c14] bg-[#7a5c14] text-white"
                                      : "border-[#c4a35a] bg-white text-[#7a5c14] hover:bg-[#faf6eb]"
                                  )}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Photo size">
                              <span className="mr-1 w-14 text-xs font-semibold text-stone-600">Size:</span>
                              {([["Small", 60], ["Medium", 80], ["Large", 100]] as const).map(([label, v]) => (
                                <button
                                  key={label}
                                  type="button"
                                  role="radio"
                                  aria-checked={(data.photoSize ?? 100) === v}
                                  onClick={() => update("photoSize", v)}
                                  className={cn(
                                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                                    (data.photoSize ?? 100) === v
                                      ? "border-[#7a5c14] bg-[#7a5c14] text-white"
                                      : "border-[#c4a35a] bg-white text-[#7a5c14] hover:bg-[#faf6eb]"
                                  )}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                            <p className="max-w-[220px] text-[11px] text-stone-500">
                              Photos are printed on their own page, inside the template frame. The preview shows exactly how.
                            </p>
                          </div>
                          <PhotoLivePreview data={data} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-[180px] flex-1 rounded-lg border border-[#e7e5e4] bg-white/80 p-3 text-xs text-stone-600">
                      <p className="mb-1 font-semibold text-stone-700">{t(lang, "photoTips")}</p>
                      <ul className="list-inside list-disc space-y-0.5">
                        <li>{t(lang, "tip1")}</li>
                        <li>{t(lang, "tip2")}</li>
                        <li>{t(lang, "tip3")}</li>
                        <li>{t(lang, "tip4")}</li>
                        <li>{t(lang, "tip5")}</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Title, Mantra, then God photo */}
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label htmlFor="biodata-title" className="mb-1.5 block text-xs font-semibold text-stone-600">{t(lang, "title")}</label>
                    <input
                      id="biodata-title"
                      className={fieldClass}
                      value={data.biodataTitle || ""}
                      onChange={(e) => update("biodataTitle", e.target.value)}
                      placeholder="Biodata"
                    />
                  </div>
                  <div>
                    <label htmlFor="biodata-mantra" className="mb-1.5 block text-xs font-semibold text-stone-600">{t(lang, "mantra")}</label>
                    <input
                      id="biodata-mantra"
                      className={fieldClass}
                      value={data.mantra || ""}
                      onChange={(e) => update("mantra", e.target.value)}
                      placeholder="|| Shri Ganeshaya Namah ||"
                    />
                  </div>
                </div>
                <div className="flex justify-center">
                  <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-[#c4a35a] bg-[#faf6eb]/50 px-5 py-2.5">
                    <button
                      type="button"
                      onClick={() => setShowGodModal(true)}
                      disabled={!isGodVisible(data)}
                      className={cn(
                        "flex flex-col items-center gap-1 transition",
                        isGodVisible(data) ? "hover:opacity-80" : "cursor-not-allowed opacity-40"
                      )}
                    >
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#f0ebe3] to-[#f0ebe3]/30 ring-2 ring-[#f0ebe3]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={resolveGodSrc(data.godImage)} alt="" className="h-10 w-10 object-contain sm:h-11 sm:w-11" draggable={false} />
                      </span>
                      <span className="text-xs font-semibold text-[#7a5c14] underline">
                        {t(lang, "changeGod")}
                      </span>
                    </button>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#7a5c14] touch-manipulation sm:text-xs">
                      <input
                        type="checkbox"
                        checked={isGodVisible(data)}
                        onChange={(e) => update("showGodImage", e.target.checked)}
                        className="h-5 w-5 rounded border-[#c4a35a] accent-[#7a5c14] focus:ring-[#c4a35a]"
                      />
                      <span>{t(lang, "include")}</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Fields — 2-column grid on desktop for proper alignment */}
            <div className="space-y-3">
              <div className="mb-1">
                <h3 className="text-base font-bold tracking-wide text-stone-800 sm:text-lg">
                  {step === 0
                    ? t(lang, "personalDetails")
                    : step === 1
                      ? t(lang, "educationCareer") || "Education & Career"
                      : step === 2
                        ? t(lang, "familyDetails")
                        : t(lang, "contactDetails")}
                </h3>
                {step === 1 && (
                  <p className="mt-0.5 text-xs text-stone-500">
                    Highest education, degree, college, occupation and related career details
                  </p>
                )}
              </div>

              <div
                className={cn(
                  "grid gap-3 sm:gap-4",
                  currentSection === "contact"
                    ? "grid-cols-1"
                    : "grid-cols-1 lg:grid-cols-2"
                )}
              >
                {currentFields.map((f, idx) => (
                  <div
                    key={f.id}
                    className={cn(
                      f.type === "textarea" || f.key === "fullName" ? "md:col-span-2" : ""
                    )}
                  >
                    <FieldRow
                      field={f}
                      onChange={(id, patch) => {
                        onFieldChange(currentSection, id, patch);
                        if (patch.value !== undefined) {
                          setFieldErrors((prev) => {
                            if (!prev[id]) return prev;
                            const n = { ...prev };
                            delete n[id];
                            return n;
                          });
                        }
                      }}
                      onMove={(id, dir) => onFieldMove(currentSection, id, dir)}
                      onRemove={
                        f.required || findDef(f.key)?.required ? undefined : (id) => onFieldRemove(currentSection, id)
                      }
                      isFirst={idx === 0}
                      isLast={idx === currentFields.length - 1}
                      includeText={t(lang, "include")}
                      selectText={t(lang, "select")}
                      language={lang}
                      fieldError={fieldErrors[f.id]}
                      onValidate={(id, message) => {
                        setFieldErrors((prev) => {
                          if (!message) {
                            if (!prev[id]) return prev;
                            const n = { ...prev };
                            delete n[id];
                            return n;
                          }
                          return { ...prev, [id]: message };
                        });
                      }}
                      onTranslateValue={(id, value, src) =>
                        onFieldChange(currentSection, id, { value, latin: src, latinOut: value })
                      }
                    />
                  </div>
                ))}
              </div>

              {/* Add more details (optional): removed main fields + grouped extras */}
              <div className="mt-5 rounded-xl border border-[#e7e5e4] bg-[#faf6eb]/30 p-4">
                <p className="mb-3 text-sm font-medium text-stone-600">{t(lang, "addMore")}</p>
                {removedDefaults.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {removedDefaults.map((d) => (
                      <button
                        key={`restore-${d.key}`}
                        type="button"
                        onClick={() => restoreDefault(currentSection, d)}
                        className="rounded-full border border-[#c4a35a] bg-white px-3 py-1.5 text-xs font-semibold text-[#7a5c14] transition hover:bg-[#faf6eb]"
                      >
                        + {labelOf(d)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-3">
                  {OPTIONAL_GROUPS[currentSection].map((g) => (
                    <div key={g.id}>
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                        {fieldLabel(lang, `group_${g.id}`) !== `group_${g.id}` ? fieldLabel(lang, `group_${g.id}`) : g.id}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {g.fields.map((d) => {
                          const added = usedChipKeys.has(d.key);
                          return (
                            <button
                              key={d.key}
                              type="button"
                              disabled={added}
                              onClick={() => addField(currentSection, d)}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                                added
                                  ? "border-stone-200 bg-stone-100 text-stone-400"
                                  : "border-[#c4a35a] bg-white text-[#7a5c14] hover:bg-[#faf6eb]"
                              )}
                            >
                              + {labelOf(d)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add blank custom field */}
              <button
                type="button"
                onClick={() => addField(currentSection)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#c4a35a] bg-[#faf6eb]/40 py-3 text-sm font-semibold text-[#7a5c14] transition hover:bg-[#faf6eb]"
              >
                <span className="text-lg leading-none">+</span>
                {t(lang, "addField")}
              </button>
              {fieldAddedMsg && (
                <p className="mt-2 rounded-lg border border-[#e8dcc0] bg-[#faf6eb] px-3 py-2 text-center text-sm font-medium text-[#7a5c14]">
                  ✓ {fieldAddedMsg} — scroll up to edit
                </p>
              )}
            </div>

            {error && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
            )}

            <div className="mt-6 flex flex-col gap-2 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
              <button
                type="button"
                onClick={prev}
                disabled={step === 0}
                className="order-3 min-h-[44px] w-full rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-sm font-semibold text-stone-600 touch-manipulation disabled:opacity-40 hover:bg-stone-50 sm:order-1 sm:w-auto"
              >
                {t(lang, "goBack")}
              </button>
              <div className="order-1 flex w-full flex-col gap-2 sm:order-2 sm:w-auto sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  onClick={next}
                  className="min-h-[48px] w-full rounded-xl bg-[#7a5c14] px-6 py-3 text-sm font-bold text-white shadow-md touch-manipulation hover:bg-[#654a0f] sm:w-auto sm:py-2.5"
                >
                  {step < 3 ? t(lang, "nextStep") : t(lang, "previewBiodata")}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          <PreviewProtection>
            <BiodataPreview data={previewData} />
            <ExtraPhotosPreview data={previewData} />
          </PreviewProtection>

          {/* Template strip — pick another design, preview updates instantly */}
          <TemplateCarousel
            selectedId={data.templateId}
            onSelect={(id) => {
              try {
                sessionStorage.setItem("fbm-preferred-template", id);
              } catch {
                /* ignore */
              }
              update("templateId", id);
            }}
          />

          {/* Action buttons — same style as freebiodatamaker.com */}
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={prev}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2d3748] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#1a202c]"
            >
              <span aria-hidden>✎</span> Edit Biodata
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Start a new biodata? Current form data on screen will be cleared.")) {
                  startNew();
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#c4a35a] bg-white px-6 py-3 text-sm font-semibold text-[#7a5c14] shadow-sm transition hover:bg-[#faf6eb]"
            >
              <span aria-hidden>＋</span> New biodata
            </button>
            <button
              type="button"
              onClick={downloadPdf}
              disabled={isGenerating || paying}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f5a623] to-[#e67e22] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:from-[#e67e22] hover:to-[#d35400] disabled:opacity-60"
            >
              <span aria-hidden>↓</span>{" "}
              {isGenerating
                ? t(lang, "generating")
                : paying
                  ? "Opening payment…"
                  : PAYMENT_CONFIG.enabled && !paid
                    ? `Download Biodata · ${formatInr(PAYMENT_CONFIG.priceInr * 100)}`
                    : "Download Biodata"}
            </button>
            {PAYMENT_CONFIG.enabled && paid && receipt && (
              <button
                type="button"
                onClick={() => setShowReceipt(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#c4a35a] bg-white px-5 py-3 text-sm font-semibold text-[#7a5c14] shadow-sm transition hover:bg-[#faf6eb]"
              >
                🧾 Receipt
              </button>
            )}
          </div>
          {error && <p className="text-center text-sm text-red-600">{error}</p>}
          {PAYMENT_CONFIG.enabled && !paid && (
            <p className="text-center text-xs text-stone-500">
              One-time payment of {formatInr(PAYMENT_CONFIG.priceInr * 100)} (UPI, cards, net banking). After paying you can edit and
              re-download the SAME biodata for {PAYMENT_CONFIG.accessMinutes} minutes.
            </p>
          )}
          {PAYMENT_CONFIG.enabled && pendingId && (
            <div className="mx-auto max-w-md rounded-xl border border-amber-300 bg-amber-50 p-3 text-center text-sm text-amber-900">
              <p className="font-semibold">Payment received — confirming…</p>
              <p className="mt-0.5 text-xs">Payment ID: {pendingId}. You will NOT be charged again.</p>
              <button
                type="button"
                onClick={() => void confirmPending()}
                disabled={confirming}
                className="mt-2 rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {confirming ? "Confirming…" : "Confirm payment"}
              </button>
            </div>
          )}
          {PAYMENT_CONFIG.enabled && paid && accessExp !== null && (
            <p className="text-center text-xs font-medium text-green-700">
              Paid ✓ — you can edit and download this same biodata for {Math.max(1, Math.ceil((accessExp - now) / 60000))} more min. A new biodata requires a separate payment after this window ends.
            </p>
          )}
          {showReceipt && receipt && (
            <PaymentReceiptModal
              receipt={receipt}
              minutes={PAYMENT_CONFIG.accessMinutes}
              expiresAt={accessExp}
              busy={isGenerating}
              onDownloadBiodata={() => void downloadWithAccess()}
              onClose={() => setShowReceipt(false)}
            />
          )}

          <p className="text-center text-sm text-stone-500">
            Having trouble downloading or accessing an older biodata?{" "}
            <a
              href="#support"
              className="font-semibold text-[#b45309] underline-offset-2 hover:underline"
            >
              Click here
            </a>
          </p>

          {/* Support section */}
          <div
            id="support"
            className="mx-auto max-w-lg scroll-mt-20 rounded-2xl border border-[#f5d78e] bg-gradient-to-b from-[#fffbf0] to-[#fff8e7] p-6 shadow-sm sm:p-8"
          >
            <h3 className="text-center text-xl font-bold text-[#1c1917] sm:text-2xl">
              How can we support you?
            </h3>
            <p className="mt-1 text-center text-sm text-stone-600">
              किसी भी सवाल या समस्या के लिए हमसे संपर्क करें।
            </p>

            <div className="mt-5 space-y-3">
              <a
                href="mailto:support@bestmarriagebiodata.com"
                className="flex items-center gap-4 rounded-xl border border-[#f0e6c8] bg-white px-4 py-3.5 shadow-sm transition hover:border-[#e67e22]/40 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fff3e0] text-xl">
                  ✉️
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-stone-500">Email Support:</p>
                  <p className="truncate text-sm font-semibold text-[#b45309] sm:text-base">
                    support@bestmarriagebiodata.com
                  </p>
                </div>
              </a>

              <a
                href="https://wa.me/919773424517"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-xl border border-[#f0e6c8] bg-white px-4 py-3.5 shadow-sm transition hover:border-[#25d366]/50 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e8f8ef] text-xl">
                  💬
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-stone-500">WhatsApp Support:</p>
                  <p className="text-sm font-semibold text-[#15803d] sm:text-base">
                    +91 9773424517
                  </p>
                </div>
              </a>
            </div>
          </div>
        </div>
      )}

      {showGodModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowGodModal(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-bold text-stone-800">{t(lang, "selectGod")}</h3>
            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 sm:gap-3">
              {GOD_IMAGES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    update("godImage", g.src);
                    setShowGodModal(false);
                  }}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center rounded-xl border-2 bg-white p-1.5 transition hover:border-[#c4a35a] hover:bg-[#faf8f5] sm:p-2",
                    resolveGodSrc(data.godImage) === g.src
                      ? "border-[#c4a35a] ring-2 ring-[#e8d5a3]"
                      : "border-stone-100"
                  )}
                  title={g.label}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.src}
                    alt={g.label}
                    className="h-full w-full max-h-[52px] object-contain sm:max-h-[64px]"
                    draggable={false}
                  />
                </button>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-xs text-stone-400">{GOD_IMAGES.length} icons available</span>
              <button
                type="button"
                onClick={() => setShowGodModal(false)}
                className="rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50"
              >
                {t(lang, "close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
