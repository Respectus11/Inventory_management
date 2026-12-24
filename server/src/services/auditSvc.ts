import { PoolClient } from 'pg';
import { query } from '../config/db.js';

export interface AuditEntry {
  user_id: number;
  action_type: string;
  entity_name: string;
  entity_id?: number | null;
  details?: Record<string, unknown>;
}

export async function logAudit(entry: AuditEntry, client?: PoolClient): Promise<void> {
  const sql = `
    INSERT INTO audit_logs (user_id, action_type, entity_name, entity_id, details)
    VALUES ($1, $2, $3, $4, $5::jsonb)
  `;
  const params = [
    entry.user_id,
    entry.action_type,
    entry.entity_name,
    entry.entity_id ?? null,
    JSON.stringify(entry.details ?? {}),
  ];

  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
}
