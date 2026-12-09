// Shared by the website (browser) and scripts/check.mjs (Node).
// Defines the columns of data/results.csv and the rules every row must follow.

export const COLUMNS = [
  'date', 'submitter', 'device', 'cpu', 'gpu', 'gpu_kind',
  'ram_gb', 'ram_type', 'ram_mts', 'ram_channels', 'os',
  'backend', 'driver', 'llama_build', 'model', 'ngl', 'flash_attn',
  'pp512', 'tg128', 'notes',
];

export const STANDARD_MODEL = 'llama-2-7b-q4_0';
export const GPU_KINDS = ['integrated', 'discrete', 'apple', 'none'];
export const BACKENDS = ['Vulkan', 'ROCm', 'CUDA', 'Metal', 'SYCL', 'OpenCL', 'CPU', 'other'];
export const RAM_TYPES = ['DDR3', 'DDR4', 'DDR5', 'LPDDR4', 'LPDDR4X', 'LPDDR5', 'LPDDR5X', 'unified', 'other'];
const CHANNELS = ['1', '2', '4', '8', '12', '16'];

// Minimal RFC 4180 CSV reader: quoted fields, doubled quotes, CRLF or LF.
// Returns [{ line, fields }] where line is the 1-based line the record starts on.
export function parseCSV(text) {
  const records = [];
  let fields = [], field = '', inQuotes = false, line = 1, startLine = 1, i = 0;
  if (text.charCodeAt(0) === 0xfeff) i = 1; // skip BOM
  for (; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else {
        if (c === '\n') line++;
        field += c;
      }
    } else if (c === '"' && field === '') {
      inQuotes = true;
    } else if (c === ',') {
      fields.push(field); field = '';
    } else if (c === '\r') {
      // ignored; \n ends the record
    } else if (c === '\n') {
      fields.push(field);
      records.push({ line: startLine, fields });
      fields = []; field = ''; line++; startLine = line;
    } else {
      field += c;
    }
  }
  if (field !== '' || fields.length) { fields.push(field); records.push({ line: startLine, fields }); }
  // Drop blank lines.
  return records.filter(r => !(r.fields.length === 1 && r.fields[0].trim() === ''));
}

export function toCSVLine(values) {
  return values.map(v => {
    const s = String(v ?? '');
    return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',');
}

export function recordToRow(fields) {
  return Object.fromEntries(COLUMNS.map((c, i) => [c, fields[i] ?? '']));
}

function isNumber(s) { return /^\d+(\.\d+)?$/.test(s); }
function isInt(s) { return /^\d+$/.test(s); }

// Returns a list of problems (plain-English strings). Empty list = row is fine.
export function checkRow(row, today = new Date()) {
  const p = [];
  const need = (col, max = 100) => {
    const v = row[col];
    if (!v || !v.trim()) p.push(`"${col}" is empty`);
    else if (v.length > max) p.push(`"${col}" is longer than ${max} characters`);
  };
  for (const c of COLUMNS) {
    if (/[\r\n]/.test(row[c] ?? '')) p.push(`"${c}" contains a line break`);
  }

  // date
  const d = row.date || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d + 'T00:00:00Z'))) {
    p.push(`"date" must look like 2026-12-09 (got "${d}")`);
  } else {
    const t = Date.parse(d + 'T00:00:00Z');
    const tomorrow = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
    if (t > tomorrow) p.push(`"date" ${d} is in the future`);
    if (t < Date.UTC(2023, 2, 1)) p.push(`"date" ${d} is before llama-bench existed`);
  }

  // who
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(row.submitter || '')) {
    p.push(`"submitter" must be your GitHub username (got "${row.submitter}")`);
  }

  // hardware
  need('device'); need('cpu'); need('gpu'); need('os');
  if (!GPU_KINDS.includes(row.gpu_kind)) p.push(`"gpu_kind" must be one of: ${GPU_KINDS.join(', ')}`);
  if (!isNumber(row.ram_gb || '') || +row.ram_gb < 1 || +row.ram_gb > 2048) p.push(`"ram_gb" must be a number of gigabytes, e.g. 16`);

  const sharedMemory = row.gpu_kind === 'integrated' || row.gpu_kind === 'none';
  if (row.ram_type) {
    if (!RAM_TYPES.includes(row.ram_type)) p.push(`"ram_type" must be one of: ${RAM_TYPES.join(', ')}`);
  } else if (sharedMemory) p.push(`"ram_type" is needed for integrated graphics and CPU runs (e.g. DDR4, LPDDR5)`);
  if (row.ram_mts) {
    if (!isInt(row.ram_mts) || +row.ram_mts < 400 || +row.ram_mts > 20000) p.push(`"ram_mts" must be the memory speed in MT/s, e.g. 3200`);
  } else if (sharedMemory) p.push(`"ram_mts" is needed for integrated graphics and CPU runs (Task Manager → Memory → Speed)`);
  if (row.ram_channels && !CHANNELS.includes(row.ram_channels)) p.push(`"ram_channels" must be one of: ${CHANNELS.join(', ')} (or empty if unknown)`);

  // software
  if (!BACKENDS.includes(row.backend)) p.push(`"backend" must be one of: ${BACKENDS.join(', ')}`);
  if ((row.driver || '').length > 100) p.push(`"driver" is longer than 100 characters`);
  if (!/^[0-9a-f]{7,40}( \(\d+\))?$/.test(row.llama_build || '')) {
    p.push(`"llama_build" must be the build line from llama-bench, e.g. "5c0eb5ef (6290)" (got "${row.llama_build}")`);
  }
  if (!/^[a-z0-9][a-z0-9._-]{2,80}$/.test(row.model || '')) p.push(`"model" must be lowercase letters, digits, dots, dashes, e.g. ${STANDARD_MODEL}`);
  if (!isInt(row.ngl || '') || +row.ngl > 999) p.push(`"ngl" must be a whole number (the -ngl value used)`);
  if (row.flash_attn !== '0' && row.flash_attn !== '1') p.push(`"flash_attn" must be 0 or 1`);

  // results
  for (const c of ['pp512', 'tg128']) {
    const v = row[c] || '';
    if (!isNumber(v) || +v <= 0 || +v > 100000) p.push(`"${c}" must be a positive number of tokens per second (got "${v}")`);
  }
  if ((row.notes || '').length > 200) p.push(`"notes" is longer than 200 characters`);
  return p;
}

// Two rows describe the same run if everything except notes matches.
export function rowKey(row) {
  return COLUMNS.filter(c => c !== 'notes').map(c => (row[c] || '').trim().toLowerCase()).join('|');
}
