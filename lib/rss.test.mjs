import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText, parseRss, safeLink } from "./rss.ts";

const feed = `<?xml version="1.0"?><rss><channel><title>Feed</title>
<item>
  <title><![CDATA[Bitcoin &amp; Ether rally]]></title>
  <link><![CDATA[https://example.com/a?utm_source=rss&id=7]]></link>
  <pubDate>Thu, 26 Nov 2026 11:37:06 +0000</pubDate>
  <description><![CDATA[<p style="x"><img src="i.jpg"/></p><p>ETF inflows hit &#8220;record&#8221; levels.</p>]]></description>
</item>
<item>
  <title>Plain title</title>
  <link>https://example.com/b</link>
  <pubDate>Wed, 25 Nov 2026 23:30:12 +0000</pubDate>
</item>
<item><title>Bad link</title><link>javascript:alert(1)</link><pubDate>Wed, 25 Nov 2026 23:30:12 +0000</pubDate></item>
<item><title>No date</title><link>https://example.com/c</link></item>
</channel></rss>`;

test("parseRss handles CDATA, HTML descriptions, entities, and skips invalid items", () => {
  const items = parseRss(feed, "Test");
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    title: "Bitcoin & Ether rally",
    link: "https://example.com/a?id=7",
    published: Date.UTC(2026, 10, 26, 11, 37, 6),
    source: "Test",
    summary: "ETF inflows hit “record” levels.",
  });
  assert.equal(items[1].summary, "");
});

test("safeLink rejects non-http schemes and garbage", () => {
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("not a url"), null);
  assert.equal(safeLink(" https://x.io/p?utm_medium=rss "), "https://x.io/p");
});

test("cleanText decodes hex entities and collapses whitespace", () => {
  assert.equal(cleanText("a&#x2019;b \n\n c &unknown;"), "a’b c &unknown;");
});
