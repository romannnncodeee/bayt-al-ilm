/**
 * Bayt al-Ilm — Live Ahl al-Hadeeth wal-Athar (alathar.net) Search
 *
 * Integrates with the search system at alathar.net which indexes
 * audio recordings and their transcripts (تفريغ) from major scholars:
 * - Sheikh al-Albani (محمد ناصر الالباني)
 * - Sheikh Salih al-Fawzan (صالح الفوزان)
 * - Sheikh Ibn Baz (عبد العزيز ابن باز)
 * - Sheikh Ibn Uthaymeen (محمد بن صالح العثيمين)
 * - Sheikh Abd al-Muhsin al-Abbad (عبد المحسن العباد)
 * - Sheikh Salih Al al-Sheikh (صالح آل الشيخ)
 *
 * Uses GET (not POST — POST is too slow on their server).
 * No API keys required.
 */

import { analyzeQuery } from "./search.js";

/**
 * Map English concept keywords to Arabic search terms for Al-Athar
 */
const CONCEPT_ARABIC = {
  mubtilat_salah: "مبطلات الصلاة",
  tark_salah:     "ترك الصلاة",
  salah:          "الصلاة",
  sawm:           "الصيام",
  smoking:        "التدخين",
  zakat:          "الزكاة",
  hajj:           "الحج",
  taharah:        "الطهارة",
  nikah:          "النكاح",
  music:          "المعازف والغناء",
  hijab:          "الحجاب",
  tawbah:         "التوبة",
  mocking:        "الاستهزاء بالدين",
  shirk:          "الشرك",
  kufr:           "الكفر",
  tawhid:         "التوحيد",
  bidah:          "البدعة",
  riba:           "الربا",
  nawaqid_islam:  "نواقض الإسلام",
  udhr_bil_jahl:  "العذر بالجهل",
  sihr:           "السحر",
  iman:           "الإيمان",
  scholars:       "أهل العلم",
  sunnah:         "السنة",
};

/**
 * Determine the best Arabic search term for Al-Athar
 */
export function getAtharSearchTerm(question) {
  const q = question.toLowerCase();

  // 1. Direct intent detection
  const isNullifier = /nullif|invalidat|break|mubtil|mufsid|naqid/i.test(q);
  const isPrayer    = /prayer|salah|salat|namaz/i.test(q);
  const isWudhu     = /wudhu|wudu|ablution/i.test(q);
  const isFasting   = /fast|sawm|siyam|ramadan/i.test(q);
  const isIslam     = /islam|nawaqid/i.test(q);

  if (isNullifier && isPrayer)  return "مبطلات الصلاة";
  if (isNullifier && isWudhu)   return "نواقض الوضوء";
  if (isNullifier && isFasting) return "مفطرات الصيام";
  if (isNullifier && isIslam)   return "نواقض الإسلام";

  if (/smok|tobacco|cigarette|sigaret/i.test(q))                                return "التدخين";
  if (/music|instrument|song|ma.azif/i.test(q))                                 return "المعازف";
  if (/mock|ridicul|derid|scoff|istihza/i.test(q))                              return "الاستهزاء بالدين";
  if ((/abandon|leave|tark/i.test(q)) && isPrayer)                              return "حكم تارك الصلاة";
  if (/riba|interest|usury/i.test(q))                                            return "الربا";
  if (/hijab|niqab|veil|cover/i.test(q))                                         return "الحجاب";
  if (/women|woman/i.test(q) && /internet|men|talk|discuss/i.test(q))           return "مخالطة النساء للرجال";
  if (/backbit|ghib/i.test(q))                                                    return "الغيبة";
  if (/jinn|magic|sihr|sorcery/i.test(q))                                         return "السحر والجن";
  if (/tawbah|repent/i.test(q))                                                    return "التوبة";
  if (/bidah|innovat/i.test(q))                                                    return "البدعة";
  if (/haram|forbid|prohibit/i.test(q) && /food|eat|drink/i.test(q))             return "المحرمات في الأكل والشرب";
  if (/zakat|zakah/i.test(q))                                                      return "الزكاة";
  if (/hajj|umrah/i.test(q))                                                       return "الحج";

  // 2. If Arabic text in question, detect topic & strip scholar names / stop-words (sheekhid filters the scholar)
  if (/تدخين|دخان|سجائر/.test(question)) return "التدخين";

  const arabicStop = new Set([
    "عن", "ما", "هو", "هي", "هل", "كيف", "أين", "متى", "في", "من", "على", "إلى", "الى",
    "حكم", "رأي", "قول", "فتوى", "الشيخ", "شيخ", "إمام", "الإمام",
    "ابن", "بن", "باز", "الألباني", "الالباني", "الفوزان", "العثيمين", "العباد", "الجامي"
  ]);
  const arabicWords = (question.match(/[\u0600-\u06FF]+/g) || []).filter((w) => !arabicStop.has(w));
  if (arabicWords.length > 0) {
    return arabicWords.slice(0, 4).join(" ");
  }

  // 3. Use concept map
  const analysis = analyzeQuery(question);
  const prioritized = [
    "mubtilat_salah", "nawaqid_islam", "udhr_bil_jahl", "tark_salah",
    "smoking", "music", "mocking", "sihr", "bidah", "riba",
    "sawm", "taharah", "zakat", "hajj", "nikah", "hijab",
    "tawbah", "salah", "tawhid", "shirk", "kufr", "iman",
  ];

  for (const p of prioritized) {
    if (analysis.concepts.includes(p) && CONCEPT_ARABIC[p]) {
      return CONCEPT_ARABIC[p];
    }
  }

  for (const c of analysis.concepts) {
    if (CONCEPT_ARABIC[c]) return CONCEPT_ARABIC[c];
  }

  if (isPrayer)  return "الصلاة";
  if (isFasting) return "الصيام";
  if (isWudhu)   return "الطهارة";

  return null;
}

