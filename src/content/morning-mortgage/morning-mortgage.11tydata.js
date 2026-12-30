// The Morning Mortgage: weekly issues.
// Drafts (published: false, "Show on site" off in the editor) get no page until Ryan approves them.
const iso = (d) => new Date(d).toISOString().slice(0, 10);

export default {
  layout: "issue.njk",
  bodyClass: "tmm",
  cover: "/images/brand/tmm-social.png",
  eleventyComputed: {
    permalink: (data) => (data.published === false ? false : `/the-morning-mortgage/${iso(data.page.date)}-${data.page.fileSlug}/`),
    seoTitle: (data) => `${data.shortTitle || data.title} | The Morning Mortgage, ${new Date(data.page.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`,
    description: (data) => data.summary,
    pageSchema: (data) => {
      if (data.published === false) return null;
      const url = `${data.site.url}/the-morning-mortgage/${iso(data.page.date)}-${data.page.fileSlug}/`;
      return {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "NewsArticle",
            headline: data.title,
            description: data.summary,
            url,
            mainEntityOfPage: url,
            datePublished: new Date(data.page.date).toISOString(),
            dateModified: new Date(data.updated || data.page.date).toISOString(),
            articleSection: "The Morning Mortgage",
            image: `${data.site.url}/images/brand/tmm-social.png`,
            author: { "@id": `${data.site.url}/#ryan` },
            publisher: { "@id": `${data.site.url}/#agent` },
            isPartOf: { "@type": "Periodical", name: "The Morning Mortgage", url: `${data.site.url}/the-morning-mortgage/` },
            inLanguage: "en-US",
            about: [{ "@type": "Place", name: "Massachusetts" }, { "@type": "Place", name: "Boston, Massachusetts" }],
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${data.site.url}/` },
              { "@type": "ListItem", position: 2, name: "The Morning Mortgage", item: `${data.site.url}/the-morning-mortgage/` },
              { "@type": "ListItem", position: 3, name: data.title, item: url },
            ],
          },
        ],
      };
    },
  },
};
