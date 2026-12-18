# MyShelf Developer Manual

[Project overview](../README.md) · [Setup](#setup) · [API reference](#api-reference) · [Testing](#testing) · [Deployment](#deployment)

## Architecture

MyShelf is an unauthenticated classroom demo with one shared bookshelf. The browser sends application data only to Express. Cover images load from Open Library's image service.

```text
Home / My Shelf / About               Browser localStorage
  HTML, CSS and vanilla JS  --------> goal and completed daily time
             |
       native fetch()
             |
          index.js
       /          \
Open Library    Supabase Data API
Search API      public.bookshelf
```

| File | Responsibility |
| --- | --- |
| [index.js](../index.js) | Express routes, input checks, Open Library normalization, Supabase access and error handling |
| [vercel.json](../vercel.json) | Selects the Express framework preset for Vercel |
| [public/](../public/) | Three HTML pages, shared styles and original SVG artwork |
| [common.js](../public/js/common.js) | Search, book cards, SweetAlert2 dialogs and shelf requests on both interactive pages |
| [home.js](../public/js/home.js) | Fiction discovery, daily goal, timer and Chart.js doughnut chart |
| [shelf.js](../public/js/shelf.js) | Status filtering of the last shelf response |
| [database/schema.sql](../database/schema.sql) | Table, constraints, privileges and row-level security |
| [tests/api.test.js](../tests/api.test.js) | HTTP tests with controlled service responses |

Express exports the application for Vercel and for tests. Only direct execution starts a listener. The local server serves `public/` and Vercel serves that directory from its CDN. The exact versions of Express, the Supabase client, Chart.js and SweetAlert2 are pinned in [package.json](../package.json). [copy-libraries.js](../copy-libraries.js) copies the two browser bundles into ignored `public/vendor/` during npm installation. No frontend compiler or additional build command is needed.

### Week 13 adaptation

The existing MyShelf repository incorporates Anmol Dash's [Week 13 sample at revision `0664cf2`](https://github.com/anmoldash98/inst377-week13-sampleapp-fa26/tree/0664cf2747bb722648109509bff168d6ef70b8cf). The [sample server](https://github.com/anmoldash98/inst377-week13-sampleapp-fa26/blob/0664cf2747bb722648109509bff168d6ef70b8cf/index.js) provided the Express setup, home route and Supabase read/write pattern.

| Week 13 sample | MyShelf |
| --- | --- |
| CommonJS entry point and `GET /` | `index.js` serves `public/index.html`. It also exports the app for Vercel and tests. |
| `GET /customers` | `GET /api/shelf` selects the book columns and orders rows by newest first. |
| `POST /customer` | `POST /api/shelf` validates book fields and reading status, inserts the selected fields and returns the saved row. Duplicate work IDs produce HTTP 409. |
| Customer form and list refresh | MyShelf's existing search cards and SweetAlert2 picker submit a book, then refresh the shelf and chart through the same API. |
| Deployment configuration | The Express preset lets the local emulator identify the framework without linking a project. Vercel serves `public/` directly and sends API requests to Express. |

Express handles JSON parsing and Node loads the local environment file. The app keeps its existing `SUPABASE_SECRET_KEY`, `bookshelf` table, and Open Library search endpoint. An existing configured MyShelf installation needs only a server restart. No SQL migration or additional dependencies are required.

## Setup

### Install locally

Use Node.js 22.x with npm. The project was tested with Node 22.14.0 and npm 10.9.2. Open the repository folder containing `package.json`. For a new checkout in PowerShell, run these commands.

```powershell
git clone https://github.com/JaphGuerrero/My-Shelf.git
Set-Location My-Shelf
npm ci
```

If you already have the repository, run just `npm ci` in that folder. Keep npm install scripts enabled. If browser library files are missing after an install with scripts disabled, run `npm run postinstall`.

### Configure Supabase

1. Create or open a dedicated demo project in the [Supabase dashboard](https://supabase.com/dashboard). Use a project with the Data API enabled and the `public` schema exposed to it.
2. In **SQL Editor → New query**, paste the entire [schema script](../database/schema.sql) and choose **Run** once. The script creates a new table inside a transaction. If `bookshelf` already exists, inspect its schema before proceeding. The script does not replace it.
3. In **Connect**, copy the project URL, typically `https://<project-ref>.supabase.co`. In **Settings → API Keys**, copy a secret key beginning with `sb_secret_`. Create a secret key there if needed. A legacy `service_role` key also works. Keep the privileged key on the server. See [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).
4. If you have no local `.env`, run `Copy-Item -LiteralPath .env.example -Destination .env` in PowerShell. Fill in the first two values in the file. The following values are placeholders.

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SECRET_KEY=YOUR_SERVER_SIDE_KEY
PORT=3000
```

5. Run `npm start` and open [Home](http://localhost:3000). After editing `.env`, stop the process with Ctrl+C and restart it. Node reads the file during startup. The optional `PORT` controls the local listener.
6. Open [GET /api/shelf](http://localhost:3000/api/shelf). An empty configured table returns `[]`. HTTP 503 indicates missing or invalid client configuration. For HTTP 500, check that the URL and key belong to the same project, the Data API is enabled, the SQL completed, and the table grants are intact.

The search and timer work without Supabase. Missing credentials cause an explicit shelf error. MyShelf has no fallback shelf or sample book data. No Open Library API key is needed.

### Database and access

The single table is `public.bookshelf`.

| Column | Type | Contract |
| --- | --- | --- |
| `id` | bigint | Generated identity primary key |
| `open_library_id` | text | Required unique work key, e.g. `/works/OL66554W` |
| `title` | text | Required, trimmed, up to 500 characters |
| `author` | text | Optional, first listed author, up to 300 characters |
| `cover_url` | text | Optional, restricted to the Open Library HTTPS cover pattern |
| `publication_year` | integer | Optional nonzero year from −9999 through 9999 |
| `status` | text | Required, one of `want_to_read`, `currently_reading`, `finished` |
| `created_at` | timestamptz | Defaults to the insertion time |

Row-level security is on. The script revokes public, anonymous and authenticated table privileges, then limits the server role's table privileges to select and insert. No permissive client policies are created. The server credential can bypass RLS and must stay out of source control, logs, screenshots and browser code. See [Supabase Data API access controls](https://supabase.com/docs/guides/api/securing-your-api).

Anyone can call the app's public POST route. Validation restricts record shape, size, status and cover host. It cannot establish that submitted metadata is truthful. The unique constraint handles concurrent inserts. The UI renders book text with DOM text properties and SweetAlert2 plain-text options.

## API reference

All routes return JSON. Errors use a single `error` property with a message safe to display.

### GET /api/books/search

Send one `q` query parameter containing 1–120 characters after trimming. For example, [search Jane Austen locally](http://localhost:3000/api/books/search?q=Jane%20Austen). Express requests only `key,title,author_name,cover_i,first_publish_year` from the [Open Library Search API](https://openlibrary.org/dev/docs/api/search). The request times out after 10 seconds. Successful results may be cached for 5 minutes in the browser and 10 minutes by a shared cache.

HTTP 200 returns up to 12 books. Each has the first five fields in the POST example below. Works with missing titles or invalid IDs are skipped. Unavailable optional values become `null`. An empty search result is `[]`. A missing or invalid query returns 400, a provider failure returns 502, and a timeout returns 504.

Home uses the preset query `subject:fiction language:eng` for discovery. The results come from the catalog and are independent of reading history. A missing or failed cover displays a book icon.

### GET /api/shelf

Returns HTTP 200 with an array sorted by descending `created_at`. Each row contains the POST fields plus `id` and `created_at`. The frontend refreshes the list after a successful insert or a duplicate response. Shelf responses use `Cache-Control: no-store`.

### POST /api/shelf

Send `Content-Type: application/json`. This example illustrates the payload from a search result after the user chooses a status.

```json
{
  "open_library_id": "/works/OL66554W",
  "title": "Pride and Prejudice",
  "author": "Jane Austen",
  "cover_url": "https://covers.openlibrary.org/b/id/14348537-M.jpg?default=false",
  "publication_year": 1813,
  "status": "want_to_read"
}
```

HTTP 201 returns the created record. The optional fields can be omitted or set to `null`. Cover URLs must match the form shown above with a positive numeric ID. The server rejects extra fields, including client-supplied IDs and timestamps.

| HTTP status | Meaning |
| --- | --- |
| 400 | Malformed JSON or invalid book fields |
| 409 | The same work key is already saved |
| 413 | JSON body exceeds 8 KiB |
| 500 | Shelf operation failed |
| 503 | Server lacks a usable Supabase client |

The last two errors also apply to shelf reads. There are no update or delete endpoints.

## Reading time and chart

The default goal is 20 minutes. The user can select 10, 20, 30 or 60 minutes. The timer measures active intervals with `performance.now()`, carries elapsed time across pauses, and resets after Finish. Only Finish adds time to the daily total. Sessions crossing midnight count on the local date when finished.

The browser stores the goal under `myshelf.goal` and completed milliseconds under `myshelf.time.YYYY-M-D`. The total resets for each new local date. A running or paused session is lost on reload. Browser storage does not sync across devices. A warning appears when storage is blocked.

The chart counts rows by status from the shared shelf response. The adjacent text provides the same counts. A neutral ring shows an empty shelf. A failed read displays a retry message so it cannot be mistaken for a count of zero.

## Testing

Run `npm test` from the project root. The tests start Express on a temporary loopback port and replace Open Library and Supabase HTTP requests. They do not write to any hosted service.

### Verification record

After adapting the template on December 17, 2026, a clean install passed all 11 tests, including a comparison of `/` and `/index.html`. A live search returned 12 results. The hosted Supabase read returned three rows before and after the change. Chrome 159.0.8154.59 passed the shelf, chart, filter and timer checks with isolated PostgreSQL. The local Vercel CLI 52.2.1 served the unchanged pages and browser assets and routed the API requests.

The original checks on December 16, 2026 used Windows, Node.js 22.14.0, Chrome 158.0.8127.109 and Edge 159.0.4402.55.

| Check | Observed result |
| --- | --- |
| Clean install and automated tests | `npm ci` succeeded in a temporary copy. All 10 HTTP tests passed, covering static file boundaries, search normalization, validation, service errors, sorting, inserts and duplicate handling. |
| Open Library | Live queries for fiction and Jane Austen returned books through Express. Live cover requests returned JPEG images. |
| Schema | An isolated PostgreSQL engine (PGlite) ran the SQL with temporary Supabase-style roles. Anonymous and authenticated reads and writes failed as expected. Server reads and inserts succeeded. Invalid covers, statuses, duplicate keys and server deletes were rejected. |
| Browser workflows | Headless Chrome exercised real search results, SweetAlert2 saves on both pages, refresh, filtering, chart counts, duplicate rejection, connection errors, retry, pause/resume, Finish, and local progress after reload. A temporary HTTP adapter sent the Supabase client's test requests to isolated PostgreSQL. |
| Chrome and Edge | Both passed checks for daily rollover with a controlled browser clock, paused time exclusion, blank queries, empty results, provider errors and retry, saving a book, empty filters and navigation. |
| Layout | Checked widths from 320 to 1440 CSS pixels. The chart stayed round after resizing and the pages fit without horizontal scrolling. |
| Vercel compatibility | The local CLI 52.2.1 emulator with the Express preset served all pages, library bundles and search. The unconfigured shelf returned 503 and an invalid POST returned 400. CLI 69.4.0 hit a Windows symlink permission error in its builder cache. |

Browser and SQL checks used temporary tools outside the repository. They are separate from `npm test`. Hosted writes, public deployment, other browser engines and physical mobile devices remain unverified in these checks.

### Manual acceptance checks

1. Visit each page and follow its navigation with a keyboard. Check narrow and wide layouts and visible focus indicators.
2. Search for a title and author. Confirm a blank query is rejected, an unlikely query shows a no-results message, and clearing search restores the previous section.
3. On the configured demo database, add a book with a chosen status. Reload My Shelf and check the row and status. Confirm the same work shows as already saved. To test the duplicate race, open the same result in two tabs before saving it in both.
4. Try each status filter, then choose All books. Check that the Home total and all three chart counts agree with the shelf.
5. Change the goal. Start, pause, wait, resume, then finish. Only active time should count. Finish should be disabled after saving. Reload to confirm the goal and total remain in that browser.
6. Inspect the network panel. Application requests should use the three relative API paths. No Supabase secret should be visible. Repeat these checks on the deployment before submission.

## Deployment

1. Check `git status` and `git check-ignore .env`. Keep secrets outside Git. Publish the intended repository on GitHub when ready, preserving genuine team contributions where applicable.
2. Import the repository in Vercel. Use the folder containing `index.js` as the project root. The repository selects the **Express** preset and Node.js 22.x. Keep the default install, build and output settings. The [Express deployment guide](https://vercel.com/docs/frameworks/backend/express) documents the exported app and `public/` convention.
3. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to the server environment for each deployment that should reach the database. Leave `PORT` unset on Vercel. Redeploy after changing credentials.
4. Consider a [Vercel Firewall rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) for POST requests to `/api/shelf` before opening the demo to public traffic. This deployment setting has not been configured.
5. Deploy and repeat the manual checks. Verify that `/`, `/shelf.html`, `/about.html`, assets under `/vendor/`, search, and a saved book after reload work on the actual domain. Record the verified live URL in the README.
6. Submit the public repository and verified site links with the Week 13 source credit in the README.

## Known limitations and roadmap

This demo has a public write endpoint, one shared shelf and no authentication. Anyone can add records, and the app offers no editing or removal. Use non-sensitive data only. The shelf uses a single Data API query and is intended for a small class collection within the project's row limit. Availability and quality of book metadata depend on Open Library.

The next priorities are hosted verification, public-write protection and more browser coverage. Private shelves would require user identities and per-user access controls.
