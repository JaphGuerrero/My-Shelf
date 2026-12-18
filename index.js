// Adapted from Anmol Dash's INST377 Week 13 server (0664cf2).
// https://github.com/anmoldash98/inst377-week13-sampleapp-fa26/blob/0664cf2747bb722648109509bff168d6ef70b8cf/index.js
const express = require('express');
const supabaseClient = require('@supabase/supabase-js');

const app = express();
const port = process.env.PORT || 3000;
app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));
app.use(express.static(__dirname + '/public', { index: false }));

// Leave discovery and the reading timer available without a configured shelf.
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SECRET_KEY;
if (supabaseUrl && supabaseKey) {
  try {
    app.locals.db = supabaseClient.createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch {
    console.error('Check your Supabase configuration.');
  }
}
app.locals.libraryFetch = fetch;

app.get('/', (req, res) => {
  res.sendFile('public/index.html', { root: __dirname });
});

const statuses = ['want_to_read', 'currently_reading', 'finished'];
const workId = /^\/works\/OL[1-9]\d{0,14}W$/;
const coverUrl = /^https:\/\/covers\.openlibrary\.org\/b\/id\/[1-9]\d{0,14}-M\.jpg\?default=false$/;
const bookFields = ['open_library_id', 'title', 'author', 'cover_url', 'publication_year', 'status'];
const columns = ['id', ...bookFields, 'created_at'].join(',');

function validYear(year) {
  return Number.isInteger(year) && year !== 0 && Math.abs(year) <= 9999;
}

function normalizeBook(doc) {
  if (typeof doc?.key !== 'string' || !workId.test(doc.key)) return null;
  if (typeof doc.title !== 'string' || !doc.title.trim()) return null;
  const author = Array.isArray(doc.author_name) ? doc.author_name[0] : null;
  const cover = Number.isSafeInteger(doc.cover_i) && doc.cover_i > 0 && doc.cover_i < 1e15;
  return {
    open_library_id: doc.key,
    title: doc.title.trim().slice(0, 500),
    author: typeof author === 'string' ? author.trim().slice(0, 300) || null : null,
    cover_url: cover ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false` : null,
    publication_year: validYear(doc.first_publish_year) ? doc.first_publish_year : null
  };
}

app.get('/api/books/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q || q.length > 120) {
    return res.status(400).json({ error: 'Enter a title or author between 1 and 120 characters.' });
  }
  const params = new URLSearchParams({
    q, fields: 'key,title,author_name,cover_i,first_publish_year', limit: 12
  });
  try {
    const response = await app.locals.libraryFetch(`https://openlibrary.org/search.json?${params}`, {
      headers: { 'User-Agent': 'MyShelf/1.0 (https://github.com/JaphGuerrero/My-Shelf)' },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Search unavailable');
    const { docs } = await response.json();
    const books = docs.slice(0, 12).map(normalizeBook).filter(Boolean);
    res.set('Cache-Control', 'public, max-age=300, s-maxage=600').json(books);
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ error: 'Open Library took too long to respond. Try again.' });
    }
    res.status(502).json({ error: 'Couldn’t reach Open Library. Please try again.' });
  }
});

function validBook(book) {
  if (!book || typeof book !== 'object' || Object.keys(book).some(key => !bookFields.includes(key))) {
    return false;
  }
  const { open_library_id, title, author, cover_url, publication_year, status } = book;
  return typeof open_library_id === 'string' && workId.test(open_library_id)
    && typeof title === 'string' && title.trim().length > 0 && title.length <= 500
    && (author == null || (typeof author === 'string' && author.length <= 300))
    && (cover_url == null || (typeof cover_url === 'string' && coverUrl.test(cover_url)))
    && (publication_year == null || validYear(publication_year))
    && statuses.includes(status);
}

function shelfUnavailable(res) {
  return res.status(503).json({ error: 'The shared shelf needs a Supabase connection.' });
}

// The Week 13 customer list and create handlers now work with the shared bookshelf.
app.get('/api/shelf', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const supabase = req.app.locals.db;
  if (!supabase) return shelfUnavailable(res);

  const { data, error } = await supabase
    .from('bookshelf')
    .select(columns)
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: 'Couldn’t load the shelf. Please try again.' });
  res.json(data);
});

app.post('/api/shelf', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!validBook(req.body)) {
    return res.status(400).json({ error: 'Check the book details and reading status.' });
  }
  const supabase = req.app.locals.db;
  if (!supabase) return shelfUnavailable(res);

  const { open_library_id, title, author, cover_url, publication_year, status } = req.body;
  const { data, error } = await supabase
    .from('bookshelf')
    .insert({
      open_library_id,
      title: title.trim(),
      author: author?.trim() || null,
      cover_url,
      publication_year,
      status
    })
    .select(columns)
    .single();

  if (error?.code === '23505') {
    return res.status(409).json({ error: 'This book is already on the shared shelf.' });
  }
  if (error) return res.status(500).json({ error: 'Couldn’t save this book. Please try again.' });
  res.status(201).json(data);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((error, req, res, next) => {
  if (error.status === 413) return res.status(413).json({ error: 'Request is too large.' });
  if (error.status === 400) return res.status(400).json({ error: 'Send a valid JSON object.' });
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

if (require.main === module) {
  app.listen(port, () => console.log(`MyShelf is running at http://localhost:${port}`));
}

module.exports = app;
