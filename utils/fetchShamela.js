/**
 * Bayt al-Ilm — Live Al-Maktaba Al-Shamela (المكتبة الشاملة) Search
 *
 * Direct integration with shamela.ws to query 7,000+ classical Islamic books.
 * No external API keys required.
 */

import { analyzeQuery } from "./search.js";

const ARABIC_CONCEPT_TERMS = {
  udhr_bil_jahl:  "العذر بالجهل",
  sihr:           "حكم السحر",
  magic:          "حكم السحر",
  kufr:           "نواقض الإسلام",
  shirk:          "الشرك بالله",
  nawaqid_islam:  "نواقض الإسلام",
  mubtilat_salah: "مبطلات الصلاة",
  salah:          "أحكام الصلاة",
  tark_salah:     "حكم تارك الصلاة",
  salat_times:    "أوقات الصلاة",
  iman:           "حقيقة الإيمان",
  tawhid:         "كتاب التوحيد",
  bidah:          "حكم البدعة",
  sunnah:         "اتباع السنة",
  sawm:           "مفطرات الصيام",
  zakat:          "أحكام الزكاة",
  hajj:           "أحكام الحج",
  taharah:        "أحكام الطهارة",
  nikah:          "أحكام النكاح",
  music:          "تحريم المعازف والغناء",
  hijab:          "حكم الحجاب وستر الوجه",
  tawbah:         "شروط التوبة",
  mocking:        "الاستهزاء بالدين",
  scholars:       "مكانة أهل العلم",
  riba:           "تحريم الربا",
  smoking:        "حكم التدخين",
  photography:    "حكم التصوير",
  beard:          "حكم حلق اللحية",
  jeans:          "الإسبال",
  dua:            "أحكام الدعاء",
  quran:          "فضل القرآن وأحكامه",
  halal_food:     "المحرمات في الأكل والشرب",
  jinn:           "الجن والعين والرقية",
  qadar:          "القضاء والقدر",
};

/**
 * Determine the best Arabic search term for Shamela
 */
