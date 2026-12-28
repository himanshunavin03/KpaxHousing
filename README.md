# Kpax – real estate marketplace template (Angular)

A Zillow-style property site: map and list search with full filters, a home details page,
3D tour, street view, 360° photos, Matterport tours, a mortgage calculator and tour requests.

## Run it

```bash
npm install
npm start            # http://localhost:4200
npm run build        # production build in dist/kpax/browser
```

Node 20+ is needed. Upload `dist/kpax/browser` to any static host (Netlify, Vercel, Firebase
Hosting, S3/CloudFront, your own server).

## Where things live

| What | File |
| --- | --- |
| Listings (sample data) | `src/app/data/listings.ts` |
| Real MLS/IDX listings | `src/app/core/listing-source.ts` (set `SOURCE = 'simplyrets'`, add your feed key) |
| Search and filter logic | `src/app/core/listing.service.ts` |
| Filter bar (status, price, beds/baths, home type, more) | `src/app/components/filter-bar.ts` |
| Map (Leaflet + CARTO / Esri tiles) | `src/app/components/map-view.ts` |
| Home details page | `src/app/components/listing-detail.ts` |
| Photos / 3D tour / street view / 360° / Matterport viewer | `src/app/components/tour-viewer.ts` |
| Built-in 3D models | `src/app/core/scenes.ts` |
| AI search and voice | `src/app/core/ai.service.ts`, `src/app/components/ai-panel.ts`, `server/ai-search.mjs` |
| Price forecast | `src/app/core/forecast.ts`, `src/app/components/price-forecast.ts` |
| Colours and fonts | `src/styles.scss` |

## AI search and voice

The **AI search** button (and any 4+ word search) turns plain English into filters, for example
"3 bed house under 600k in Bridgwater with a garage". Tap the mic to speak instead of typing. Kpax
can read its answer back to you.

- **AI engine:** on your own site, run the small backend in `server/ai-search.mjs` with your
  Anthropic API key, then set `AI_ENDPOINT` in `src/app/core/ai.service.ts`. Without it, Kpax uses
  a built-in rule-based parser. That parser handles price, beds, baths, type, area and features,
  but it isn't real AI.
- **Voice:** uses the browser's speech recognition (Chrome, Edge and Safari) and speech synthesis.
  No setup needed.

## Find a lead

The **Find a lead** link in the header opens `#find-a-lead`. Type a postal or ZIP code to see up to 30
homes for sale and for rent near it. Each card shows the price, type, beds, baths, area, lot and year,
plus a plain-English description, and links to the site the listing is on (Zillow, Realtor.com, Realtor.ca and so on).

- **Live listings:** start the backend. The page calls `http://localhost:8787/api/find-leads`
  (`LEADS_ENDPOINT` in `src/app/core/lead.service.ts`).

  ```bash
  # With no API key, it uses Claude Code (`claude -p`) and your Claude Code sign-in:
  node server/ai-search.mjs
  # If `claude` isn't on PATH, point CLAUDE_BIN at a claude executable:
  CLAUDE_BIN="C:/path/to/claude.exe" node server/ai-search.mjs
  # With an API key, it uses the Claude API (claude-opus-5-5) instead:
  ANTHROPIC_API_KEY=sk-ant-... node server/ai-search.mjs
  ```

  Claude searches the web. With the API, the server keeps only listings whose link appeared in the
  search results. With Claude Code, it checks each link and drops any that are not found. A search
  takes one to a few minutes, and results for the same code are reused for 30 minutes. Claude Code
  mode is for trying it on your own machine. A public site needs the API key.
- **Without the backend:** the page shows saved searches from `public/leads/<CODE>.json` if there is
  one, otherwise the sample listings, with a note saying so.
- Listing details come from third-party sites and can be out of date. Showing other sites' listings on
  a public site can break their terms (Zillow's, for example). For a public launch, use a licensed IDX feed.

## Price forecast

Every listing has a 2/4/6/8/10-year forecast chart with low, expected and high scenarios. The growth
rates are sample assumptions in `src/app/core/forecast.ts` (`BASE_GROWTH` per neighbourhood).
Replace them with real data, such as your board's HPI or CREA statistics, before showing them to
the public. The chart says it is a projection and not an appraisal.

## Adding real media to a listing

```ts
photos: ['https://…/front.jpg', 'https://…/kitchen.jpg'],          // replaces the rendered photos
panoramas: [{ room: 'Living room', url: 'https://…/living-360.jpg' }], // 2:1 equirectangular JPGs
matterportId: 'YOUR_MODEL_ID',                                        // the ?m= value of a Matterport link
```

If a listing has no real media, Kpax renders photos and a 3D walkthrough from a built-in model.

## Notes

- All listings, agents, schools and scores in `listings.ts` are sample data.
- Showing MLS listings requires an IDX agreement through a licensed brokerage (in Canada, CREA DDF
  or your board's feed).
- Map tiles: CARTO and Esri have usage terms. Read them before launch, or switch to a paid plan,
  Mapbox or Google Maps.
- Sign-in, saved searches, and the tour and contact forms are front-end only. Connect them to your
  backend or CRM.
