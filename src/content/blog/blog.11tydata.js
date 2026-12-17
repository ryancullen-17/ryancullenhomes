export default {
  layout: "post.njk",
  category: "Buying",
  eleventyComputed: {
    // Posts switched off in the editor ("Show on site" unticked) get no page.
    permalink: (data) => (data.published === false ? false : `/blog/${data.page.fileSlug}/`),
    // Article + breadcrumb structured data for Google and AI assistants.
    pageSchema: (data) => {
      if (data.published === false) return null;
      const url = `${data.site.url}/blog/${data.page.fileSlug}/`;
      const isNews = data.category === "Mortgage news" || data.category === "Market update";
      return {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": isNews ? "NewsArticle" : "BlogPosting",
            headline: data.title,
            description: data.summary,
            url,
            mainEntityOfPage: url,
            datePublished: new Date(data.page.date).toISOString(),
            dateModified: new Date(data.updated || data.page.date).toISOString(),
            articleSection: data.category,
            image: data.cover ? (/^https?:/.test(data.cover) ? data.cover : `${data.site.url}${data.cover}`) : `${data.site.url}/images/brand/og-image.png`,
            author: { "@id": `${data.site.url}/#ryan` },
            publisher: { "@id": `${data.site.url}/#agent` },
            inLanguage: "en-US",
            about: { "@type": "Place", name: "Boston, Massachusetts" },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${data.site.url}/` },
              { "@type": "ListItem", position: 2, name: "Blog", item: `${data.site.url}/blog/` },
              { "@type": "ListItem", position: 3, name: data.title, item: url },
            ],
          },
        ],
      };
    },
  },
};
