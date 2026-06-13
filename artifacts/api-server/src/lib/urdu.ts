/**
 * SHANAKHT AI — Urdu Intelligence Engine: Transliteration Layer
 *
 * Normalizes Urdu script, Roman Urdu, and English name variants into a
 * single canonical token form so the Entity Resolution Engine can link
 * "Muhammad Ahmed", "M Ahmed", "Mohd Ahmed", "Chaudhary M Ahmed" and
 * "محمد احمد" into one unified citizen identity.
 */

/** Urdu script → Roman transliteration map (character level). */
const URDU_TO_ROMAN: Record<string, string> = {
  "ا": "a", "آ": "aa", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s",
  "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z",
  "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s",
  "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
  "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "w",
  "ہ": "h", "ھ": "h", "ء": "", "ی": "i", "ے": "e", "ئ": "i", "ٰ": "a",
  "ؤ": "o", "ۃ": "h", "ة": "h", "أ": "a", "إ": "i",
};

/**
 * Canonical name-token dictionary. Maps every known Roman Urdu / English
 * spelling variant of common Pakistani name tokens to one canonical form.
 */
const CANONICAL_TOKENS: Record<string, string> = {
  // محمد
  muhammad: "muhammad", mohammad: "muhammad", mohammed: "muhammad",
  muhammed: "muhammad", mohd: "muhammad", muhd: "muhammad", muhmd: "muhammad",
  md: "muhammad", m: "muhammad", mhd: "muhammad", mohamad: "muhammad",
  mhmd: "muhammad", // raw char-level transliteration of محمد
  // احمد
  ahmed: "ahmed", ahmad: "ahmed", ahmd: "ahmed", amhed: "ahmed",
  // علی
  ali: "ali", aly: "ali",
  // حسین / حسن
  hussain: "hussain", husain: "hussain", hussein: "hussain", hossain: "hussain",
  hassan: "hassan", hasan: "hassan",
  // عبد الـ
  abdul: "abdul", abdal: "abdul", abd: "abdul", abdel: "abdul",
  rehman: "rehman", rahman: "rehman", rahmaan: "rehman", rehmaan: "rehman",
  // شیخ / چوہدری / ملک / خان — honorifics & tribal prefixes
  shaikh: "shaikh", sheikh: "shaikh", sheik: "shaikh", shekh: "shaikh",
  chaudhry: "chaudhry", chaudhary: "chaudhry", chowdhury: "chaudhry",
  chaudry: "chaudhry", ch: "chaudhry",
  malik: "malik", malick: "malik",
  khan: "khan", khaan: "khan",
  syed: "syed", sayed: "syed", sayyid: "syed", said: "syed",
  // فاطمہ / عائشہ
  fatima: "fatima", fatimah: "fatima", fatma: "fatima",
  ayesha: "ayesha", aisha: "ayesha", aysha: "ayesha", aishah: "ayesha",
  // محمود / مسعود
  mahmood: "mahmood", mehmood: "mahmood", mahmud: "mahmood", mehmud: "mahmood",
  masood: "masood", masud: "masood", mesud: "masood",
  // طارق / فیصل / خالد
  tariq: "tariq", tarik: "tariq", tarique: "tariq",
  faisal: "faisal", faysal: "faisal", feisal: "faisal",
  khalid: "khalid", khaled: "khalid",
  // اقبال / جاوید / نوید
  iqbal: "iqbal", ikbal: "iqbal",
  javed: "javed", javaid: "javed", jawed: "javed", javid: "javed",
  naveed: "naveed", navid: "naveed", naved: "naveed",
  // بیگم / بی بی — female honorifics
  begum: "begum", baigum: "begum", bibi: "bibi",
  // قریشی / صدیقی / بٹ / بھٹی
  qureshi: "qureshi", quraishi: "qureshi", koreshi: "qureshi", qureshy: "qureshi",
  siddiqui: "siddiqui", siddiqi: "siddiqui", sidiqui: "siddiqui", siddique: "siddiqui",
  butt: "butt", bhatt: "butt", but: "butt",
  bhatti: "bhatti", bhati: "bhatti",
  // Raw character-level Urdu-script transliteration outputs → canonical.
  // (The char map yields consonant skeletons; anchor them to the same
  //  canonical tokens so Urdu-script records fuse with Roman/English ones.)
  chwhdri: "chaudhry",   // چوہدری
  mhmwd: "mahmood",      // محمود
  qrishi: "qureshi",     // قریشی
  sdiqi: "siddiqui",     // صدیقی
  shikh: "shaikh",       // شیخ
  hsn: "hassan",         // حسن
  hsin: "hussain",       // حسین
  tarq: "tariq",         // طارق
  fisl: "faisal",        // فیصل
  khald: "khalid",       // خالد
  aqbal: "iqbal",        // اقبال
  jawid: "javed",        // جاوید
  nwid: "naveed",        // نوید
  fatmh: "fatima",       // فاطمہ
  aaishh: "ayesha",      // عائشہ
  bt: "butt",            // بٹ
  bhti: "bhatti",        // بھٹی
  mlk: "malik",          // ملک
  sid: "syed",           // سید
  bigm: "begum",         // بیگم
  abdalrhmn: "abdul rehman", // عبدالرحمن (compound)
  abdalrhman: "abdul rehman",
};

