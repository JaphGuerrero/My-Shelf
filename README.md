# MyShelf

MyShelf helps readers find a book and set aside time to read it. It was built for the INST377 Dynamic Web Applications final project at the University of Maryland.

- **Home** offers an Open Library fiction selection, title and author search, a reading timer, and a Chart.js breakdown of the shared shelf. Pick a daily goal of 10, 20, 30, or 60 minutes. Finish a session to save the time you spent reading.
- **My Shelf** lets visitors search, choose a status in a SweetAlert2 dialog, add books, and filter the collection by Want to Read, Currently Reading, or Finished.
- **About** explains who MyShelf is for, how it works, and which information is shared.

The bookshelf is public and shared. Your goal and completed reading time stay in this browser. Use only non-sensitive demo data.

## Target browsers

Current Chrome, Edge, Firefox, and Safari on desktop, plus iOS Safari and Android Chrome. Local testing covered Chrome and Edge on Windows, including checks in Chrome at phone widths. Other browser engines and physical mobile devices remain unverified.

## Developer manual

Read the [complete developer manual](docs/DEVELOPER_MANUAL.md) for database setup, the API contract, test results, and deployment checks.

## Week 13 template

MyShelf adapts Anmol Dash's [INST377 Week 13 sample app](https://github.com/anmoldash98/inst377-week13-sampleapp-fa26/tree/0664cf2747bb722648109509bff168d6ef70b8cf). The [Express server](index.js) serves MyShelf's home page and adapts the sample's customer list and creation routes to read and save books in Supabase. The [developer manual](docs/DEVELOPER_MANUAL.md#week-13-adaptation) maps the sample to MyShelf.

Local checks passed for live Open Library search and hosted Supabase reads. Write tests used an isolated PostgreSQL database. A public Vercel deployment remains unverified.

---

## Developer Manual — Setup and maintenance

### Install and run

Use Node.js 22.14 or later in the 22.x line and npm. Run these commands in the folder containing `index.js` and `package.json`.

```sh
npm ci
npm start
```

In Windows PowerShell, use `npm.cmd ci` and `npm.cmd start` if script execution is restricted.

Open [localhost:3000](http://localhost:3000). Search and the timer work without credentials. The shelf and chart show a connection message until you configure Supabase.

1. In a dedicated [Supabase project](https://supabase.com/dashboard), run [database/schema.sql](database/schema.sql) once in the SQL Editor.
2. If `.env` does not exist, copy `.env.example` to `.env`. In PowerShell, use `Copy-Item -LiteralPath .env.example -Destination .env`.
3. Set `SUPABASE_URL` to your project URL and `SUPABASE_SECRET_KEY` to a server secret from **Settings → API Keys**. Leave `PORT=3000` unless you need a different port. Never commit or share the key.
4. Stop the server with Ctrl+C and run `npm start` again. Check that [the shelf API](http://localhost:3000/api/shelf) returns an array.

### Tests

`npm test` runs 11 tests using Node's test runner. They replace external requests and require no credentials. Follow the [manual checks](docs/DEVELOPER_MANUAL.md#testing) to verify the browser and a hosted database.

### Server API

The vanilla JavaScript pages use the Fetch API with these relative paths.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/books/search?q=Jane%20Austen` | Up to 12 Open Library works |
| GET | `/api/shelf` | Saved books in reverse chronological order |
| POST | `/api/shelf` | Newly saved book, or HTTP 409 for a duplicate work |

See [API reference](docs/DEVELOPER_MANUAL.md#api-reference) for JSON formats and error responses.

### Deployment

Import the repository into Vercel, select Express, and set both Supabase variables on the server. Use the [deployment checklist](docs/DEVELOPER_MANUAL.md#deployment) to verify the site before submitting its URL.

### Limitations and roadmap

Anyone can write to the shared shelf through the public API. There are no accounts, edits, or deletions. Unfinished timer sessions are lost on reload, and local progress does not sync across devices. Open Library may lack covers or metadata. Before wider use, address write abuse and test on more browsers. Private shelves would require authentication and per-user access rules.
