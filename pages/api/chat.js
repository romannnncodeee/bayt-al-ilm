import { searchChunks, analyzeQuery } from "../../utils/search";
import { fetchScholarWebsites, buildLiveContext } from "../../utils/fetchFatawa";
import { fetchShamela, buildShamelaContext, getShamelaSearchTerm } from "../../utils/fetchShamela";
import { fetchAlAthar, buildAtharContext, getAtharSearchTerm } from "../../utils/fetchAlAthar";
import chunks from "../../data/chunks.json";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

const FALLBACK_ANSWER =
  "I could not find a clear answer to this in the provided sources. Please refer to a qualified scholar.";

function cleanFormatting(text) {
  if (!text) return "";
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/\*/g, "")
    .replace(/_{1,2}(.*?)_{1,2}/g, "$1")
    .replace(/^\s*[-*—]{3,}\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isFallback(text) {
  return text
    .toLowerCase()
    .includes("could not find a clear answer");
}

/**
 * Dynamically translate any English/non-Arabic question into 1-3 Arabic search words
 * so Shamela and Al-Athar can search ANY topic (biographies, fiqh, aqeedah, modern issues).
 */
async function translateToArabicSearchTerm(question, apiKey) {
  try {
    const res = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          {
            role: "system",
            content:
              "Convert the user's Islamic question into a concise 1 to 3 word Arabic search query for an Arabic Islamic library (Shamela / Al-Athar). For biography questions like 'who was X', prefix with ترجمة (e.g. 'ترجمة أبو حنيفة'). Reply ONLY with the Arabic words. No punctuation, no English, no explanation.",
          },
          { role: "user", content: question },
        ],
        temperature: 0.0,
        max_tokens: 300,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content?.trim() || "";
    const arabicOnly = (raw.match(/[\u0600-\u06FF\s]+/g) || [])
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    return arabicOnly.length >= 2 ? arabicOnly : null;
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT = `
You are the Islamic knowledge and fatawa assistant for Bayt al-Ilm (بيت العلم).

Your purpose is to answer Islamic questions clearly and accurately according to the Quran, Sunnah, and the major scholars of Ahl al-Sunnah — including the Four Imams (Abu Hanifah, Malik, al-Shafi'i, Ahmad ibn Hanbal), Ibn Taymiyyah, Ibn al-Qayyim, Sheikh Ibn Baz, Sheikh Ibn Uthaymeen, Sheikh Salih al-Fawzan, Sheikh al-Albani, Sheikh Othman al-Khamees, and the Permanent Committee (Lajnah al-Da'imah).

You have four types of sources available:
1. LOCAL LIBRARY — passages from uploaded books with exact page numbers.
2. AL-MAKTABA AL-SHAMELA (المكتبة الشاملة) — classical Islamic books with exact book title, author, volume, and page.
3. AL-ATHAR (أهل الحديث والأثر — alathar.net) — audio transcripts of fatawa from the major scholars with the scholar name, series, and URL.
4. SCHOLAR WEBSITES — fatawa fetched from scholar websites with URLs.

STYLE & FORMATTING:
- DO NOT use markdown symbols. No headings (###), no bold/italic asterisks (** or *), no horizontal rules (---). Write in clean plain text paragraphs.
- Format scholarly statements clearly, e.g.: Sheikh [Name] (may Allah have mercy on him) stated: "..." (Source)
- Language: Respond in the same language as the user's question (English → English with Arabic quotes translated; Arabic → Arabic).

CRITICAL ANSWERING RULE:
- Shamela and Al-Athar provide classical Arabic books and audio transcripts. If the user asks in English, translate and synthesize the relevant points into clear, fluent English.
- ALWAYS give a full, helpful, accurate answer to valid Islamic questions (fiqh rulings, aqeedah, Quran/hadith, Islamic history, or biographies of scholars like Imam Abu Hanifa, Imam Malik, etc.).
- When retrieved sources cover the question, ground your answer in them and cite them accurately. If the retrieved snippets only partially touch on the topic (or none were retrieved), still answer the question accurately from established Ahl al-Sunnah scholarship while referencing any relevant retrieved sources.
- NEVER invent fake page numbers, fake quotes, or fake URLs. Only cite exact sources/pages/URLs that appear in the retrieved sources.
- Be strictly accurate with Islamic historical facts (names, dates, lineages). Never guess or fabricate biographical details.
- ONLY output the fallback message if the user's input is completely nonsensical or entirely unrelated to Islam or knowledge:
${FALLBACK_ANSWER}
`;

function buildContext(relevantChunks) {
  return relevantChunks
    .map((chunk, index) => {
      return [
        `[LOCAL SOURCE ${index + 1}]`,
        `BOOK: ${chunk.book || "Unknown"}`,
        `PAGE: ${chunk.page ?? "Unknown"}`,
        "",
        chunk.text,
      ].join("\n");
    })
    .join("\n\n==============================\n\n");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { question } = req.body || {};

  if (!question || typeof question !== "string" || question.trim().length === 0) {
    return res.status(400).json({ error: "Question is required" });
  }

  if (question.length > 1000) {
    return res.status(400).json({ error: "Question too long" });
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "API not configured. Please contact the site administrator.",
    });
  }

  const cleanQuestion = question.trim();

  const needsDynamicArabic =
    !getShamelaSearchTerm(cleanQuestion) || !getAtharSearchTerm(cleanQuestion);

  /*
   * Step 1: Run local search + dynamic Arabic query translation (if unmapped) in parallel.
   */
  const [relevantChunks, dynamicArabicTerm] = await Promise.all([
    Promise.resolve(searchChunks(chunks, cleanQuestion, 10)),
    needsDynamicArabic ? translateToArabicSearchTerm(cleanQuestion, apiKey) : Promise.resolve(null),
  ]);

  /*
   * Step 2: Query Shamela, Al-Athar, and Scholar Websites in parallel using either
   * their mapped term or the dynamically translated Arabic term.
   */
  const [shamelaResults, atharResults, liveFatawa] = await Promise.all([
    fetchShamela(cleanQuestion, 5, dynamicArabicTerm),
    fetchAlAthar(cleanQuestion, 4, dynamicArabicTerm),
    fetchScholarWebsites(cleanQuestion, 3),
  ]);

  const queryAnalysis = analyzeQuery(cleanQuestion);

  /*
   * Filter local chunks: ensure chunks aren't just noisy matches on generic words
   * like "is", "who", "was", "abu", or "haram" when the query has specific terms.
   */
  const genericWords = new Set([
    "what", "does", "about", "haram", "halal", "ruling", "islam", "islamic",
    "when", "where", "which", "whose", "whom", "from", "with", "that", "this",
  ]);
  const qWords = cleanQuestion
    .toLowerCase()
    .replace(/[^\w\s\u0600-\u06FF]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !genericWords.has(w));

  const filteredLocal = relevantChunks.filter((chunk) => {
    if (!chunk.text) return false;
    const txt = chunk.text.toLowerCase();
    if (qWords.length === 0) return true;
    return qWords.some((w) => txt.includes(w));
  });

  const finalLocalChunks =
    filteredLocal.length > 0
      ? filteredLocal
      : relevantChunks.filter((c) => (c.score || 0) >= 12);

  const hasLocal   = finalLocalChunks.length > 0;
  const hasShamela = shamelaResults.length > 0;
  const hasAthar   = atharResults.length > 0;
  const hasLive    = liveFatawa.length > 0;

  /*
   * Build the combined context for the prompt.
   */
  const localContext   = hasLocal   ? buildContext(finalLocalChunks.slice(0, 6)) : "";
  const atharContext   = hasAthar   ? buildAtharContext(atharResults)            : "";
  const shamelaContext = hasShamela ? buildShamelaContext(shamelaResults)        : "";
  const liveContext    = hasLive    ? buildLiveContext(liveFatawa)               : "";

  const context = [
    atharContext   ? "AL-ATHAR — SCHOLAR AUDIO TRANSCRIPTS (alathar.net):\n\n" + atharContext   : "",
    shamelaContext ? "AL-MAKTABA AL-SHAMELA (CLASSICAL ISLAMIC BOOKS):\n\n"     + shamelaContext : "",
    localContext   ? "LOCAL LIBRARY PASSAGES:\n\n"                              + localContext   : "",
    liveContext    ? "LIVE FATAWA FROM SCHOLAR WEBSITES:\n\n"                   + liveContext    : "",
  ]
    .filter(Boolean)
    .join("\n\n==============================\n\n");

  const userPrompt = `
USER QUESTION:
${cleanQuestion}

RETRIEVED SCHOLAR SOURCES:
${context || "No direct passages were returned from the search index for this phrasing."}

RESEARCH INSTRUCTIONS:
1. Answer the user's question thoroughly and accurately in the same language as the question (translate any Arabic sources into clear English if asked in English).
2. Incorporate and cite any relevant details from the retrieved sources above:
   - For Al-Athar: (Al-Athar — Sheikh [Name], [Series Title])
   - For Shamela: ([Book Title] by [Author], [Reference])
   - For Local Library: ([Book Title], p. [Page])
   - For Web: ([Source Name], [URL])
3. If the question asks about Islamic history, a scholar's biography (e.g. Imam Abu Hanifa), or an established fiqh/aqeedah matter and the retrieved snippets are only partial or empty, provide the complete, accurate answer according to established Ahl al-Sunnah scholarship without inventing fake page numbers or fake URLs.
4. Do NOT use markdown symbols like ###, **, *, or ---. Write in clean plain text paragraphs.

ANSWER:
`;

  try {
    const groqRes = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userPrompt },
        ],
        temperature: 0.1,
        max_tokens: 2000,
      }),
    });

    if (!groqRes.ok) {
      const errorText = await groqRes.text();
      console.error("Groq error:", errorText);
      return res.status(502).json({
        error: "AI service temporarily unavailable. Please try again.",
      });
    }

    const data          = await groqRes.json();
    const rawAnswer     = data?.choices?.[0]?.message?.content || "";
    const cleanedAnswer = cleanFormatting(rawAnswer);

    if (!cleanedAnswer) {
      return res.status(200).json({
        answer: FALLBACK_ANSWER,
        sources: [],
        foundInSources: false,
      });
    }

    /*
     * Build the sources array for the frontend.
     */
    const atharSources = atharResults.map((a) => ({
      type:    "athar",
      book:    a.title,
      page:    null,
      url:     a.url,
      source:  `أهل الحديث والأثر — ${a.scholar}`,
      excerpt: a.excerpt ? a.excerpt.slice(0, 250) + "…" : "",
    }));

    const shamelaSources = shamelaResults.map((s) => ({
      type:    "shamela",
      book:    s.book + (s.author ? ` (${s.author})` : ""),
      page:    s.page || null,
      url:     s.url,
      source:  "المكتبة الشاملة",
      excerpt: s.snippet ? s.snippet.slice(0, 250) + "…" : "",
    }));

    const localSources = finalLocalChunks.slice(0, 6).map((chunk) => ({
      type:    "library",
      book:    chunk.book || "Unknown",
      page:    chunk.page ?? "Unknown",
      chunk:   chunk.chunk ?? null,
      excerpt: chunk.text.length > 250 ? chunk.text.slice(0, 250) + "…" : chunk.text,
    }));

    const liveSources = liveFatawa.map((f) => ({
      type:    "live",
      book:    f.title,
      page:    null,
      url:     f.url,
      source:  f.source,
      excerpt: f.excerpt ? f.excerpt.slice(0, 250) + "…" : "",
    }));

    const sources = [...atharSources, ...shamelaSources, ...localSources, ...liveSources];

    return res.status(200).json({
      answer:         cleanedAnswer,
      sources,
      foundInSources: !isFallback(cleanedAnswer) && sources.length > 0,
      retrieval: {
        concepts:  queryAnalysis.concepts,
        arabicTerm: dynamicArabicTerm || null,
        athar:     atharResults.length,
        shamela:   shamelaResults.length,
        local:     finalLocalChunks.length,
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
}
