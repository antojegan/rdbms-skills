import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDatabase(path) {
  mkdirSync(dirname(path), {recursive:true});
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  sqlite.exec('CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY)');
  for (const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      if (!sqlite.prepare('SELECT 1 FROM app_migrations WHERE name=?').get(file)) {
        sqlite.exec(readFileSync('drizzle/'+file,'utf8'));
        sqlite.prepare('INSERT INTO app_migrations VALUES (?)').run(file);
      }
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  sqlite.exec(`CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, expires_at INTEGER NOT NULL
  )`);
  const db = {
    prepare(sql) {
      const statement=sqlite.prepare(sql);
      return { bind(...params) {
        return {
          async first() {return statement.get(...params) ?? null;},
          async all() {return {results:statement.all(...params)};},
          async run() {return {meta:statement.run(...params)};}
        };
      }};
    }
  };
  return {sqlite,db};
}

export function importConfiguredRoster(sqlite, json, adminEmail) {
  if (!json) return;
  const entries=JSON.parse(json);
  if (!Array.isArray(entries) || entries.length>500) throw new Error('STUDENT_ROSTER_JSON must be an array of up to 500 entries.');
  const seen=new Set();
  const validated=entries.map(entry=>{
    const email=typeof entry?.email==='string'?entry.email.trim().toLowerCase():'';
    const name=typeof entry?.name==='string'?entry.name.trim():'';
    const registration=typeof entry?.registration==='string'?entry.registration.trim():'';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || email===adminEmail || !name || name.length>100 || registration.length>40 || seen.has(email)) {
      throw new Error('STUDENT_ROSTER_JSON contains invalid or duplicate entries.');
    }
    seen.add(email);
    return [email,name,registration];
  });
  const add=sqlite.prepare('INSERT OR IGNORE INTO students(email,student_name,registration_no) VALUES (?,?,?)');
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    for (const row of validated) add.run(...row);
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}
