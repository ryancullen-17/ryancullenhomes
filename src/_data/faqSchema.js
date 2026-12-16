// FAQPage structured data built from faq.json (links stripped to plain text).
import fs from "node:fs";

const faq = JSON.parse(fs.readFileSync(new URL("./faq.json", import.meta.url), "utf8"));
const plain = (s) => String(s || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

export default {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: (faq.items || []).map((i) => ({
    "@type": "Question",
    name: i.q,
    acceptedAnswer: { "@type": "Answer", text: plain(i.a) },
  })),
};
