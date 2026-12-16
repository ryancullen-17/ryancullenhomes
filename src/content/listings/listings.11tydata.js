export default {
  layout: "listing.njk",
  eleventyComputed: {
    // Listings switched off in the editor ("Show on site" unticked) get no page.
    permalink: (data) => (data.published === false ? false : `/listings/${data.page.fileSlug}/`),
    description: (data) =>
      data.description ||
      [data.price, data.title, data.neighborhood, data.city].filter(Boolean).join(" · "),
  },
};
