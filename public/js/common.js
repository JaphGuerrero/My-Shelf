export const statuses = {
  want_to_read: 'Want to Read',
  currently_reading: 'Currently Reading',
  finished: 'Finished'
};

const dialog = Swal.mixin({
  confirmButtonColor: '#315B49',
  cancelButtonColor: '#59685f'
});

async function request(url, options) {
  let response;
  let data;
  try {
    response = await fetch(url, options);
    data = await response.json();
  } catch {
    throw new Error('Couldn’t reach MyShelf. Check your connection and try again.');
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function showState(container, message, retry) {
  const state = element('p', message, 'state');
  if (retry) {
    const button = element('button', 'Try again', 'text-button');
    button.addEventListener('click', retry);
    state.append(button);
  }
  container.replaceChildren(state);
}

function bookCover(book) {
  const cover = element('div', '', 'cover');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const icon = document.createElementNS(svg.namespaceURI, 'use');
  icon.setAttribute('href', '/images/icons.svg#book');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(icon);
  cover.append(svg);
  if (book.cover_url) {
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('error', () => image.remove());
    image.src = book.cover_url;
    cover.append(image);
  }
  return cover;
}

let savedIds = new Set();

function updateButtons() {
  for (const button of document.querySelectorAll('.add')) {
    const saved = savedIds.has(button.dataset.id);
    button.disabled = saved;
    button.textContent = saved ? '✓ On shelf' : '+ Add to shelf';
    button.setAttribute('aria-label', button.textContent + ' · ' + button.dataset.title);
  }
}

export function renderBooks(container, books) {
  container.replaceChildren();
  for (const book of books) {
    const card = element('article');
    const details = [book.author || 'Unknown author', book.publication_year].filter(v => v != null);
    card.append(bookCover(book), element('h3', book.title), element('p', details.join(' · ')));
    if (book.status) {
      card.append(element('span', statuses[book.status], 'status ' + book.status));
    } else {
      const button = element('button', '', 'add');
      button.dataset.id = book.open_library_id;
      button.dataset.title = book.title;
      button.addEventListener('click', () => addBook(book));
      card.append(button);
    }
    container.append(card);
  }
  updateButtons();
}

async function addBook(book) {
  const { isConfirmed, value } = await dialog.fire({
    titleText: 'Add to shared shelf',
    text: book.title,
    input: 'select',
    inputLabel: 'Reading status',
    inputOptions: statuses,
    inputValue: 'want_to_read',
    confirmButtonText: 'Add to shelf',
    showCancelButton: true
  });
  if (!isConfirmed) return;

  dialog.fire({
    titleText: 'Saving book…',
    allowOutsideClick: false,
    allowEscapeKey: false,
    didOpen: () => Swal.showLoading()
  });
  try {
    await request('/api/shelf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...book, status: value })
    });
    dialog.fire({ titleText: 'Added to shelf', text: book.title, icon: 'success' });
  } catch (error) {
    const duplicate = error.status === 409;
    dialog.fire({
      titleText: duplicate ? 'Already on shelf' : 'Couldn’t add book',
      text: error.message,
      icon: duplicate ? 'info' : 'error'
    });
    if (!duplicate) return;
  }
  loadShelf();
}

let displayShelf;

async function loadShelf() {
  try {
    const books = await request('/api/shelf');
    savedIds = new Set(books.map(book => book.open_library_id));
    updateButtons();
    displayShelf(books);
  } catch (error) {
    displayShelf(null, error.message, loadShelf);
  }
}

export async function searchBooks(query, container) {
  showState(container, 'Searching Open Library…');
  // A newer search can finish before an earlier one.
  const loading = container.firstChild;
  try {
    const books = await request('/api/books/search?q=' + encodeURIComponent(query));
    if (!loading.isConnected) return;
    if (books.length) renderBooks(container, books);
    else showState(container, 'No books found. Try a different title or author.');
  } catch (error) {
    if (loading.isConnected) showState(container, error.message, () => searchBooks(query, container));
  }
}

export function setupBooks(onShelfLoaded) {
  displayShelf = onShelfLoaded;
  loadShelf();

  const form = document.querySelector('#search');
  const input = form.elements.q;
  const results = document.querySelector('#results');
  const matches = document.querySelector('#matches');
  const discover = document.querySelector('#discover');

  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) {
      input.setCustomValidity('Enter a title or author.');
      input.reportValidity();
      return;
    }
    if (discover) discover.hidden = true;
    results.hidden = false;
    searchBooks(query, matches);
  });
  document.querySelector('#clear-search').addEventListener('click', () => {
    results.hidden = true;
    if (discover) discover.hidden = false;
    matches.replaceChildren();
    input.value = '';
    input.setCustomValidity('');
    input.focus();
  });
}
