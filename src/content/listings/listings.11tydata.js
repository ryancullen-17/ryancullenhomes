export default {
  layout: "listing.njk",
  eleventyComputed: {
    // Listings switched off in the editor ("Show on site" unticked) get no page.
    permalink: (data) => (data.published === false ? false : `/listings/${data.page.fileSlug}/`),
    seoTitle: (data) => {
      const where = data.city && data.neighborhood && data.city.startsWith(data.neighborhood) ? data.city : [data.neighborhood, data.city].filter(Boolean).join(", ");
      return `${data.title}${where ? ", " + where : ""} | ${data.status || "Listing"} | Ryan Cullen Homes`;
    },
    description: (data) =>
      data.description ||
      [
        data.status,
        data.price,
        data.beds === 0 ? "studio" : data.beds ? `${data.beds} bed` : "",
        data.baths ? `${data.baths} bath` : "",
        data.property_type,
        `at ${data.title}`,
        [data.neighborhood, data.city].filter(Boolean).join(", "),
        "Listed by Ryan Cullen, East Coast Realty.",
      ].filter(Boolean).join(" · "),
    // Listing structured data.
    pageSchema: (data) => {
      if (data.published === false) return null;
      const url = `${data.site.url}/listings/${data.page.fileSlug}/`;
      const numericPrice = String(data.price || "").replace(/[^0-9.]/g, "");
      const isRental = /rent/i.test(data.status || "");
      return {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "RealEstateListing",
            name: data.title,
            url,
            description: data.description,
            datePosted: data.listed_date ? new Date(data.listed_date).toISOString().slice(0, 10) : undefined,
            image: [data.cover, ...(data.gallery || [])].filter(Boolean).map((p) => (/^https?:/.test(p) ? p : `${data.site.url}${p}`)),
            offers: numericPrice
              ? {
                  "@type": "Offer",
                  price: numericPrice,
                  priceCurrency: "USD",
                  businessFunction: isRental ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell",
                  availability: /sold|rented|under agreement/i.test(data.status || "") ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
                }
              : undefined,
            about: {
              "@type": "Accommodation",
              name: data.title,
              numberOfBedrooms: data.beds,
              numberOfBathroomsTotal: data.baths,
              floorSize: data.sqft ? { "@type": "QuantitativeValue", value: data.sqft, unitCode: "FTK" } : undefined,
              address: {
                "@type": "PostalAddress",
                streetAddress: data.address || data.title,
                addressLocality: data.locality || data.neighborhood || "Boston",
                addressRegion: "MA",
                addressCountry: "US",
              },
            },
            provider: { "@id": `${data.site.url}/#agent` },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${data.site.url}/` },
              { "@type": "ListItem", position: 2, name: "Listings", item: `${data.site.url}/listings/` },
              { "@type": "ListItem", position: 3, name: data.title, item: url },
            ],
          },
        ],
      };
    },
  },
};
