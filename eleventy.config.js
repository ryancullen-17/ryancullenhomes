import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import markdownIt from "markdown-it";

const md = markdownIt({ html: false, linkify: true, breaks: false });

const CLOSED = ["Sold", "Rented"];
const byListingOrder = (a, b) => {
  const ca = CLOSED.includes(a.data.status) ? 1 : 0;
  const cb = CLOSED.includes(b.data.status) ? 1 : 0;
  if (ca !== cb) return ca - cb; // active listings before sold/rented
  const fa = a.data.featured ? 1 : 0;
  const fb = b.data.featured ? 1 : 0;
  if (fa !== fb) return fb - fa;
  return new Date(b.data.listed_date || 0) - new Date(a.data.listed_date || 0);
};

export default function (eleventyConfig) {
  // Files copied as-is
  eleventyConfig.addPassthroughCopy({ "src/images": "images" });
  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  eleventyConfig.addPassthroughCopy({ "src/js": "js" });
  eleventyConfig.addPassthroughCopy({ "src/fonts": "fonts" });
  eleventyConfig.addPassthroughCopy({ "src/downloads": "downloads" });
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
  eleventyConfig.addPassthroughCopy({ "src/static": "/" });
  eleventyConfig.addPassthroughCopy({ "src/_data/marketMA.json": "data/market-ma.json" });
  eleventyConfig.addPassthroughCopy({ "src/data": "data" });

  // Resizes photos (including big phone photos uploaded in the editor) into fast, web-sized versions.
  // Logos opt out with the eleventy:ignore attribute.
  eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    formats: ["webp", "auto"],
    widths: [480, 960, 1600],
    failOnError: false,
    // Wikimedia asks downloaders to identify themselves
    cacheOptions: { fetchOptions: { headers: { "user-agent": "RyanCullenHomesSiteBuild/1.0 (https://ryancullenhomes.com; ryan@ryancullenhomes.com)" } } },
    htmlOptions: {
      imgAttributes: { loading: "lazy", decoding: "async", sizes: "(max-width: 960px) 100vw, 960px" },
    },
  });

  // Collections
  eleventyConfig.addCollection("listings", (api) =>
    api.getFilteredByGlob("src/content/listings/*.md")
      .filter((p) => p.data.published !== false)
      .sort(byListingOrder)
  );
  eleventyConfig.addCollection("areas", (api) =>
    api.getFilteredByGlob("src/content/areas/*.md")
      .filter((p) => p.data.published !== false)
      .sort((a, b) => String(a.data.title).localeCompare(String(b.data.title)))
  );
  eleventyConfig.addCollection("issues", (api) =>
    api.getFilteredByGlob("src/content/morning-mortgage/*.md")
      .filter((p) => p.data.published !== false)
      .sort((a, b) => b.date - a.date)
  );
  eleventyConfig.addCollection("feedItems", (api) =>
    api.getFilteredByGlob(["src/content/blog/*.md", "src/content/morning-mortgage/*.md"])
      .filter((p) => p.data.published !== false)
      .sort((a, b) => b.date - a.date)
  );
  // Search-friendly lengths: drop trailing " | ..." parts of long titles, and trim descriptions on a word boundary.
  eleventyConfig.addFilter("seoTitle", (t, max = 62) => {
    let parts = String(t || "").split(" | ");
    while (parts.join(" | ").length > max && parts.length > 1) parts.pop();
    return parts.join(" | ");
  });
  eleventyConfig.addFilter("seoDesc", (d, max = 158) => {
    d = String(d || "").replace(/\s+/g, " ").trim();
    if (d.length <= max) return d;
    const cut = d.slice(0, max - 1);
    return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s-]+$/, "") + "…";
  });
  // Coffee Hour sessions that haven't happened yet (checked at build time; the site rebuilds several times a week).
  eleventyConfig.addFilter("upcoming", (sessions) => {
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
    today.setHours(0, 0, 0, 0);
    return (sessions || []).filter((s) => new Date(s.date + "T12:00:00") >= today);
  });
  eleventyConfig.addFilter("monthYear", (d) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : "");
  eleventyConfig.addFilter("usd", (n) => (n === null || n === undefined) ? "\u2013" : "$" + Math.round(n).toLocaleString("en-US"));
  eleventyConfig.addFilter("pct1", (n) => (n === null || n === undefined) ? "\u2013" : (n * 100).toFixed(1) + "%");
  eleventyConfig.addFilter("numOrDash", (n, d = 0) => (n === null || n === undefined) ? "\u2013" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }));
  eleventyConfig.addFilter("longDate", (d) =>
    new Date(d).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  );
  eleventyConfig.addCollection("posts", (api) =>
    api.getFilteredByGlob("src/content/blog/*.md")
      .filter((p) => p.data.published !== false)
      .sort((a, b) => b.date - a.date)
  );

  // Filters
  eleventyConfig.addFilter("readableDate", (d) =>
    new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  );
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("tel", (s) => "+1" + String(s || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""));
  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));
  eleventyConfig.addFilter("number", (n) => (n || n === 0 ? Number(n).toLocaleString("en-US") : ""));
  eleventyConfig.addFilter("byCategory", (posts, cats) => (posts || []).filter((p) => cats.includes(p.data.category)));
  eleventyConfig.addFilter("byNeighborhood", (items, name) =>
    (items || []).filter((p) => String(p.data.neighborhood || "").toLowerCase() === String(name || "").toLowerCase()));
  eleventyConfig.addFilter("rfc822", (d) => new Date(d).toUTCString());
  eleventyConfig.addFilter("xmlEscape", (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
  eleventyConfig.addFilter("unique", (arr) => [...new Set(arr)]);
  eleventyConfig.addFilter("pluck", (arr, key) => (arr || []).map((x) => x.data[key]).filter(Boolean));
  eleventyConfig.addFilter("markdown", (s) => md.render(s || ""));
  eleventyConfig.addShortcode("year", () => String(new Date().getFullYear()));

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "md"],
  };
}
