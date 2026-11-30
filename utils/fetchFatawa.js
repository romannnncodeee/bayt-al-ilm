/**
 * Bayt al-Ilm — Scholar Websites Search via Google Custom Search API
 *
 * Searches indexed fatwa sources:
 * - islamqa.info
 * - binbaz.org.sa
 * - ibnothaimeen.com
 * - islamweb.net
 *
 * Uses:
 * process.env.GOOGLE_SEARCH_API_KEY
 * process.env.GOOGLE_SEARCH_CX
 */

export async function fetchScholarWebsites(question, limit = 4) {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY;
  const cx = process.env.GOOGLE_SEARCH_CX;

  // If not configured, fail gracefully without breaking local book search
  if (!apiKey || !cx) {
    return [];
  }

  try {
    const url = new URL("https://www.googleapis.com/customsearch/v1");
    url.searchParams.set("key", apiKey);
    url.searchParams.set("cx", cx);
    url.searchParams.set("q", question);
    url.searchParams.set("num", String(limit));

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(5000)
    });

    if (!res.ok) {
      console.warn("Google Custom Search error status:", res.status);
      return [];
    }

    const data = await res.json();
    const items = data?.items || [];

    return items.map((item) => {
      let sourceName = "Scholar Fatwa";
      const link = item.link || "";

      if (link.includes("islamqa.info")) sourceName = "IslamQA";
      else if (link.includes("binbaz.org.sa")) sourceName = "Sheikh Ibn Baz (Official)";
      else if (link.includes("ibnothaimeen.com")) sourceName = "Sheikh Ibn Uthaymeen (Official)";
      else if (link.includes("islamweb.net")) sourceName = "IslamWeb Fatawa";

      return {
        title: item.title || "Scholarly Ruling",
        url: item.link,
        source: sourceName,
        excerpt: item.snippet ? item.snippet.replace(/\s+/g, " ").trim() : ""
      };
    });
  } catch (err) {
    console.error("Live scholar fetch error:", err?.message || err);
    return [];
  }
}

/**
 * Format search results into context passages for the LLM
 */
export function buildLiveContext(fatwaResults) {
  if (!fatwaResults || fatwaResults.length === 0) return "";

  return fatwaResults
    .map((f, i) => {
      const lines = [
        `[WEB SOURCE ${i + 1}]`,
        `SCHOLAR/WEBSITE: ${f.source}`,
        `TITLE: ${f.title}`,
        `URL: ${f.url}`
      ];

      if (f.excerpt) {
        lines.push("", f.excerpt);
      }

      return lines.join("\n");
    })
    .join("\n\n==============================\n\n");
}
