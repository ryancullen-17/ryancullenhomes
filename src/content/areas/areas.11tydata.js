export default {
  layout: "area.njk",
  eleventyComputed: {
    permalink: (data) => (data.published === false ? false : `/areas/${data.page.fileSlug}/`),
    seoTitle: (data) => `${data.title} Real Estate Agent | Homes for Sale & Rent in ${data.title}, MA | Ryan Cullen Homes`,
    description: (data) =>
      data.summary || `Buying, selling, or renting in ${data.title}, MA? Ryan Cullen, Boston real estate agent with East Coast Realty, can help.`,
    pageSchema: (data) =>
      data.published === false
        ? null
        : {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: `${data.title} real estate`,
            url: `${data.site.url}/areas/${data.page.fileSlug}/`,
            about: { "@type": "Place", name: `${data.title}, Massachusetts` },
            provider: { "@id": `${data.site.url}/#agent` },
            breadcrumb: {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${data.site.url}/` },
                { "@type": "ListItem", position: 2, name: "Boston real estate", item: `${data.site.url}/boston-real-estate/` },
                { "@type": "ListItem", position: 3, name: data.title, item: `${data.site.url}/areas/${data.page.fileSlug}/` },
              ],
            },
          },
  },
};