/**
 * Parse card blocks from Al-Athar search results HTML
 */
function parseAtharCards(html, limit) {
  const results = [];
  const cards = html.split('<div class="card mb-4"');

  for (let i = 1; i < cards.length && results.length < limit; i++) {
    const card = cards[i];

    // Title from content link
    const titleMatch = card.match(/op=codevi[^"]*"[^>]*>([\s\S]*?)<\/a>/);
    const title = titleMatch
      ? titleMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
      : null;
    if (!title) continue;

    // URL for the content view
    const urlMatch = card.match(/href="(\/home\/esound\/index\.php\?op=codevi[^"]+)"/);
    const url = urlMatch
      ? "https://alathar.net" + urlMatch[1].replace(/&amp;/g, "&")
      : null;

    // Scholar name from card-footer
    const scholarMatch = card.match(/<div class="card-footer[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const scholar = scholarMatch
      ? scholarMatch[1].replace(/<[^>]+>/g, "").trim()
      : "";

    // Transcript excerpt from text-justify div (rich transcript text)
    const excerptMatch = card.match(/<div class="text-justify"[^>]*>([\s\S]*?)<a class=/);
    const excerpt = excerptMatch
      ? excerptMatch[1]
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<span[^>]*>/gi, "")
          .replace(/<\/span>/gi, "")
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 500)
      : "";

    // Book / series from card-header link
    const seriesMatch = card.match(/<div class="card-header[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const series = seriesMatch
      ? seriesMatch[1].replace(/<[^>]+>/g, "").trim()
      : "";

    // Transcript excerpt or title fallback
    const hasExcerpt = Boolean(excerpt && excerpt.length > 10);
    const finalExcerpt = hasExcerpt ? excerpt : (series ? `${title} (${series})` : title);

    if (url && title) {
      results.push({
        source:        "أهل الحديث والأثر (Al-Athar)",
        scholar,
        series,
        title,
        url,
        excerpt:       finalExcerpt,
        hasTranscript: hasExcerpt,
      });
    }
  }

  return results;
}

/**
 * Detect if user asked about a specific scholar indexed on alathar.net
 */
