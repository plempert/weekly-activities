'use strict';

// Also keeps this app's data apart from My Groups if both are served from one site.
const KEY = 'weekly-activities';
const $ = (id) => document.getElementById(id);

// In the order shown. `day` matches Date.getDay(), where Sunday is 0.
const DAYS = [
  { day: 1, name: 'Monday' },
  { day: 2, name: 'Tuesday' },
  { day: 3, name: 'Wednesday' },
  { day: 4, name: 'Thursday' },
  { day: 5, name: 'Friday' },
  { day: 6, name: 'Saturday' },
  { day: 0, name: 'Sunday' },
];

// Known sites get a readable name and a tile colour. Anything else shows its domain.
const SITES = [
  ['strava.com', 'Strava', '#d94200'],
  ['strava.app.link', 'Strava', '#d94200'],
  ['meetup.com', 'Meetup', '#c8203f'],
  ['facebook.com', 'Facebook', '#1666d8'],
  ['instagram.com', 'Instagram', '#b32b7c'],
  ['whatsapp.com', 'WhatsApp', '#11803f'],
  ['discord.com', 'Discord', '#4f5bd5'],
  ['discord.gg', 'Discord', '#4f5bd5'],
  ['reddit.com', 'Reddit', '#cf3a00'],
  ['eventbrite.com', 'Eventbrite', '#c4431f'],
  ['partiful.com', 'Partiful', '#6b3fd4'],
  ['lu.ma', 'Luma', '#7a3fa8'],
  ['luma.com', 'Luma', '#7a3fa8'],
  ['t.me', 'Telegram', '#1c79ad'],
  ['youtube.com', 'YouTube', '#c41414'],
];

let activities = load();
let activeDay = null;
let editingId = null;
let toastTimer;

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw).map(clean).filter(Boolean);
  } catch {
    localStorage.setItem(KEY + '-unreadable', raw); // keep it recoverable
    return [];
  }
}

function commit(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    toast("Couldn't save. This browser is blocking storage or is out of space.");
    return false;
  }
  activities = next;
  render();
  return true;
}

// Only http(s) links are accepted, so a saved or restored link can never run script.
function parseUrl(text) {
  let value = text.trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = 'https://' + value;
  try {
    const url = new URL(value);
    const ok = /^https?:$/.test(url.protocol) && url.hostname.includes('.') && !url.username;
    return ok ? url.href : null;
  } catch {
    return null;
  }
}

function clean(item) {
  const title = typeof item?.title === 'string' && item.title.trim();
  const dayOk = DAYS.some((d) => d.day === item?.day);
  const timeOk = typeof item?.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time);
  if (!title || !dayOk || !timeOk) return null;
  return {
    id: typeof item.id === 'string' ? item.id : newId(),
    title,
    day: item.day,
    time: item.time,
    location: typeof item.location === 'string' ? item.location.trim() : '',
    url: (typeof item.url === 'string' && parseUrl(item.url)) || '',
  };
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function siteOf(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const known = SITES.find(([domain]) => host === domain || host.endsWith('.' + domain));
  return known ? { label: known[1], color: known[2] } : { label: host };
}

