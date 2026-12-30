// Builds the site-wide structured data (schema.org JSON-LD) from site.json,
// so Google, Bing and AI assistants get one consistent description of Ryan.
import fs from "node:fs";

const site = JSON.parse(fs.readFileSync(new URL("./site.json", import.meta.url), "utf8"));

function postalAddress(str) {
  // "1020 Commonwealth Ave, Boston, MA 02215" -> parts
  const parts = String(str || "").split(",").map((s) => s.trim());
  const [street, city, stateZip = ""] = parts;
  const [region, zip] = stateZip.split(/\s+/);
  return {
    "@type": "PostalAddress",
    streetAddress: street,
    addressLocality: city,
    addressRegion: region,
    postalCode: zip,
    addressCountry: "US",
  };
}

const sameAs = [site.linkedin, site.instagram, site.facebook, site.google_reviews_url, ...(site.profiles || [])].filter(Boolean);
const areaServed = [
  { "@type": "City", name: "Boston", containedInPlace: { "@type": "State", name: "Massachusetts" } },
  { "@type": "AdministrativeArea", name: "Greater Boston" },
  { "@type": "State", name: "Massachusetts" },
  ...(site.areas || []).map((name) => ({ "@type": "Place", name: `${name}, MA` })),
];

const agentId = `${site.url}/#agent`;
const personId = `${site.url}/#ryan`;

export default {
  agentId,
  personId,
  graph: {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RealEstateAgent",
        "@id": agentId,
        name: site.brand,
        alternateName: `${site.name}, Boston Real Estate Agent`,
        description: site.description,
        url: site.url,
        image: `${site.url}/images/brand/headshot.jpg`,
        logo: `${site.url}/images/brand/og-image.png`,
        email: site.email,
        telephone: site.phone,
        address: postalAddress(site.brokerage_address),
        areaServed,
        knowsAbout: [
          "Boston real estate",
          "Greater Boston homes for sale",
          "Boston apartment rentals",
          "Massachusetts mortgages and rates",
          "First-time homebuyers in Massachusetts",
          "Renting vs. buying in Boston",
        ],
        employee: { "@id": personId },
        parentOrganization: {
          "@type": "RealEstateAgent",
          name: site.brokerage_name,
          telephone: site.brokerage_phone,
          address: postalAddress(site.brokerage_address),
        },
        sameAs,
      },
      {
        "@type": "Person",
        "@id": personId,
        name: site.name,
        jobTitle: "Real Estate Salesperson",
        description: site.about_short,
        image: `${site.url}/images/brand/headshot.jpg`,
        url: `${site.url}/about/`,
        email: site.email,
        telephone: site.phone,
        worksFor: [
          { "@id": agentId },
          {
            "@type": "Organization",
            name: "RentWise Boston",
            url: "https://rentwiseboston.com",
            description: "Boston apartment rental platform and a subsidiary of East Coast Realty.",
            parentOrganization: { "@type": "RealEstateAgent", name: site.brokerage_name },
          },
        ],
        hasOccupation: [
          { "@type": "Occupation", name: "Real Estate Salesperson", occupationLocation: { "@type": "City", name: "Boston" } },
          { "@type": "Occupation", name: "Director of Platform Sales, RentWise Boston" },
        ],
        alumniOf: { "@type": "CollegeOrUniversity", name: "University of Massachusetts Amherst" },
        hasCredential: {
          "@type": "EducationalOccupationalCredential",
          credentialCategory: "license",
          name: `Massachusetts Real Estate Salesperson License #${site.license}`,
          recognizedBy: { "@type": "GovernmentOrganization", name: "Massachusetts Board of Registration of Real Estate Brokers and Salespersons" },
        },
        knowsAbout: ["Boston real estate", "Massachusetts mortgages", "Business analytics"],
        sameAs,
      },
      {
        "@type": "WebSite",
        "@id": `${site.url}/#website`,
        url: site.url,
        name: site.brand,
        description: site.description,
        publisher: { "@id": agentId },
        inLanguage: "en-US",
      },
    ],
  },
};
