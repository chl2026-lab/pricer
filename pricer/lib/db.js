import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

const DATA_DIR = join(process.cwd(), 'data');

// Ensure data directory exists
if (!existsSync(DATA_DIR)) {
  mkdirSync(DATA_DIR, { recursive: true });
}

function getPath(collection) {
  return join(DATA_DIR, `${collection}.json`);
}

export function readData(collection, fallback = []) {
  const path = getPath(collection);
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

export function writeData(collection, data) {
  const path = getPath(collection);
  writeFileSync(path, JSON.stringify(data, null, 2), 'utf-8');
  return data;
}
