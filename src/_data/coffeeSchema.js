// Event structured data for each Coffee Hour session.
import site from "./site.json" with { type: "json" };
import coffee from "./coffee.json" with { type: "json" };

export default function () {
  const place = {
    "@type": "Place",
    name: coffee.location_name || "Café in Boston",
    address: coffee.location_address
      ? { "@type": "PostalAddress", streetAddress: coffee.location_address, addressLocality: "Boston", addressRegion: "MA", postalCode: "02127", addressCountry: "US" }
      : { "@type": "PostalAddress", addressLocality: "Boston", addressRegion: "MA", addressCountry: "US" },
  };
  return {
    "@context": "https://schema.org",
    "@graph": coffee.sessions.map((s) => ({
      "@type": "Event",
      name: `${coffee.name}: ${s.topic}`,
      description: s.audience === "Open Coffee"
        ? "Open Coffee: a free drop-in morning coffee open to renters, buyers, sellers, and owners in Boston. Bring your questions."
        : "A free drop-in morning coffee for Boston real estate professionals: agents, lenders, attorneys, contractors, inspectors, and investors.",
      startDate: `${s.date}T07:30:00-05:00`,
      endDate: `${s.date}T09:00:00-05:00`,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      isAccessibleForFree: true,
      location: place,
      image: `${site.url}/images/brand/tmm-social.png`,
      url: `${site.url}/coffee/`,
      organizer: { "@id": `${site.url}/#ryan` },
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${site.url}/coffee/` },
    })),
  };
}
