'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');

function openStore(filename) {
  if(filename!==':memory:')fs.mkdirSync(path.dirname(filename),{recursive:true});
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('citizen','officer','admin','analyst')),org_id TEXT NOT NULL DEFAULT 'demo',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS profiles(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,data_json TEXT NOT NULL DEFAULT '{}',updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS investigations(id TEXT PRIMARY KEY,citizen_id TEXT NOT NULL REFERENCES users(id),scheme_id TEXT NOT NULL,status TEXT NOT NULL,analysis_json TEXT NOT NULL,assigned_to TEXT REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS case_notes(id TEXT PRIMARY KEY,investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,author_id TEXT NOT NULL REFERENCES users(id),note TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,citizen_id TEXT NOT NULL REFERENCES users(id),scheme_id TEXT NOT NULL,reference TEXT,status TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS root_causes(id TEXT PRIMARY KEY,investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,category TEXT NOT NULL,evidence TEXT NOT NULL,source TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT NOT NULL,read_at TEXT,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS scheme_records(id TEXT PRIMARY KEY,data_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY,citizen_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,storage_path TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit_logs(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_investigations_owner ON investigations(citizen_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_applications_owner ON applications(citizen_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_notes_investigation ON case_notes(investigation_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_root_investigation ON root_causes(investigation_id,created_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,created_at);`);
  return db;
}
module.exports={openStore};