export function getShamelaSearchTerm(question) {
  const qLower = question.toLowerCase();

  // 1. Direct intent detection for specific fiqh & aqeedah queries
  const isNullifier = /nullif|invalidat|break|corrupt|spoil|mubtil|mufsid|naqid/i.test(qLower);
  const isPrayer    = /prayer|salah|salat|namaz/i.test(qLower);
  const isAblution  = /wudhu|wudu|ablution|taharah|purity/i.test(qLower);
  const isFasting   = /fast|fasting|sawm|siyam|ramadan/i.test(qLower);
  const isIslam     = /islam|iman|faith/i.test(qLower);

  if (isNullifier && isPrayer)  return "مبطلات الصلاة";
  if (isNullifier && isAblution) return "نواقض الوضوء";
  if (isNullifier && isFasting) return "مفطرات الصيام";
  if (isNullifier && isIslam)   return "نواقض الإسلام";

  if (/udhr|excuse/i.test(qLower) && /shirk|jahl|ignorance/i.test(qLower)) return "العذر بالجهل في الشرك";
  if (/smok|tobacco|cigarette|sigaret|shisha|hookah|vap/i.test(qLower))     return "حكم التدخين";
  if (/music|instrument|song|ma'azif/i.test(qLower))                         return "تحريم المعازف";
  if (/mock|ridicul|derid|scoff|istihza/i.test(qLower))                      return "الاستهزاء بالدين";
  if (/abandon|leave|leaving|tark/i.test(qLower) && isPrayer)                return "حكم تارك الصلاة";
  if (/riba|interest|usury/i.test(qLower))                                    return "تحريم الربا";
  if (/women|woman/i.test(qLower) && /internet|men|talk|chat|discuss/i.test(qLower)) return "مخالطة النساء للرجال";
  if (/hijab|niqab|veil|covering/i.test(qLower))                              return "حكم الحجاب وستر الوجه";
  if (/photograph|photo|picture|selfie|camera/i.test(qLower))                 return "حكم التصوير";
  if (/beard|shav/i.test(qLower))                                              return "حكم حلق اللحية";
  if (/isbal|isbaal|trouser|pant|jean/i.test(qLower))                         return "الإسبال";
  if (/backbit|ghib/i.test(qLower))                                            return "الغيبة";
  if (/jinn|evil.eye|ayn|ruqyah|ruqya/i.test(qLower))                          return "الجن والعين والرقية";
  if (/pork|pig|alcohol|khamr|intoxicant/i.test(qLower))                       return "المحرمات في الأكل والشرب";

  // 2. If the user asked in Arabic, clean and use their Arabic words
  const arabicWords = question.match(/[\u0600-\u06FF]+/g);
  if (arabicWords && arabicWords.length > 0) {
    return arabicWords.slice(0, 4).join(" ");
  }

  // 3. Check detected concepts with priority for specific concepts
  const analysis = analyzeQuery(question);
  const prioritizedConcepts = [
    "mubtilat_salah",
    "udhr_bil_jahl",
    "tark_salah",
    "nawaqid_islam",
    "smoking",
    "music",
    "mocking",
    "photography",
    "beard",
    "jinn",
    "halal_food",
    "sawm",
    "taharah",
    "zakat",
    "hajj",
    "nikah",
    "hijab",
    "riba",
    "salah",
    "salat_times",
    "tawhid",
    "shirk",
    "sihr",
    "bidah",
    "tawbah",
    "qadar",
  ];

  for (const p of prioritizedConcepts) {
    if (analysis.concepts.includes(p) && ARABIC_CONCEPT_TERMS[p]) {
      return ARABIC_CONCEPT_TERMS[p];
    }
  }

  for (const concept of analysis.concepts) {
    if (ARABIC_CONCEPT_TERMS[concept]) {
      return ARABIC_CONCEPT_TERMS[concept];
    }
  }

  if (isPrayer)  return "أحكام الصلاة";
  if (isFasting) return "أحكام الصيام";
  if (isAblution) return "أحكام الطهارة";

  return null;
}

/**
 * Search shamela.ws live and return structured book passages
 */
export async function fetchShamela(question, limit = 5, overrideTerm = null) {
  const term = getShamelaSearchTerm(question) || overrideTerm;
  if (!term) return [];

  try {
    const params = new URLSearchParams();
    params.set("term", term);

    const res = await fetch("https://shamela.ws/ajax/search", {
      method: "POST",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        Referer: "https://shamela.ws/search"
      },
      body: params.toString(),
      signal: AbortSignal.timeout(6000)
    });

    if (!res.ok) return [];

    const html = await res.text();
    const articleRegex = /<article class="srch-result">([\s\S]*?)<\/article>/g;
    let m;
    const items = [];

    while ((m = articleRegex.exec(html)) !== null && items.length < limit) {
      const article = m[1];
      const linkMatch = article.match(
        /href="(https:\/\/shamela\.ws\/book\/\d+\/\d+)"[^>]*><b>[\s\S]*?<span[^>]*>([^<]+)<\/span>[\s\S]*?<span class="text-gray">\[([^\]]+)\]<\/span>/
      );
      const pageMatch = article.match(
        /<span class="text-gray srch-page-ref">\(([^)]+)\)<\/span>/
      );
      const snippetMatch = article.match(
        /<span class="srch-snippet-text">([\s\S]*?)<\/span>/
      );

      if (linkMatch) {
        items.push({
          source:  "المكتبة الشاملة (Shamela)",
          book:    linkMatch[2].trim(),
          author:  linkMatch[3].trim(),
          page:    pageMatch ? pageMatch[1].trim() : "",
          url:     linkMatch[1],
          snippet: snippetMatch
            ? snippetMatch[1]
                .replace(/<[^>]+>/g, "")
                .replace(/\s+/g, " ")
                .trim()
            : ""
        });
      }
    }

    return items;
  } catch (err) {
    console.error("Shamela fetch error:", err?.message || err);
    return [];
  }
}

/**
 * Format Shamela results into context text for the AI prompt
 */
export function buildShamelaContext(shamelaResults) {
  if (!shamelaResults || shamelaResults.length === 0) return "";

  return shamelaResults
    .map((item, index) => {
      const lines = [
        `[SHAMELA CLASSICAL SOURCE ${index + 1}]`,
        `BOOK: ${item.book}`,
        `AUTHOR: ${item.author}`,
        `REFERENCE: ${item.page || "N/A"}`,
        `SHAMELA URL: ${item.url}`,
        "",
        `TEXT: ${item.snippet}`
      ];
      return lines.join("\n");
    })
    .join("\n\n==============================\n\n");
}
