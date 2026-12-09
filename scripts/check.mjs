// Checks data/results.csv (or the file given as the first argument).
// Usage: node scripts/check.mjs [path/to/results.csv]
// Exit code 0 = all rows fine, 1 = problems found.

import { readFileSync } from 'node:fs';
import { COLUMNS, parseCSV, recordToRow, checkRow, rowKey } from '../lib/rows.js';

const file = process.argv[2] || 'data/results.csv';
const inCI = !!process.env.GITHUB_ACTIONS;
let problems = 0;

function report(line, msg) {
  problems++;
  console.log(inCI ? `::error file=${file},line=${line}::${msg}` : `line ${line}: ${msg}`);
}

const records = parseCSV(readFileSync(file, 'utf8'));
if (!records.length) {
  report(1, 'file is empty — the first line must be the column names');
} else {
  const header = records[0].fields.map(s => s.trim());
  if (header.join(',') !== COLUMNS.join(',')) {
    report(1, `first line must be exactly: ${COLUMNS.join(',')}`);
  }
  const seen = new Map();
  for (const rec of records.slice(1)) {
    if (rec.fields.length !== COLUMNS.length) {
      report(rec.line, `has ${rec.fields.length} fields, needs ${COLUMNS.length}. ` +
        'Check for a missing or extra comma; put text containing commas inside "double quotes".');
      continue;
    }
    const row = recordToRow(rec.fields);
    for (const msg of checkRow(row)) report(rec.line, msg);
    const key = rowKey(row);
    if (seen.has(key)) report(rec.line, `duplicate of line ${seen.get(key)}`);
    else seen.set(key, rec.line);
  }
  if (!problems) console.log(`OK: ${records.length - 1} result row(s) in ${file}`);
}
if (problems) {
  console.log(`\n${problems} problem(s) found. See CONTRIBUTING.md for the format.`);
  process.exit(1);
}
