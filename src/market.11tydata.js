import fs from "node:fs";
// Keep the page out of search results until the first MLS PIN data is loaded
const data = JSON.parse(fs.readFileSync(new URL("./_data/marketMA.json", import.meta.url)));
export default { noindex: !(data.areas && data.areas.length) };
