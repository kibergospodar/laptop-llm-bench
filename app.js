import { COLUMNS, STANDARD_MODEL, BACKENDS, RAM_TYPES, parseCSV, recordToRow, checkRow, toCSVLine } from './lib/rows.js';
import { parseBench } from './lib/bench.js';

// Set this once the repository exists on GitHub, e.g. 'some-user/laptop-llm-bench'.
const REPO = 'AccountDNE/laptop-llm-bench';
const repoReady = !REPO.startsWith('YOUR-');

const $ = id => document.getElementById(id);
let rows = [];
let sortKey = 'tg128', sortAsc = false;

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  for (const k of kids) n.append(k);
  return n;
}

function memoryText(r) {
  const parts = [`${r.ram_gb} GB`];
  if (r.ram_type) parts.push(r.ram_type + (r.ram_mts ? `-${r.ram_mts}` : ''));
  if (r.ram_channels) parts.push(`×${r.ram_channels}`);
  return parts.join(' ');
}

const sortValue = {
  tg128: r => +r.tg128, pp512: r => +r.pp512, flash_attn: r => +r.flash_attn,
  ram: r => (+r.ram_mts || 0) * (+r.ram_channels || 1),
};

function filtered() {
  const model = $('f-model').value, kind = $('f-kind').value, backend = $('f-backend').value;
  const fa = $('f-fa').value, q = $('f-search').value.trim().toLowerCase();
  let list = rows.filter(r =>
    (!model || r.model === model) && (!kind || r.gpu_kind === kind) && (!backend || r.backend === backend) &&
    (fa === '' || fa === 'best' || r.flash_attn === fa) &&
    (!q || [r.device, r.cpu, r.gpu, r.os, r.driver, r.ram_type, r.submitter, r.notes].join(' ').toLowerCase().includes(q)));
  if (fa === 'best') {
    // Keep the faster of the FA on/off rows for each identical setup.
    const best = new Map();
    for (const r of list) {
      const key = COLUMNS.filter(c => !['flash_attn', 'pp512', 'tg128', 'notes'].includes(c)).map(c => r[c]).join('|');
      if (!best.has(key) || +r.tg128 > +best.get(key).tg128) best.set(key, r);
    }
    list = [...best.values()];
  }
  const get = sortValue[sortKey] || (r => (r[sortKey] || '').toLowerCase());
  return list.sort((a, b) => {
    const x = get(a), y = get(b);
    return (x < y ? -1 : x > y ? 1 : 0) * (sortAsc ? 1 : -1);
  });
}

function render() {
  const list = filtered();
  const tbody = $('table').tBodies[0];
  tbody.replaceChildren();
  const maxTg = Math.max(1, ...list.map(r => +r.tg128));
  const maxPp = Math.max(1, ...list.map(r => +r.pp512));
  const speedCell = (v, max) => {
    const td = el('td', { className: 'num speed' });
    const bar = el('div', { className: 'bar' });
    bar.style.width = `${Math.round((v / max) * 100)}%`;
    td.append(bar, el('span', { textContent: (+v).toFixed(v < 100 ? 2 : 1) }));
    return td;
  };
  for (const r of list) {
    const tr = el('tr', { title: r.notes || '' });
    tr.append(
      el('td', {}, r.device, el('span', { className: 'sub', textContent: r.cpu })),
      el('td', {}, r.gpu, el('span', { className: 'sub', textContent: r.gpu_kind === 'none' ? 'CPU only' : r.gpu_kind })),
      el('td', { textContent: memoryText(r) }),
      el('td', {}, r.backend, el('span', { className: 'sub', textContent: `ngl ${r.ngl}` })),
      el('td', { textContent: r.flash_attn === '1' ? 'on' : 'off' }),
      speedCell(r.tg128, maxTg),
      speedCell(r.pp512, maxPp),
      el('td', {}, r.os, el('span', { className: 'sub', textContent: [r.driver, `build ${r.llama_build}`].filter(Boolean).join(' · ') })),
      el('td', { textContent: r.date }),
      el('td', {}, repoReady
        ? el('a', { href: `https://github.com/${encodeURIComponent(r.submitter)}`, textContent: r.submitter, rel: 'nofollow' })
        : r.submitter),
    );
    tbody.append(tr);
  }
  if (!list.length) {
    tbody.append(el('tr', {}, el('td', { colSpan: 10, className: 'empty',
      textContent: rows.length ? 'No results match these filters.' : 'No results yet — be the first! See "Add your machine" below.' })));
  }
  $('status').textContent = rows.length
    ? `${list.length} of ${rows.length} results shown. Click a column heading to sort.`
    : '';
  for (const th of $('table').tHead.rows[0].cells) {
    th.classList.toggle('sorted', th.dataset.k === sortKey);
    th.classList.toggle('asc', th.dataset.k === sortKey && sortAsc);
  }
}

