/**
 * Bayt al-Ilm — Hybrid-style local retrieval
 *
 * Designed for Islamic books stored in data/chunks.json.
 *
 * Features:
 * - Arabic normalization
 * - English normalization
 * - Exact term matching
 * - Phrase matching
 * - Synonym/concept expansion
 * - BM25-inspired scoring
 * - Title/metadata matching
 * - Query-term weighting
 * - Result diversity
 *
 * No external API required.
 */

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "it", "in", "on", "at", "to", "for", "of",
  "and", "or", "but", "not", "with", "this", "that", "are", "was",
  "were", "be", "been", "have", "has", "do", "does", "did", "will",
  "would", "could", "should", "may", "might", "can", "what", "which",
  "who", "whom", "how", "when", "where", "why", "i", "me", "my",
  "we", "our", "you", "your", "he", "his", "she", "her", "they",
  "their", "them", "about", "from", "into", "than", "then", "there",
  "this", "these", "those"
]);

/*
 * Concepts rather than simple word-for-word synonyms.
 *
 * The purpose is to increase recall when scholars use different
 * terminology for the same subject.
 */
const CONCEPTS = {
  udhr_bil_jahl: [
    "udhr",
    "udhr bil jahl",
    "udhr bil-jahl",
    "excuse of ignorance",
    "excused due to ignorance",
    "excuse due to ignorance",
    "excuse for ignorance",
    "excused",
    "excuse",
    "ignorance",
    "jahl",
    "العذر بالجهل",
    "عذر بالجهل",
    "العذر",
    "عذر",
    "الجهل",
    "جهل",
    "يعذر بالجهل",
    "قيام الحجة"
  ],

  sihr: [
    "magic",
    "sorcery",
    "witchcraft",
    "magician",
    "sahir",
    "sorcerer",
    "السحر",
    "الساحر",
    "ساحر",
    "حكم السحر",
    "حكم الساحر",
    "عمل السحر",
    "تعلم السحر",
    "الشعوذة",
    "الكهانة",
    "الرقى الشركية",
    "الشياطين"
  ],

  magic: [
    "sihr",
    "sorcery",
    "witchcraft",
    "magician",
    "sahir",
    "السحر",
    "الساحر",
    "حكم السحر",
    "حكم الساحر"
  ],

  kufr: [
    "disbelief",
    "unbelief",
    "kafir",
    "apostasy",
    "riddah",
    "murtadd",
    "disbeliever",
    "كفر",
    "كافر",
    "الكفر",
    "تكفير",
    "مرتد",
    "ردة",
    "الردة",
    "نواقض الإسلام"
  ],

  shirk: [
    "polytheism",
    "associating partners",
    "major shirk",
    "minor shirk",
    "شرك",
    "الشرك",
    "الشرك الأكبر",
    "الشرك الأصغر"
  ],

  nawaqid: [
    "nullifiers of islam",
    "nawaqid al islam",
    "apostasy",
    "riddah",
    "murtad",
    "نواقض الإسلام",
    "نواقض الاسلام",
    "الردة",
    "ruling of apostasy"
  ],

  mubtilat_salah: [
    "nullifier of salah",
    "nullifiers of salah",
    "nullifier of prayer",
    "nullifiers of prayer",
    "invalidator of salah",
    "invalidators of salah",
    "invalidator of prayer",
    "invalidators of prayer",
    "what invalidates salah",
    "what invalidates prayer",
    "what nullifies salah",
    "what nullifies prayer",
    "what breaks salah",
    "what breaks prayer",
    "breaks salah",
    "breaks prayer",
    "invalidates salah",
    "invalidates prayer",
    "nullifies the prayer",
    "nullifies prayer",
    "nullify the prayer",
    "nullify prayer",
    "invalidates the prayer",
    "invalidates prayer",
    "invalidate the prayer",
    "invalidate prayer",
    "prayer is nullified",
    "prayer is invalidated",
    "prayer becomes invalid",
    "render the prayer invalid",
    "things that invalidate the prayer",
    "things that nullify the prayer",
    "acts that invalidate the prayer",
    "acts that nullify the prayer",
    "mubtilat",
    "mubtilat al salah",
    "مبطلات الصلاة",
    "مبطلات",
    "مفسدات الصلاة",
    "مفسدات",
    "ما يبطل الصلاة",
    "ما يفسد الصلاة"
  ],

  tark_salah: [
    "abandoning prayer",
    "abandonment of prayer",
    "leaving prayer",
    "neglecting prayer",
    "not praying",
    "ترك الصلاة",
    "تارك الصلاة",
    "حكم تارك الصلاة"
  ],

  salah: [
    "salat",
    "prayer",
    "salaah",
    "namaz",
    "praying",
    "الصلاة",
    "صلاة",
    "أحكام الصلاة"
  ],

  iman: [
    "faith",
    "belief",
    "eeman",
    "imaan",
    "إيمان",
    "الإيمان"
  ],

  tawhid: [
    "tawheed",
    "monotheism",
    "oneness",
    "التوحيد",
    "توحيد"
  ],

  bidah: [
    "bid'ah",
    "innovation",
    "innovated",
    "newly invented",
    "بدعة",
    "البدعة",
    "مبتدع"
  ],

  sunnah: [
    "hadith",
    "prophetic tradition",
    "narration",
    "السنة",
    "سنة",
    "حديث",
    "أثر"
  ],

  istiwa: [
    "istiwa",
    "istawaa",
    "rose",
    "ascended",
    "above",
    "throne",
    "arsh",
    "الاستواء",
    "استوى",
    "فوق العرش",
    "العرش"
  ],

  uluw: [
    "uluw",
    "highness",
    "above",
    "elevated",
    "throne",
    "heaven",
    "sky",
    "العلو",
    "العلي",
    "فوق",
    "العرش"
  ],

  qadar: [
    "qadr",
    "qadar",
    "decree",
    "predestination",
    "destiny",
    "قدر",
    "القدر",
    "القضاء والقدر"
  ],

  riba: [
    "interest",
    "usury",
    "loan",
    "ربا",
    "الربا",
    "الفائدة"
  ],

  mocking: [
    "mock",
    "mocking",
    "ridicule",
    "ridiculing",
    "deride",
    "derision",
    "scoff",
    "scoffing",
    "belittle",
    "belittling",
    "istihza",
    "istihzaa",
    "الاستهزاء",
    "استهزاء",
    "السخرية",
    "سخرية"
  ],

  scholars: [
    "scholar",
    "scholars",
    "ulama",
    "ulema",
    "sheikh",
    "shaykh",
    "imam",
    "mufti",
    "reciters",
    "ahl al-ilm",
    "العلماء",
    "عالم",
    "أهل العلم",
    "الفقهاء"
  ],

  sawm: [
    "fasting",
    "fast",
    "sawm",
    "siyam",
    "ramadan",
    "suhoor",
    "iftar",
    "الصوم",
    "صوم",
    "الصيام",
    "رمضان",
    "مفطرات"
  ],

  zakat: [
    "zakah",
    "zakat",
    "charity",
    "sadaqah",
    "zakat al-fitr",
    "الزكاة",
    "زكاة",
    "الصدقة",
    "صدقة",
    "زكاة الفطر"
  ],

  hajj: [
    "pilgrimage",
    "umrah",
    "ihram",
    "tawaf",
    "arafah",
    "الحج",
    "حج",
    "العمرة",
    "عمرة",
    "الإحرام"
  ],

  taharah: [
    "purification",
    "purity",
    "wudhu",
    "wudu",
    "ghusl",
    "ablution",
    "tayammum",
    "najasa",
    "impure",
    "impurity",
    "الطهارة",
    "طهارة",
    "الوضوء",
    "الغسل",
    "النجاسة"
  ],

  nikah: [
    "marriage",
    "wedding",
    "wife",
    "husband",
    "spouse",
    "divorce",
    "talaq",
    "khul",
    "mahr",
    "dowry",
    "wali",
    "guardian",
    "النكاح",
    "نكاح",
    "الزواج",
    "الطلاق",
    "المهر"
  ],

  ruling: [
    "permissible",
    "prohibited",
    "lawful",
    "unlawful",
    "haram",
    "haraam",
    "halal",
    "makruh",
    "mustahabb",
    "wajib",
    "fard",
    "حلال",
    "حرام",
    "مكروه",
    "مستحب",
    "واجب",
    "حكم"
  ],

  music: [
    "music",
    "singing",
    "musical",
    "instrument",
    "instruments",
    "song",
    "songs",
    "ma'azif",
    "المعازف",
    "الغناء",
    "الموسيقى"
  ],

  hijab: [
    "modesty",
    "veil",
    "niqab",
    "awrah",
    "covering",
    "الحجاب",
    "حجاب",
    "النقاب",
    "العورة"
  ],

  tawbah: [
    "repent",
    "repentance",
    "forgiveness",
    "istighfar",
    "sin",
    "sins",
    "التوبة",
    "توبة",
    "الاستغفار",
    "مغفرة"
  ],

  smoking: [
    "smoking",
    "smoke",
    "smoker",
    "tobacco",
    "cigarette",
    "cigarettes",
    "cigaret",
    "sigaret",
    "vaping",
    "shisha",
    "hookah",
    "nargilah",
    "التدخين",
    "تدخين",
    "الدخان",
    "السيجار",
    "السجائر",
    "النارجيل",
    "الشيشة",
    "حكم التدخين"
  ],

  photography: [
    "photography",
    "photo",
    "picture",
    "image",
    "selfie",
    "camera",
    "video",
    "الصور",
    "التصوير",
    "الصورة",
    "حكم التصوير"
  ],

  beard: [
    "beard",
    "shave",
    "shaving",
    "facial hair",
    "لحية",
    "اللحية",
    "الحلق",
    "حكم حلق اللحية"
  ],

  jeans: [
    "jeans",
    "pants",
    "trousers",
    "isbal",
    "isbaal",
    "dragging garment",
    "الإسبال",
    "إسبال",
    "البنطلون"
  ],

  dua: [
    "dua",
    "du'a",
    "supplication",
    "prayer supplication",
    "invoke",
    "الدعاء",
    "دعاء",
    "السؤال من الله"
  ],

  quran: [
    "quran",
    "qur'an",
    "quran recitation",
    "reciting quran",
    "memorizing quran",
    "القرآن",
    "قرآن",
    "التلاوة",
    "حفظ القرآن"
  ],

  halal_food: [
    "halal food",
    "haram food",
    "pork",
    "alcohol",
    "intoxicant",
    "khamr",
    "slaughter",
    "dhabbah",
    "permissible food",
    "الذبح",
    "الخمر",
    "المحرمات في الأكل",
    "الخنزير",
    "الكحول"
  ],

  jinn: [
    "jinn",
    "djinn",
    "demon",
    "evil eye",
    "ayn",
    "ruqyah",
    "الجن",
    "جن",
    "العين",
    "الحسد",
    "الرقية"
  ],

  salat_times: [
    "prayer time",
    "prayer times",
    "fajr",
    "dhuhr",
    "asr",
    "maghrib",
    "isha",
    "الفجر",
    "الظهر",
    "العصر",
    "المغرب",
    "العشاء",
    "أوقات الصلاة"
  ]
};

