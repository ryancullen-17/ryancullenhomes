export default {
  layout: "post.njk",
  eleventyComputed: {
    // Posts switched off in the editor ("Show on site" unticked) get no page.
    permalink: (data) => (data.published === false ? false : `/blog/${data.page.fileSlug}/`),
  },
};