function getAtharScholarId(question) {
  const q = question.toLowerCase();
  if (/albani|albaani|الألباني|الالباني/i.test(q))            return 1;
  if (/fawzan|fauzan|الفوزان/i.test(q))                       return 3;
  if (/abbad|العباد/i.test(q))                                return 4;
  if (/al.?sheikh|آل الشيخ/i.test(q))                         return 5;
  if (/uthaym|othaym|uthaim|othaim|العثيمين/i.test(q))        return 6;
  if (/ibn\s*baz|bin\s*baz|ابن باز/i.test(q))                 return 7;
  if (/mashhur|مشهور/i.test(q))                               return 8;
  if (/jami|الجامي/i.test(q))                                 return 9;
  return 0;
}

/**
 * Fetch full transcript text from an Al-Athar codevi page
 */
async function enrichAtharTranscripts(cards, headers) {
  await Promise.all(
    cards.slice(0, 3).map(async (item) => {
      try {
        const res = await fetch(item.url, {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return;
        const html = await res.text();
        const tj = html.match(/<div class=["']text-justify["'][^>]*>([\s\S]*?)<\/div>/);
        if (tj) {
          const clean = tj[1]
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (clean.length > item.excerpt.length) {
            item.fullTranscript = clean.slice(0, 1800);
            item.hasTranscript = true;
          }
        }
      } catch {
        // Keep card excerpt fallback
      }
    })
  );
  return cards;
}

/**
 * Fetch results from alathar.net — using GET with retry on temporary MySQL overload
 */
export async function fetchAlAthar(question, limit = 4, overrideTerm = null) {
  const term = getAtharSearchTerm(question) || overrideTerm;
  if (!term) return [];

  const sheekhid = getAtharScholarId(question);
  const encoded = encodeURIComponent(term);
  const url = `https://alathar.net/home/esound/index.php?op=search&query=${encoded}&sheekhid=${sheekhid}&type=1&queryin=1`;

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ar,en;q=0.5",
    Referer: "https://alathar.net/home/esound/index.php?op=search",
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) continue;

      const html = await res.text();

      // If alathar MySQL has "Too many connections", wait briefly and retry
      if (html.includes("Too many connections")) {
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        return [];
      }

      const cards = parseAtharCards(html, limit);
      if (cards.length > 0) return await enrichAtharTranscripts(cards, headers);
    } catch (err) {
      console.warn("Al-Athar queryin=1 attempt failed:", err?.message || err);
    }

    // Fallback to queryin=0 (titles) immediately if queryin=1 returned 0 or timed out
    try {
      const titleUrl = `https://alathar.net/home/esound/index.php?op=search&query=${encoded}&sheekhid=${sheekhid}&type=1&queryin=0`;
      const resTitle = await fetch(titleUrl, { headers, signal: AbortSignal.timeout(6000) });
      if (resTitle.ok) {
        const titleHtml = await resTitle.text();
        if (!titleHtml.includes("Too many connections")) {
          const titleCards = parseAtharCards(titleHtml, limit);
          if (titleCards.length > 0) return await enrichAtharTranscripts(titleCards, headers);
        }
      }
    } catch (err) {
      if (attempt === 2) {
        console.error("Al-Athar fetch error:", err?.message || err);
      }
    }
  }

  return [];
}

/**
 * Build context text for the AI prompt from Al-Athar results
 */
export function buildAtharContext(atharResults) {
  if (!atharResults || atharResults.length === 0) return "";

  return atharResults
    .map((item, index) => {
      const lines = [
        `[AL-ATHAR SOURCE ${index + 1}]`,
        `SCHOLAR: ${item.scholar}`,
        `SERIES: ${item.series}`,
        `QUESTION TITLE: ${item.title}`,
        `URL: ${item.url}`,
        "",
        item.hasTranscript
          ? `SCHOLAR'S ANSWER (Arabic transcript): ${item.fullTranscript || item.excerpt}`
          : `NOTE: Audio-only recording on Al-Athar (no written answer transcript available on this page).`,
      ];
      return lines.join("\n");
    })
    .join("\n\n==============================\n\n");
}