function normalizeArabic(text) {
  return String(text || "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ـ/g, "");
}

function normalizeText(text) {
  return normalizeArabic(String(text || ""))
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[^\w\s\u0600-\u06FF']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text) {
  return normalizeText(text)
    .split(/\s+/)
    .filter(
      (token) =>
        token.length > 1 &&
        !STOP_WORDS.has(token)
    );
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

/**
 * Detect concepts represented in the question.
 *
 * Example:
 * "Is sihr kufr?"
 *
 * becomes:
 * sihr + kufr
 */
function detectConcepts(question) {
  const normalized = normalizeText(question);
  const tokens = tokenize(question);

  const concepts = new Set();

  for (const token of tokens) {
    if (CONCEPTS[token]) {
      concepts.add(token);
    }
  }

  /*
   * Arabic phrase / English phrase detection.
   */
  for (const [concept, terms] of Object.entries(CONCEPTS)) {
    for (const term of terms) {
      if (term.length >= 3 && normalized.includes(normalizeText(term))) {
        concepts.add(concept);
        break;
      }
    }
  }

  return [...concepts];
}

/**
 * Expand query using detected concepts.
 */
function expandQuery(question) {
  const originalTokens = tokenize(question);
  const concepts = detectConcepts(question);

  const terms = new Set(originalTokens);
  const conceptPhrases = [];
  const conceptNormalizedTerms = [];
  const conceptNormalizedMap = {};

  for (const concept of concepts) {
    terms.add(concept);
    const normList = [];

    for (const term of CONCEPTS[concept] || []) {
      for (const token of tokenize(term)) {
        terms.add(token);
      }
      const norm = normalizeText(term);
      if (norm.length >= 3) {
        conceptNormalizedTerms.push(norm);
        normList.push(norm);
        if (term.includes(" ")) {
          conceptPhrases.push(norm);
        }
      }
    }
    conceptNormalizedMap[concept] = normList;
  }

  return {
    originalTokens,
    concepts,
    conceptPhrases,
    conceptNormalizedTerms,
    conceptNormalizedMap,
    expandedTokens: [...terms]
  };
}

function countOccurrences(text, term) {
  if (!term) return 0;

  let count = 0;
  let index = 0;

  while ((index = text.indexOf(term, index)) !== -1) {
    count++;
    index += term.length;
  }

  return count;
}

/**
 * BM25-inspired term scoring.
 *
 * This is deliberately lightweight so it works with your existing
 * JSON database and doesn't require Elasticsearch/Typesense/etc.
 */
function bm25TermScore(
  term,
  documentTokens,
  documentSet,
  avgDocLength
) {
  if (!documentSet.has(term)) return 0;

  let frequency = 0;
  for (let i = 0; i < documentTokens.length; i++) {
    if (documentTokens[i] === term) frequency++;
  }

  const k1 = 1.5;
  const b = 0.75;

  const docLength = documentTokens.length || 1;

  return (
    ((frequency * (k1 + 1)) /
      (frequency +
        k1 *
          (1 - b + b * (docLength / Math.max(avgDocLength, 1)))))
  );
}

function phraseScore(normalizedText, normalizedPhrase) {
  if (!normalizedPhrase || normalizedPhrase.length < 3) {
    return 0;
  }

  const occurrences = countOccurrences(
    normalizedText,
    normalizedPhrase
  );

  if (occurrences === 0) return 0;

  /*
   * Phrases are very valuable in Islamic literature.
   */
  return Math.min(occurrences * 5, 15);
}

function scoreChunk(
  chunk,
  searchData,
  corpusStats
) {
  const text = normalizeText(chunk.text);

  if (!text) return 0;

  const tokens = tokenize(text);
  const tokenSet = new Set(tokens);

  let score = 0;

  /*
   * 1. Original query terms get the highest weight.
   */
  for (const term of searchData.originalTokens) {
    const bm = bm25TermScore(
      term,
      tokens,
      tokenSet,
      corpusStats.avgDocLength
    );

    if (bm > 0) {
      score += bm * 5;
    }
  }

  /*
   * Multi-concept co-occurrence boost:
   * When a query contains multiple concepts (e.g. shirk + excuse of ignorance),
   * passages that discuss BOTH concepts simultaneously must be prioritized.
   */
  if (searchData.concepts.length >= 2) {
    let conceptsPresent = 0;
    for (const concept of searchData.concepts) {
      const terms = searchData.conceptNormalizedMap?.[concept] || [];
      const hasConcept = terms.some((normT) => text.includes(normT) || tokenSet.has(normT));
      if (hasConcept) conceptsPresent++;
    }
    if (conceptsPresent >= 2) {
      score += 40 * conceptsPresent;
    }
  }

  /*
   * 2. Expanded conceptual terms.
   *
   * Lower weight than exact user terms.
   */
  for (const term of searchData.expandedTokens) {
    if (searchData.originalTokens.includes(term)) continue;

    const bm = bm25TermScore(
      term,
      tokens,
      tokenSet,
      corpusStats.avgDocLength
    );

    if (bm > 0) {
      score += bm * 1.7;
    }
  }

  /*
   * 3. Phrase matching.
   */
  const question = normalizeText(searchData.question);

  if (question.length > 4) {
    score += phraseScore(text, question) * 2;
  }

  /*
   * 4. Concept phrase matching.
   *
   * This catches things like:
   * "حكم السحر"
   * "نواقض الإسلام"
   * "ترك الصلاة"
   */
  for (const phrase of (searchData.conceptPhrases || [])) {
    score += phraseScore(text, phrase) * 2;
  }

  /*
   * 5. Book title relevance.
   */
  const book = normalizeText(chunk.book || "");

  for (const concept of searchData.concepts) {
    if (book.includes(normalizeText(concept))) {
      score += 2;
    }
  }

  /*
   * 5b. Fatawa book priority boost.
   *
   * Fatawa and scholar commentary books are the primary
   * sources for direct rulings. Boost them so they rank
   * above tafseer or matn when both contain the query terms.
   */
  const FATAWA_BOOKS = [
    "fatawa", "fatawah", "fatwa",
    "ibn baz", "ibn uthaymin", "uthaymeen", "al-uthaymeen",
    "ibn taymiyyah", "al-albani", "albaani",
    "fawzan", "al-fawzan", "salih al-fawzan",
    "zad al-mustaqni", "zad",
    "lajnah", "permanent committee",
    "umdatul ahkam", "umdah al ahkam",
    "sharh riyadh", "riyadh al-saliheen",
    "sharh nawawi", "nawawi 40",
    "manhaj al salikin",
    "sharh kitab at-tawhid"
  ];

  const bookLower = (chunk.book || "").toLowerCase();
  for (const keyword of FATAWA_BOOKS) {
    if (bookLower.includes(keyword)) {
      score += 4;
      break;
    }
  }

  /*
   * 6. Exact Arabic/English term presence.
   */
  for (const normalizedTerm of (searchData.conceptNormalizedTerms || [])) {
    if (
      normalizedTerm.length >= 4 &&
      text.includes(normalizedTerm)
    ) {
      score += 1.5;
    }
  }

  return score;
}

/**
 * Remove near-duplicate passages.
 *
 * We want evidence from different parts of books rather than
 * eight almost-identical overlapping chunks from one page.
 */
function isDuplicateResult(a, selected) {
  const aText = normalizeText(a.text);

  return selected.some((b) => {
    const bText = normalizeText(b.text);

    if (!aText || !bText) return false;

    const shorter =
      aText.length < bText.length ? aText : bText;
    const longer =
      aText.length < bText.length ? bText : aText;

    if (shorter.length < 80) return false;

    return longer.includes(shorter);
  });
}

/**
 * Main retrieval function.
 *
 * Returns diverse, high-quality evidence.
 */
export function searchChunks(chunks, question, topN = 10) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return [];
  }

  if (!question || typeof question !== "string") {
    return [];
  }

  const searchData = expandQuery(question);

  if (
    searchData.originalTokens.length === 0 &&
    searchData.concepts.length === 0
  ) {
    return [];
  }

  searchData.question = question;

  /*
   * Calculate average document length efficiently (sampled for speed).
   */
  const sampleSize = Math.min(chunks.length, 100);
  let sampleLength = 0;
  const step = Math.max(1, Math.floor(chunks.length / sampleSize));
  for (let i = 0; i < chunks.length && sampleLength < sampleSize * 200; i += step) {
    sampleLength += tokenize(chunks[i].text).length;
  }
  const avgDocLength = Math.max(1, Math.round(sampleLength / sampleSize));

  const corpusStats = {
    avgDocLength
  };

  /*
   * Fast candidate filter: only chunks containing at least one query/concept token
   * can score > 0. This avoids BM25 tokenizing on all 28,000+ chunks.
   */
  const filterTerms = [
    ...searchData.originalTokens,
    ...(searchData.conceptNormalizedTerms || []).slice(0, 20)
  ].filter((t) => t.length >= 3);

  let searchSpace = chunks;
  if (filterTerms.length > 0 && chunks.length > 300) {
    const matched = [];
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      if (!c.text) continue;
      const t = c.text.toLowerCase();
      for (let j = 0; j < filterTerms.length; j++) {
        if (t.includes(filterTerms[j])) {
          matched.push(c);
          break;
        }
      }
    }
    if (matched.length > 0) {
      searchSpace = matched;
    }
  }

  const scored = searchSpace
    .map((chunk, index) => ({
      chunk,
      index,
      score: scoreChunk(
        chunk,
        searchData,
        corpusStats
      )
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  /*
   * First collect highly relevant results while preventing
   * identical overlapping chunks from dominating.
   */
  const selected = [];

  for (const item of scored) {
    if (selected.length >= topN) break;

    if (!isDuplicateResult(item.chunk, selected)) {
      selected.push(item);
    }
  }

  /*
   * If deduplication removed too many, fill remaining slots.
   */
  if (selected.length < topN) {
    for (const item of scored) {
      if (selected.length >= topN) break;

      if (!selected.some((x) => x.index === item.index)) {
        selected.push(item);
      }
    }
  }

  return selected.map((item) => item.chunk);
}

/**
 * Useful for debugging the retrieval system.
 */
export function analyzeQuery(question) {
  const data = expandQuery(question);

  return {
    originalTokens: data.originalTokens,
    concepts: data.concepts,
    expandedTokens: data.expandedTokens
  };
}