function fillSelect(select, values, labels = {}) {
  for (const v of values) select.append(el('option', { value: v, textContent: labels[v] || v }));
}

async function load() {
  try {
    const res = await fetch('data/results.csv', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const recs = parseCSV(await res.text()).slice(1);
    rows = recs.filter(r => r.fields.length === COLUMNS.length).map(r => recordToRow(r.fields))
      .filter(r => checkRow(r).length === 0);
  } catch (e) {
    $('status').textContent = `Could not load results (${e.message}).`;
  }
  const models = [...new Set([STANDARD_MODEL, ...rows.map(r => r.model)])];
  $('f-model').replaceChildren();
  fillSelect($('f-model'), models, { [STANDARD_MODEL]: 'Llama 2 7B Q4_0 (standard)' });
  $('f-model').append(el('option', { value: '', textContent: 'All models' }));
  fillSelect($('f-backend'), BACKENDS.filter(b => rows.some(r => r.backend === b)));
  render();
}

// ---- "Add your machine" helper ----

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function makeRows(ev) {
  ev.preventDefault();
  const bench = parseBench($('m-output').value);
  const problems = [];
  if (!bench.results.length) problems.push('Could not find pp512 and tg128 results in the pasted output. Paste everything llama-bench printed.');
  if (!bench.build) problems.push('Could not find the "build: …" line at the end of the output.');
  const kind = $('m-kind').value;
  const base = {
    date: today(), submitter: $('m-submitter').value.trim().replace(/^@/, ''),
    device: $('m-device').value.trim(), cpu: $('m-cpu').value.trim(), gpu: $('m-gpu').value.trim(),
    gpu_kind: kind, ram_gb: $('m-ram').value.trim(), ram_type: $('m-ramtype').value,
    ram_mts: $('m-mts').value.trim(), ram_channels: $('m-channels').value,
    os: $('m-os').value.trim(), driver: $('m-driver').value.trim(), llama_build: bench.build,
    notes: $('m-notes').value.trim(),
  };
  const out = [];
  for (const r of bench.results) {
    const row = { ...base, ...r };
    for (const p of checkRow(row)) if (!problems.includes(p)) problems.push(p);
    out.push(toCSVLine(COLUMNS.map(c => row[c])));
  }
  $('m-result').hidden = false;
  $('m-problems').textContent = problems.length ? 'Please fix these first:\n• ' + problems.join('\n• ') : '';
  $('m-rows').value = problems.length ? '' : out.join('\n');
  $('m-copy').disabled = !!problems.length;
  $('m-edit').hidden = !repoReady || !!problems.length;
  $('m-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function autofill() {
  const b = parseBench($('m-output').value);
  if (b.gpu && !$('m-gpu').value) $('m-gpu').value = b.gpu;
  if (b.driver && !$('m-driver').value) $('m-driver').value = b.driver;
  if (b.results.length && b.results.every(r => r.backend === 'CPU')) $('m-kind').value = 'none';
}

function init() {
  fillSelect($('m-ramtype'), RAM_TYPES, { unified: 'Unified (Apple)' });
  for (const id of ['f-model', 'f-kind', 'f-backend', 'f-fa']) $(id).addEventListener('change', render);
  $('f-search').addEventListener('input', render);
  for (const th of $('table').tHead.rows[0].cells) {
    th.addEventListener('click', () => {
      if (sortKey === th.dataset.k) sortAsc = !sortAsc;
      else { sortKey = th.dataset.k; sortAsc = !['tg128', 'pp512', 'ram', 'date'].includes(sortKey); }
      render();
    });
  }
  $('maker').addEventListener('submit', makeRows);
  $('m-output').addEventListener('input', autofill);
  $('m-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText($('m-rows').value);
    $('m-copy').textContent = 'Copied ✓';
    setTimeout(() => { $('m-copy').textContent = 'Copy rows'; }, 1500);
  });
  if (repoReady) {
    $('m-edit').href = `https://github.com/${REPO}/edit/main/data/results.csv`;
    $('repo-link').href = `https://github.com/${REPO}`;
    $('repo-link').hidden = false;
    $('contrib-link').href = `https://github.com/${REPO}/blob/main/CONTRIBUTING.md`;
  }
  load();
}

init();
