// Test-only: replaces fetch. Google News searches return the headlines in MOCK_HEADS; RBI returns an empty feed.
import fs from "node:fs";
const heads = JSON.parse(fs.readFileSync(process.env.MOCK_HEADS, "utf8"));
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
let served = false;
globalThis.fetch = async (url) => {
  let xml = "<rss><channel></channel></rss>";
  if (String(url).includes("news.google.com") && !served) {
    served = true; // first query only, so each headline counts once
    xml = "<rss><channel>" + heads.map((t, i) => `<item><title>${esc(t)}</title><link>https://example.org/${i}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`).join("") + "</channel></rss>";
  }
  return { ok: true, status: 200, text: async () => xml };
};
