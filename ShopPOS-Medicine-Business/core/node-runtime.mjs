import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';

let sqlPromise = null;

export function loadSqlJs() {
  if (!sqlPromise) {
    const require = createRequire(import.meta.url);
    const wasm = require.resolve('sql.js/dist/sql-wasm.wasm');
    sqlPromise = initSqlJs({ locateFile: () => wasm });
  }
  return sqlPromise;
}
