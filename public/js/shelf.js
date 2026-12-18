import { setupBooks, renderBooks, showState } from './common.js';

const saved = document.querySelector('#saved');
const filters = document.querySelectorAll('.filters button');
let books = [];
let selected = 'all';

function filterShelf() {
  const filtered = selected === 'all' ? books : books.filter(book => book.status === selected);
  if (!books.length) {
    showState(saved, 'The shared shelf is empty. Search above to add the first book.');
  } else if (!filtered.length) {
    showState(saved, 'No books with this status yet. Choose another filter to see more.');
  } else {
    renderBooks(saved, filtered);
  }
}

for (const button of filters) {
  button.addEventListener('click', () => {
    selected = button.value;
    for (const filter of filters) filter.setAttribute('aria-pressed', filter === button);
    filterShelf();
  });
}

showState(saved, 'Loading shelf…');
for (const filter of filters) filter.disabled = true;

setupBooks((data, error, retry) => {
  for (const filter of filters) filter.disabled = !data;
  if (!data) return showState(saved, error, retry);
  books = data;
  filterShelf();
});
