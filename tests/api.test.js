const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const app = require('..');

const book = {
  open_library_id: '/works/OL123W',
  title: 'A book',
  author: 'An author',
  cover_url: 'https://covers.openlibrary.org/b/id/45-M.jpg?default=false',
  publication_year: 1990,
  status: 'finished'
};

let server;
let base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

beforeEach(() => {
  app.locals.db = null;
  app.locals.libraryFetch = () => { throw new Error('Unexpected network request'); };
});

after(() => server.close());

// Use the real Supabase query builder with a test-only HTTP response.
function stubDatabase(respond) {
  app.locals.db = createClient('https://test.invalid', 'test-only', {
    global: { fetch: respond }
  });
}

function post(body) {
  return fetch(base + '/api/shelf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

async function checkError(response, status) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ['error']);
  assert.ok(body.error.length > 0);
  assert.doesNotMatch(body.error, /internal detail/);
}

test('the Week 13 home route serves the MyShelf homepage', async () => {
  const home = await fetch(base + '/');
  const file = await fetch(base + '/index.html');
  assert.equal(home.status, 200);
  assert.equal(file.status, 200);
  const html = await home.text();
  assert.equal(html, await file.text());
  assert.match(html, /<title>Home \| MyShelf<\/title>/);
});

test('serves pages and library assets without exposing server files', async () => {
  for (const path of ['/shelf.html', '/about.html', '/vendor/chart.js', '/vendor/sweetalert2.js']) {
    assert.equal((await fetch(base + path)).status, 200);
  }
  for (const path of ['/.env', '/index.js', '/vercel.json', '/database/schema.sql']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
});

test('rejects missing, blank, repeated and long queries', async () => {
  for (const params of ['', '?q=%20', '?q=a&q=b', '?q=' + 'a'.repeat(121)]) {
    await checkError(await fetch(base + '/api/books/search' + params), 400);
  }
});

test('trims and encodes queries, limits fields and normalizes partial books', async () => {
  let url;
  app.locals.libraryFetch = async input => {
    url = new URL(input);
    return Response.json({ docs: [
      { key: book.open_library_id, title: ' A book ', author_name: [book.author], cover_i: 45, first_publish_year: 1990 },
      { key: '/works/OL2W', title: 'Another', first_publish_year: 0, cover_i: -3 },
      { key: '/works/OL3W', title: ' ' },
      { key: '/authors/OL1A', title: 'Wrong kind' },
      null
    ] });
  };
  const response = await fetch(base + '/api/books/search?q=%20a%26b%20');
  assert.equal(response.status, 200);
  assert.equal(url.origin, 'https://openlibrary.org');
  assert.equal(url.searchParams.get('q'), 'a&b');
  assert.equal(url.searchParams.get('limit'), '12');
  assert.equal(url.searchParams.get('fields'), 'key,title,author_name,cover_i,first_publish_year');
  const { status, ...metadata } = book;
  assert.deepEqual(await response.json(), [
    metadata,
    { open_library_id: '/works/OL2W', title: 'Another', author: null, cover_url: null, publication_year: null }
  ]);
});

test('distinguishes no matches, bad provider responses and timeouts', async () => {
  const search = () => fetch(base + '/api/books/search?q=test');
  app.locals.libraryFetch = async () => Response.json({ docs: [] });
  assert.deepEqual(await (await search()).json(), []);
  app.locals.libraryFetch = async () => new Response('internal detail', { status: 503 });
  await checkError(await search(), 502);
  app.locals.libraryFetch = async () => Response.json({});
  await checkError(await search(), 502);
  app.locals.libraryFetch = async () => { throw new DOMException('internal detail', 'TimeoutError'); };
  await checkError(await search(), 504);
});

test('rejects invalid metadata, unsafe covers, extra fields and malformed or oversized JSON', async () => {
  for (const changes of [
    { open_library_id: '/books/OL123M' }, { open_library_id: ['BROKEN'] },
    { title: ' ' }, { title: 'a'.repeat(501) }, { author: 42 },
    { cover_url: 'https://covers.openlibrary.org.example.net/b/id/1-M.jpg?default=false' },
    { publication_year: 1.5 }, { status: 'reading' }, { id: 4 }, { created_at: 'yesterday' }
  ]) {
    await checkError(await post({ ...book, ...changes }), 400);
  }
  await checkError(await post('{'), 400);
  await checkError(await post({ title: 'a'.repeat(9000) }), 413);
});

test('returns a clear error if credentials are missing', async () => {
  await checkError(await fetch(base + '/api/shelf'), 503);
  await checkError(await post(book), 503);
});

test('requests the newest books first and returns the database records', async () => {
  const rows = [{ ...book, id: 17, created_at: '2026-02-01T00:00:00Z' }];
  stubDatabase(async input => {
    const url = new URL(input);
    assert.equal(url.pathname, '/rest/v1/bookshelf');
    assert.equal(url.searchParams.get('order'), 'created_at.desc');
    return Response.json(rows);
  });
  const response = await fetch(base + '/api/shelf');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), rows);
});

test('inserts only the book fields and returns the created row', async () => {
  const record = { ...book, id: 42, created_at: '2026-03-01T00:00:00Z' };
  stubDatabase(async (input, options) => {
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), book);
    return Response.json(record, { status: 201 });
  });
  const response = await post({ ...book, title: ' A book ' });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), record);
});

test('reports a unique constraint violation as a duplicate', async () => {
  stubDatabase(async () => Response.json({ code: '23505', message: 'internal detail' }, { status: 409 }));
  await checkError(await post(book), 409);
});

test('keeps database failures private', async () => {
  stubDatabase(async () => Response.json({ code: '42501', message: 'internal detail' }, { status: 403 }));
  await checkError(await fetch(base + '/api/shelf'), 500);
  await checkError(await post(book), 500);
});
