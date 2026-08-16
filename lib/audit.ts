import getDb from "./db";
import { getCurrentUser } from "./auth";

export async function logAudit(
  action: string,
  entityType: string,
  entityId: number | null,
  summary: string
) {
  const user = await getCurrentUser();
  const db = getDb();
  db.prepare(
    "INSERT INTO audit_log (user_name, user_role, action, entity_type, entity_id, summary) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(user.name, user.role, action, entityType, entityId, summary);
}

export interface AuditEntry {
  id: number;
  ts: string;
  user_name: string | null;
  user_role: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  summary: string | null;
}

export function getAuditLog(limit = 200): AuditEntry[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?")
    .all(limit) as unknown as AuditEntry[];
  return rows.map((r) => ({ ...r }));
}
