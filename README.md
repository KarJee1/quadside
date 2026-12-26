# Quadmere

Student apartment search, starting with the University of Illinois Urbana-Champaign.

- **Apartments**: every listed property within 5 miles of the Main Quad, with prices by floor plan (Studio from, 1BR from, 2BR from …), a radius map, and fast filters: floor plan, max rent per person, distance and walk time, neighborhood, by-the-bed vs whole-unit leasing, Fall 2027 leasing, furnished, pets, in-unit laundry, utilities included, parking, gym, pool, private bath, deals, and saved listings.
- **Monthly cost**: tick a car, a pet or required utility fees and every price adds the published fees, naming any the listing leaves out.
- **Compare**: two to four saved places side by side. Every listing also has its own link (`#apartments/<id>`).
- **Bus to campus**: direct weekday buses from nearby stops, from the MTD schedule in `data/uiuc/transit.json`.
- **Report wrong info**: saved to the `listing_reports` table, readable only in the Supabase dashboard.
- **Deals**: current specials grouped by management company.
- **Roommates**: a board only verified students can read or post to. Sign-in is a one-time email link, and only `@illinois.edu` addresses are accepted (enforced in the database, not just the page).
- **Honest data**: every price and deal shows its source and the date it was seen; prices older than 45 days are flagged on the card, and a weekly GitHub Action lists them.

It is a static site (HTML, CSS, plain JavaScript, no build step) plus Supabase for accounts and roommate posts.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Listings work without any setup. The roommate board needs Supabase (below).

## Go live

1. **Supabase**: the project and `supabase/schema.sql` are already set up, and `config.js` has the public URL and key. (For a new project, run the schema in the SQL editor and replace those two values.) Still to do in the dashboard:
   - Authentication > URL Configuration: set Site URL to your live address and add `https://quadmere.com/**` to Redirect URLs. Sign-in links return to `/?signin=1`.
   - Authentication > Emails > SMTP: add a real email sender. The built-in one only reaches members of your Supabase team, two messages an hour.
   - Authentication > Email templates: paste `supabase/templates/sign-in-code.html` into both *Confirm sign up* (first sign-in) and *Magic link or OTP* (later ones). It sends a code and no link on purpose: university mail filters open links, and that uses up the link and its code.
   - Authentication > Hooks: add a *Before User Created* hook pointing at `public.hook_require_student_email` (blocks non-student sign-ups; the database rules already keep non-students out of the board).
2. **Hosting**: GitHub Pages serves `main` from the repo root at https://quadmere.com/. Each push to `main` redeploys. Any static host works too (no build command).

## Update the data

All listings live in `data/<campus>/`:

| File | What it holds |
|---|---|
| `listings.json` | One object per property: address, neighborhood, coordinates (US Census geocoder), manager, `priceBasis` (`perPerson` for by-the-bed leasing, `perUnit` for whole units), `prices` by plan (`studio`, `br1`, `br2`, `br3`, `br4plus`, or `anyPlan` when the source gives one starting price), `amenities` (confirmed yes), `amenitiesNo` (confirmed no), `amenityInfo` (fees and limits), `listingUrl` (page the amenities came from), `aerial` or `photo` picture, `source` and `seen` date |
| `deals.json` | Specials: listing id, text, kind (`price`, `free`, `fee`, `flag`), source, seen date |
| `sources.json` | Where data came from, with the date it was checked |

When you change a price, update its `seen` date too. Run `node scripts/validate-data.mjs` before pushing; CI runs it on every push.

Amenities a source does not mention are left out and treated as unknown, not as "no". `utilitiesIncluded` means water, heat or electricity is covered, not just trash and internet. Coordinates come from the [US Census geocoder](https://geocoding.geo.census.gov/) and can be off by a building or two; `coordsApprox` marks the two it could not match.

`places.json` lists campus buildings people can measure distances from (locations © OpenStreetMap contributors, ODbL). Address lookup on the live site calls OpenStreetMap's public Nominatim service, only when someone submits a search; if traffic grows, switch to a paid geocoder, since that service is for light use.

`streets.json` holds street lines from Census TIGERweb. `assets/sat/` and `assets/aerial/` hold USDA/USGS imagery. All are public domain.

## Building pictures

Each listing shows the first of these that loads: `photo` (`{"url", "credit"}`, only for pictures you have permission to use), Google Street View if `googleMapsKey` is set in `config.js`, the aerial crop, then a drawn icon. Landlords' website photos are copyrighted, so get permission before adding them. A Street View key is visible to visitors: restrict it to your domain and the Street View Static API, and set a daily quota, because Google bills above its free allowance.

## Add a campus

1. Add an entry to `data/campuses.json` (center point, radius, neighborhoods, student email domains, place labels, satellite images).
2. Create `data/<id>/listings.json`, `deals.json`, `sources.json` and optionally `streets.json` and `places.json`.
3. Extend `public.is_student()` and the sign-up hook in `supabase/schema.sql` with the new email domain.

## Known gaps

- Coverage is what landlords' own listing pages and public listing sites showed in December 2026: 272 properties. Houses, sublets and many small private landlords are not included.
- Bathroom counts, lease lengths and many amenities are often missing from sources.
- "Rent special advertised" deals come from a listing site's specials filter without details.

## Security notes

- `index.html` sets a content security policy. A new outside host (images, APIs, a different Supabase project) must be added there or the browser blocks it.
- `assets/vendor/` holds the Supabase client, copied from the npm package `@supabase/supabase-js` (`dist/umd/supabase.js`). To update, replace the file and its name in `index.html`.
- Bot check: `turnstileKey` in `config.js` is the Cloudflare Turnstile site key (public). Its secret key goes only in Supabase, Authentication > Bot and Abuse Protection. Put the site key live first, then turn CAPTCHA on in Supabase, or sign-in stops working.
- The Supabase key in `config.js` is the publishable one and is meant to be public. Never commit a `sb_secret_` or `service_role` key.
- Escape anything from data or users with `esc()` before it goes into HTML.
