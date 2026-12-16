# Ryan Cullen Homes website

This is the website for ryancullenhomes.com. It runs on Netlify, and you edit it in a site editor at ryancullenhomes.com/admin.

## What's included

- **Pages:** Home, Listings, Buy, Sell, Blog, Newsletter, About, Contact, a thank-you page, and a 404 page.
- **Lead forms**, all emailed to you through Netlify Forms:
  - **contact:** general questions
  - **home-search:** buyers and renters
  - **home-valuation:** sellers
  - **listing-inquiry:** showing requests on each listing
- **Editor** (Decap CMS) at `/admin`. Use it to add listings and photos, write blog posts, and change your bio, homepage text, stats, testimonials, newsletter link, and IDX code.
- **Behind the scenes:** photos are resized automatically, and the site has a sitemap and search-engine tags.

---

## One-time setup (about 30–45 minutes)

Netlify's screens change from time to time. If a button name doesn't match exactly, look for the closest option.

### 1. Put the code on GitHub
1. Unzip `ryancullenhomes-site.zip`.
2. Open `src/admin/config.yml` in Notepad. On line 5, replace `GITHUB-USERNAME` with your GitHub username, then save.
3. On github.com, click **New repository** and name it `ryancullenhomes`. Private is fine. Click **Create repository**.
4. Click **uploading an existing file**. Drag in everything *inside* the unzipped folder, including `src`, `package.json`, `package-lock.json`, `netlify.toml`, `eleventy.config.js`, `.gitignore`, and `README.md`. Click **Commit changes**.
   - If `.gitignore` doesn't show up because Windows hides dot-files, the site still works.

### 2. Connect it to Netlify
1. Sign up at **netlify.com** with your GitHub account. The Free plan is fine.
2. Click **Add new project**, then **Import an existing project**, then **GitHub**, and pick `ryancullenhomes`.
3. Netlify reads the build settings from `netlify.toml`, so leave them as they are. Click **Deploy**.
4. When it finishes, open the `….netlify.app` link and check the site.

### 3. Turn on lead emails
1. In your Netlify project, go to **Forms** and click **Enable form detection**.
2. Redeploy: go to **Deploys**, then **Trigger deploy**, then **Deploy project**. This lets Netlify find the four forms.
3. Go to **Project configuration**, then **Notifications**, then **Form submission notifications**. Click **Add notification**, choose **Email notification**, and enter `ryan@ryancullenhomes.com`.
   - Netlify may email you a link to confirm the address. Click it.
4. Test it: submit the contact form on your site. You should get the email within a minute or two.

### 4. Turn on the editor (log in with GitHub)
1. On GitHub, go to **Settings**, then **Developer settings**, then **OAuth Apps**, then **New OAuth App**.
   - Application name: `Ryan Cullen Homes editor`
   - Homepage URL: `https://ryancullenhomes.com`
   - Authorization callback URL: `https://api.netlify.com/auth/done`
2. Click **Register application**. Copy the **Client ID**, then click **Generate a new client secret** and copy that too.
3. In Netlify, go to **Project configuration**, then **Access & security**, then **OAuth**. Click **Install provider**, choose **GitHub**, and paste both values.
4. Go to `yoursite.netlify.app/admin` and click **Login with GitHub**.

### 5. Point ryancullenhomes.com at Netlify
1. In Netlify, go to **Domain management**, click **Add a domain**, and enter `ryancullenhomes.com`. Add `www` too if it asks.
2. Netlify shows the DNS records it needs, usually an `A` record for `@` and a `CNAME` for `www`. Add them **exactly as shown** wherever your domain's DNS is managed (Namecheap's Advanced DNS, unless you moved it).
3. **Delete** the old Namecheap parking records: the `@` A record pointing to `162.255.119.197` and the `www` CNAME pointing to `parkingpage.namecheap.com`.
4. **Don't touch your email records:** MX `smtp.google.com`, the SPF, DKIM (`google._domainkey`), DMARC (`_dmarc`), and the `google-site-verification` TXT record.
5. Netlify turns on HTTPS automatically once DNS updates, which can take up to a day. Then send yourself a test email to make sure email still works.

---

## Everyday use

Go to **ryancullenhomes.com/admin** and log in with GitHub.

- **Add a listing:** click Listings, then **New Listing**, fill it in, add photos, and click **Publish**. The site updates in about 1–2 minutes.
  - **Feature on home page:** shows the listing in the homepage's top 3.
  - **Show on site:** off hides the listing without deleting it.
  - When a home sells, change **Status** to Sold. It stays on the site as a past sale.
  - The listing called "EXAMPLE" is hidden and only there as a template. Delete it whenever you like.
- **Write a blog post:** click Blog posts, then **New Blog post**. The two starter posts are yours to edit or delete.
- **Change your info:** go to Site settings. This covers your bio, phone, homepage headline, stats, neighborhoods, testimonials, newsletter, and IDX code.
  - **Testimonials:** only add real quotes from clients who've given permission.
- **MLS search (IDX):** once MLS PIN approves your IDX vendor, paste their embed code into Site settings under "IDX / MLS search embed code". It appears on the Listings page.
- **Newsletter sign-up box:** to show a sign-up box instead of the button, create a subscribe form in beehiiv and paste its embed code into "beehiiv embed code".

**Photos:** phone photos are fine. The site makes smaller copies automatically. Put the best photo in "Main photo".

**Netlify Free plan limits:** each publish uses about 15 of your 300 monthly credits, plus a little for traffic. That works out to roughly 15–20 publishes a month. To stay under the limit, batch your edits: make several changes, then publish. Check the current limits on netlify.com/pricing.

**Compliance:** have your broker review the site before you share it. The footer already names East Coast Realty and includes Equal Housing Opportunity.

## For developers
- Built with Eleventy 3 and Decap CMS, hosted on Netlify with Netlify Forms.
- Run locally with `npm install` and then `npm start`.
- Content lives in `src/content/`, and site settings in `src/_data/site.json`.
