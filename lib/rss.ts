// Minimal RSS 2.0 item parser. No imports so `npm test` can run it directly.
// shortcut: regex-based, handles the 5 feeds we use (plain text, CDATA, HTML in description); swap for a real XML parser if a feed breaks it.

export type Article = { title: string; link: string; published: number; source: string; summary: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function cleanText(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ") // strip HTML (descriptions often carry <p><img>)
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENTITIES[e.toLowerCase()] ?? m),
    )
    .replace(/\s+/g, " ")
    .trim();
}

const tag = (item: string, name: string) => item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";

/** Links come from third-party feeds: only http(s) is allowed, and tracking query params are dropped. */
export function safeLink(raw: string): string | null {
  try {
    const u = new URL(cleanText(raw));
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return null;
  }
}

export function parseRss(xml: string, source: string): Article[] {
  const out: Article[] = [];
  for (const [, item] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    // Aggregators (Google News) name the real publisher in <source> and repeat it as a " - Publisher" title suffix.
    const publisher = cleanText(tag(item, "source"));
    let title = cleanText(tag(item, "title"));
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3));
    const link = safeLink(tag(item, "link"));
    const published = Date.parse(cleanText(tag(item, "pubDate")));
    if (!title || !link || Number.isNaN(published)) continue;
    let summary = cleanText(tag(item, "description"));
    if (summary.includes(title)) summary = ""; // aggregator descriptions just repeat the headline
    out.push({ title, link, published, source: publisher || source, summary: summary.length > 300 ? summary.slice(0, 297) + "…" : summary });
  }
  return out;
}
