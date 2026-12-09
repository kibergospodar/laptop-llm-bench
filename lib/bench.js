// Reads the text llama-bench prints and pulls out the numbers we need.
// Shared by the website's "Add your result" helper and the tests.

import { BACKENDS, STANDARD_MODEL } from './rows.js';

function normFlash(v) {
  return /^(1|on|true|yes|enabled)$/i.test(String(v).trim()) ? '1' : '0';
}

export function normBackend(v) {
  const first = String(v || '').split(',')[0].trim();
  if (/^(cpu|blas)$/i.test(first)) return 'CPU';
  if (/^(hip|rocm)$/i.test(first)) return 'ROCm';
  const hit = BACKENDS.find(b => b.toLowerCase() === first.toLowerCase());
  return hit || 'other';
}

// "llama 7B Q4_0" -> "llama-7b-q4_0"; the standard test model gets its fixed id.
export function modelId(desc, size) {
  const d = String(desc || '').trim();
  if (/^llama 7B Q4_0$/i.test(d) && /^3\.5\d\s*GiB$/i.test(String(size || '').trim())) return STANDARD_MODEL;
  return d.toLowerCase().replace(/[^a-z0-9._]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown-model';
}

export function parseBench(text) {
  const out = { build: '', gpu: '', driver: '', results: [] };
  let header = null;
  const groups = new Map();

  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();

    // Vulkan: "ggml_vulkan: 0 = AMD Radeon(TM) Graphics (AMD proprietary driver) | uma: 1 | ..."
    const vk = line.match(/^ggml_vulkan:\s*\d+\s*=\s*(.+?)\s*\(([^()]*)\)\s*\|/);
    if (vk && !out.gpu) { out.gpu = vk[1]; out.driver = vk[2]; continue; }
    // CUDA / ROCm: "Device 0: NVIDIA GeForce RTX 4060 Laptop GPU, compute capability 8.9, ..."
    const dev = line.match(/^Device\s+\d+:\s*([^,]+),/);
    if (dev && !out.gpu) { out.gpu = dev[1].trim(); continue; }

    const b = line.match(/^build:\s*([0-9a-f]{7,40})\s*\((\d+)\)/);
    if (b) { out.build = `${b[1]} (${b[2]})`; continue; }

    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
    if (cells.every(c => /^:?-+:?$/.test(c))) continue;
    if (cells.includes('test') && cells.includes('t/s')) { header = cells; continue; }
    if (!header) continue;

    const r = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
    const speed = (r['t/s'] || '').match(/^(\d+(?:\.\d+)?)/);
    if (!speed) continue;
    const flash = normFlash(r.fa ?? r.flash_attn ?? '0');
    const key = [r.model, r.size, r.backend, r.ngl, flash].join('|');
    if (!groups.has(key)) {
      groups.set(key, {
        model: modelId(r.model, r.size),
        backend: normBackend(r.backend),
        ngl: /^\d+$/.test(r.ngl || '') ? r.ngl : '0',
        flash_attn: flash,
      });
    }
    const g = groups.get(key);
    if (r.test === 'pp512') g.pp512 = speed[1];
    if (r.test === 'tg128') g.tg128 = speed[1];
  }
  out.results = [...groups.values()].filter(g => g.pp512 && g.tg128);
  return out;
}
