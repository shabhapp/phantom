import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'db.json');

const empty = { rooms: [], messages: [], reports: [], devices: {} };

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return { ...structuredClone(empty), ...raw };
  } catch {
    return structuredClone(empty);
  }
}

export const db = load();

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 40);
}
export function flush() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 1));
}
process.on('exit', () => { try { flush(); } catch {} });
