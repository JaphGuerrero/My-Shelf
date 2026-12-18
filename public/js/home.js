import { setupBooks, searchBooks, showState, statuses } from './common.js';

const stats = document.querySelector('#stats');
const message = document.querySelector('#stats-message');
const legend = document.querySelector('#legend');
let chart;

function showStats(books, error, retry) {
  stats.hidden = !books;
  message.hidden = Boolean(books);
  if (!books) return showState(message, error, retry);

  const styles = getComputedStyle(document.documentElement);
  const colors = ['--beige', '--sage', '--green'].map(name => styles.getPropertyValue(name).trim());
  const counts = Object.keys(statuses).map(status => books.filter(book => book.status === status).length);
  document.querySelector('#total').textContent = books.length;
  document.querySelector('#unit').textContent = books.length === 1 ? 'book' : 'books';
  legend.replaceChildren();
  Object.values(statuses).forEach((label, index) => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    const count = document.createElement('dd');
    row.style.setProperty('--swatch', colors[index]);
    name.textContent = label;
    count.textContent = counts[index];
    row.append(name, count);
    legend.append(row);
  });

  chart?.destroy();
  chart = new Chart(stats.querySelector('canvas'), {
    type: 'doughnut',
    data: {
      labels: Object.values(statuses),
      datasets: [{ data: counts, backgroundColor: colors, borderWidth: 0 }]
    },
    options: {
      cutout: '74%',
      animation: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    }
  });
}

setupBooks(showStats);
searchBooks('subject:fiction language:eng', document.querySelector('#picks'));

// Only completed sessions count toward the goal. Active time stays in this tab.
const goals = document.querySelectorAll('.goal-options button');
const elapsed = document.querySelector('#elapsed');
const toggle = document.querySelector('#toggle');
const finish = document.querySelector('#finish');
const notice = document.querySelector('#timer-message');
let goal = 20;
let completed = 0;
let pausedTime = 0;
let startedAt = null;
let interval;
let day;
let storageAvailable = true;

function localDay() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function storageWarning() {
  storageAvailable = false;
  notice.textContent = 'Browser storage is unavailable. Your progress will reset when you leave this page.';
}

function updateGoal() {
  const minutes = completed / 60000;
  const percent = Math.min(100, minutes / goal * 100);
  document.querySelector('#minutes').textContent = minutes > 0 && minutes < 1 ? '<1' : Math.floor(minutes);
  document.querySelector('#target').textContent = goal;
  document.querySelector('#percent').textContent = percent > 0 && percent < 1 ? '<1%' : Math.floor(percent) + '%';
  document.querySelector('#progress').value = percent;
  for (const button of goals) {
    button.setAttribute('aria-pressed', Number(button.value) === goal);
  }
}

function loadProgress() {
  day = localDay();
  completed = 0;
  notice.textContent = '';
  try {
    const storedGoal = Number(localStorage.getItem('myshelf.goal'));
    if ([10, 20, 30, 60].includes(storedGoal)) goal = storedGoal;
    completed = Number(localStorage.getItem('myshelf.time.' + day)) || 0;
  } catch {
    storageWarning();
  }
  updateGoal();
}

function saveProgress() {
  try {
    localStorage.setItem('myshelf.goal', goal);
    localStorage.setItem('myshelf.time.' + day, completed);
  } catch {
    storageWarning();
  }
  updateGoal();
}

for (const button of goals) {
  button.addEventListener('click', () => {
    if (day !== localDay()) loadProgress();
    goal = Number(button.value);
    saveProgress();
  });
}

function sessionTime() {
  return pausedTime + (startedAt === null ? 0 : performance.now() - startedAt);
}

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return String(minutes).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

function updateTimer() {
  elapsed.textContent = formatTime(sessionTime());
  const running = startedAt !== null;
  toggle.querySelector('span').textContent = running ? 'Pause' : pausedTime ? 'Resume' : 'Start';
  toggle.querySelector('use').setAttribute('href', '/images/icons.svg#' + (running ? 'pause' : 'play'));
  finish.disabled = !running && !pausedTime;
}

toggle.addEventListener('click', () => {
  if (startedAt === null) {
    if (storageAvailable) notice.textContent = '';
    startedAt = performance.now();
    interval = setInterval(() => { elapsed.textContent = formatTime(sessionTime()); }, 250);
  } else {
    pausedTime = sessionTime();
    startedAt = null;
    clearInterval(interval);
  }
  updateTimer();
});

finish.addEventListener('click', () => {
  if (startedAt === null && !pausedTime) return;
  if (day !== localDay()) loadProgress();
  const duration = Math.round(sessionTime());
  completed += duration;
  clearInterval(interval);
  startedAt = null;
  pausedTime = 0;
  updateTimer();
  saveProgress();
  if (storageAvailable) notice.textContent = 'Session saved · ' + formatTime(duration) + ' added to today’s reading time.';
});

loadProgress();
setInterval(() => {
  if (day !== localDay()) loadProgress();
}, 60000);