/** Honorific / title tokens that carry no identity signal and are dropped. */
const HONORIFICS = new Set([
  "mr", "mrs", "ms", "dr", "prof", "haji", "hafiz", "maulana", "mian",
  "sahib", "sahiba", "janab", "muhtarma",
]);

/** True when the string contains Urdu / Arabic script codepoints. */
export function isUrduScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

/** Character-level Urdu → Roman transliteration. */
export function transliterateUrdu(text: string): string {
  let out = "";
  for (const ch of text) {
    if (URDU_TO_ROMAN[ch] !== undefined) out += URDU_TO_ROMAN[ch];
    else if (/[\u064B-\u065F\u0670]/.test(ch)) continue; // diacritics
    else out += ch;
  }
  return out;
}

export interface NormalizedName {
  /** Original input. */
  raw: string;
  /** Romanized form (if input was Urdu script). */
  romanized: string;
  /** Canonical normalized token sequence — the matching key. */
  canonical: string;
  /** Individual canonical tokens. */
  tokens: string[];
  /** Which script the input was detected as. */
  script: "urdu" | "roman_urdu" | "english";
}

/**
 * Full normalization pipeline:
 *   Urdu script → Roman → lowercase → strip honorifics → canonical tokens.
 */
export function normalizeName(name: string): NormalizedName {
  const script = isUrduScript(name) ? "urdu" : /\b(mohd|muhmd|ch|bibi|begum)\b/i.test(name) ? "roman_urdu" : "english";
  const romanized = isUrduScript(name) ? transliterateUrdu(name) : name;

  const tokens = romanized
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !HONORIFICS.has(t))
    .flatMap((t) => (CANONICAL_TOKENS[t] ?? t).split(" "));

  return {
    raw: name,
    romanized,
    canonical: tokens.join(" "),
    tokens,
    script,
  };
}

/** Demo table rows for the Transliteration Layer UI. */
export function transliterationExamples(): Array<{
  variants: string[];
  canonical: string;
  scripts: string[];
}> {
  return [
    { variants: ["محمد", "Muhammad", "Mohammad", "Mohd", "Muhmd", "M"], canonical: "muhammad", scripts: ["Urdu", "English", "English", "Roman Urdu", "Roman Urdu", "Initial"] },
    { variants: ["احمد", "Ahmed", "Ahmad", "Ahmd"], canonical: "ahmed", scripts: ["Urdu", "English", "English", "Roman Urdu"] },
    { variants: ["چوہدری", "Chaudhry", "Chaudhary", "Chowdhury", "Ch"], canonical: "chaudhry", scripts: ["Urdu", "English", "English", "Roman Urdu", "Roman Urdu"] },
    { variants: ["محمود", "Mahmood", "Mehmood", "Mahmud"], canonical: "mahmood", scripts: ["Urdu", "English", "Roman Urdu", "Roman Urdu"] },
    { variants: ["قریشی", "Qureshi", "Quraishi", "Qureshy"], canonical: "qureshi", scripts: ["Urdu", "English", "Roman Urdu", "Roman Urdu"] },
    { variants: ["صدیقی", "Siddiqui", "Siddiqi", "Siddique"], canonical: "siddiqui", scripts: ["Urdu", "English", "Roman Urdu", "Roman Urdu"] },
    { variants: ["شیخ", "Shaikh", "Sheikh", "Sheik"], canonical: "shaikh", scripts: ["Urdu", "English", "English", "Roman Urdu"] },
    { variants: ["عبدالرحمن", "Abdul Rehman", "Abd Rahman", "Abdel Rahmaan"], canonical: "abdul rehman", scripts: ["Urdu", "English", "Roman Urdu", "Roman Urdu"] },
  ];
}
