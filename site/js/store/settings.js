// Preferências, progresso e recordes, guardados no navegador de quem joga.
import { EMPTY, SPOOL, STRANDS } from '../campaign/progress.js';
import { STAGES } from '../campaign/stages.js';
import { load, save } from './storage.js';
import { createStore } from './store.js';

const KEYS = { prefs: 'black-note:preferencias', progress: 'black-note:campanha', records: 'black-note:recordes', run: 'black-note:partida' };

const DEFAULTS = { sound: true, music: true, volume: 0.6, comments: true, motion: 'auto', logic: true, seen: {} };

function readPrefs() {
  const saved = load(KEYS.prefs, {});
  // a versão anterior guardava o modo como texto
  const logic = typeof saved.logic === 'boolean' ? saved.logic : saved.mode !== 'classic';
  return { ...DEFAULTS, ...saved, logic, seen: { ...saved.seen } };
}

function readProgress() {
  const saved = load(KEYS.progress, EMPTY);
  if (!saved || typeof saved.stages !== 'object') return EMPTY;
  const known = Object.fromEntries(Object.entries(saved.stages).filter(([id, r]) => STAGES.some((s) => s.id === id) && Array.isArray(r?.apples)));
  const upTo = (most, value) => Math.min(most, Math.max(0, Math.trunc(value) || 0));
  return { ...EMPTY, ...saved, stages: known, last: STAGES.some((s) => s.id === saved.last) ? saved.last : EMPTY.last, strands: upTo(STRANDS, saved.strands), threads: upTo(SPOOL, saved.threads) };
}

const persist = (key, store) => store.subscribe((value) => save(key, value));

export const prefs = createStore(readPrefs());
export const progress = createStore(readProgress());
export const records = createStore(load(KEYS.records, {}));
persist(KEYS.prefs, prefs);
persist(KEYS.progress, progress);
persist(KEYS.records, records);

export const savedRun = { read: () => load(KEYS.run, null), write: (value) => save(KEYS.run, value) };

// Recordes das partidas livres, separados por modo. Aceita os da versão anterior.
export const recordKey = (difficulty, logic) => `${difficulty}:${logic ? 'logic' : 'classic'}`;
export function addRecord(key, seconds) {
  records.set((old) => ({ ...old, [key]: { seconds: Math.min(old[key]?.seconds ?? Infinity, seconds), wins: (old[key]?.wins ?? 0) + 1 } }));
}
