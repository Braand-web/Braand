-- Formalise la table de progression des sauvegardes, jusqu'ici créée au
-- runtime par lib/backups.ts (BACKUP_PROGRESS_SCHEMA, même définition).
-- CREATE IF NOT EXISTS : aucun effet là où elle existe déjà, mais le schéma
-- devient la source de vérité (mesure inspect, audits).
CREATE TABLE IF NOT EXISTS operations_backup_progress(id TEXT PRIMARY KEY,phase TEXT NOT NULL,state TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,error_code TEXT,lease_token TEXT,lease_until INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