// "18:30" -> ["6:30", "PM"], or ["18:30", ""] where the device uses 24-hour time.
function timeParts(time) {
  const [hours, minutes] = time.split(':').map(Number);
  const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
    .formatToParts(new Date(2000, 0, 1, hours, minutes));
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  const clock = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  return [clock, period];
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function chip(text, pressed, onclick) {
  const button = el('button', { type: 'button', className: 'chip', textContent: text, onclick });
  button.setAttribute('aria-pressed', pressed);
  return button;
}

function render() {
  const used = DAYS.filter(({ day }) => activities.some((a) => a.day === day));
  if (!used.some(({ day }) => day === activeDay)) activeDay = null;

  $('filters').hidden = used.length < 2;
  const scrolled = $('filters').scrollLeft;
  $('filters').replaceChildren(...[{ day: null, name: 'All' }, ...used].map(({ day, name }) =>
    chip(name, day === activeDay, () => {
      activeDay = day;
      render();
      $('filters').querySelector('[aria-pressed="true"]').focus();
    })));
  $('filters').scrollLeft = scrolled;

  $('week').replaceChildren(...used
    .filter(({ day }) => activeDay === null || day === activeDay)
    .map(daySection));
  $('empty').hidden = activities.length > 0;
  $('add').hidden = !activities.length;
  $('export').hidden = !activities.length;
}

function daySection({ day, name }) {
  const heading = el('h2', {}, name);
  if (day === new Date().getDay()) heading.append(el('span', { className: 'today', textContent: 'Today' }));
  const items = activities
    .filter((a) => a.day === day)
    .sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
  return el('section', { className: 'day' }, heading, el('ul', {}, ...items.map(row)));
}

function row(activity) {
  const site = activity.url ? siteOf(activity.url) : null;
  const [clock, period] = timeParts(activity.time);
  const tile = el('span', { className: 'tile' }, clock);
  if (period) tile.append(' ', el('small', { textContent: period }));
  if (site?.color) tile.style.setProperty('--tile', site.color);

  const text = el('span', { className: 'text' }, el('span', { className: 'name', textContent: activity.title }));
  const meta = [activity.location, site?.label].filter(Boolean).join(' · ');
  if (meta) text.append(el('span', { className: 'meta', textContent: meta }));

  // A plain link on purpose: phones hand a real tap on a Strava or Meetup link
  // to the installed app, and otherwise open the web page.
  const main = el(site ? 'a' : 'div', { className: 'main' }, tile, text);
  if (site) main.href = activity.url;

  const edit = el('button', { type: 'button', className: 'edit', onclick: () => openEditor(activity) });
  edit.setAttribute('aria-label', 'Edit ' + activity.title);
  edit.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.8"/><circle cx="10" cy="10" r="1.8"/><circle cx="16" cy="10" r="1.8"/></svg>';
  return el('li', {}, main, edit);
}

function openEditor(activity) {
  editingId = activity?.id ?? null;
  $('editor-title').textContent = activity ? 'Edit activity' : 'Add activity';
  $('save').textContent = activity ? 'Save changes' : 'Add activity';
  $('delete').hidden = !activity;
  $('title').value = activity?.title ?? '';
  $('time').value = activity?.time ?? '';
  $('location').value = activity?.location ?? '';
  $('url').value = activity?.url ?? '';
  const day = activity?.day ?? activeDay;
  for (const input of dayInputs()) input.checked = Number(input.value) === day;
  for (const field of ['title', 'day', 'time', 'url']) setError(field, '');
  $('editor').showModal();
  if (!activity) $('title').focus();
}

function dayInputs() {
  return [...$('days').querySelectorAll('input')];
}

function setError(field, message) {
  $(field + '-error').textContent = message;
  $(field)?.setAttribute('aria-invalid', Boolean(message));
}

function save(event) {
  event.preventDefault();
  const title = $('title').value.trim();
  const picked = dayInputs().find((input) => input.checked);
  const time = $('time').value;
  const link = $('url').value.trim();
  const url = link ? parseUrl(link) : '';

  setError('title', title ? '' : 'Give the activity a title.');
  setError('day', picked ? '' : 'Pick a day.');
  setError('time', time ? '' : 'Enter a start time.');
  setError('url', url === null ? 'Enter a web link, like meetup.com/your-group.' : '');
  if (!title) return $('title').focus();
  if (!picked) return dayInputs()[0].focus();
  if (!time) return $('time').focus();
  if (url === null) return $('url').focus();

  const activity = {
    id: editingId ?? newId(), title, day: Number(picked.value), time, location: $('location').value.trim(), url,
  };
  const next = editingId ? activities.map((a) => (a.id === editingId ? activity : a)) : [...activities, activity];
  // Don't let an active filter hide the activity that was just saved.
  if (activity.day !== activeDay) activeDay = null;
  $('editor').close();
  if (commit(next)) toast(editingId ? 'Changes saved' : `Added ${title}`);
}

function remove() {
  const activity = activities.find((a) => a.id === editingId);
  $('editor').close();
  if (activity && commit(activities.filter((a) => a !== activity))) {
    toast(`Deleted ${activity.title}`, () => commit([...activities, activity]));
  }
}

function toast(message, undo) {
  const box = $('toast');
  const button = box.querySelector('button');
  box.querySelector('span').textContent = message;
  button.hidden = !undo;
  button.onclick = () => { box.classList.remove('show'); undo(); };
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), undo ? 7000 : 3500);
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(activities, null, 2)], { type: 'application/json' });
  const href = URL.createObjectURL(blob);
  el('a', { href, download: 'my-week.json' }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

async function importBackup() {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  let items;
  try {
    items = JSON.parse(await file.text()).map(clean).filter(Boolean);
  } catch {
    return toast("That file isn't a My Week backup.");
  }
  // Adds what's missing; never overwrites an activity already here.
  const slot = (a) => JSON.stringify([a.day, a.time, a.title]);
  const slots = new Set(activities.map(slot));
  const added = [];
  for (const item of items) {
    if (slots.has(slot(item))) continue;
    slots.add(slot(item));
    added.push({ ...item, id: newId() });
  }
  if (!added.length) return toast('Nothing new in that backup.');
  activeDay = null; // show everything, including what was just restored
  if (commit([...activities, ...added])) {
    toast(`Restored ${added.length} ${added.length === 1 ? 'activity' : 'activities'}`);
  }
}

$('days').append(...DAYS.map(({ day, name }) => {
  const input = el('input', { type: 'radio', name: 'day', value: day });
  input.setAttribute('aria-label', name);
  return el('label', {}, input, el('span', { textContent: name.slice(0, 3) }));
}));

$('add').onclick = $('add-first').onclick = () => openEditor();
$('cancel').onclick = () => $('editor').close();
$('delete').onclick = remove;
$('form').onsubmit = save;
$('export').onclick = exportBackup;
$('import').onclick = () => $('file').click();
$('file').onchange = importBackup;
addEventListener('storage', (e) => { if (e.key === KEY) { activities = load(); render(); } });
// Moves the "Today" label if the app was left open overnight.
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();
navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});
