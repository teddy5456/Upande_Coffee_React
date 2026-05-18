/**
 * Local queue for Harvest Log scans.
 *
 * Each scan writes a row here immediately so the user never blocks on the
 * network. A background sync pushes pending rows to Frappe and marks them
 * synced. Rows that fail with a hard error get an error message stored so
 * the user can see what went wrong.
 */
import { getDatabase } from './database';

export interface PendingScan {
  id: number;
  block: string;
  harvester_id: string;
  bucket_id: string;
  bucket_count: number;
  date: string;
  remote_name: string;
  synced: 0 | 1;
  error: string;
  created_at: string;
}

export async function enqueueScan(payload: {
  block: string;
  harvester_id: string;
  bucket_id?: string;
  bucket_count?: number;
}): Promise<PendingScan> {
  const db = await getDatabase();
  const today = new Date().toISOString().slice(0, 10);
  const result = await db.runAsync(
    `INSERT INTO harvest_log_entries (block, harvester_id, bucket_id, bucket_count, date)
     VALUES (?, ?, ?, ?, ?)`,
    [
      payload.block,
      payload.harvester_id,
      payload.bucket_id ?? '',
      payload.bucket_count ?? 1,
      today,
    ]
  );
  const id = result.lastInsertRowId as number;
  const row = await db.getFirstAsync<PendingScan>(
    'SELECT * FROM harvest_log_entries WHERE id = ?',
    [id]
  );
  return row!;
}

export async function listPendingScans(): Promise<PendingScan[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<PendingScan>(
    `SELECT * FROM harvest_log_entries WHERE synced = 0 ORDER BY id ASC`
  );
  return rows;
}

export async function listRecentScans(limit: number = 3): Promise<PendingScan[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<PendingScan>(
    `SELECT * FROM harvest_log_entries ORDER BY id DESC LIMIT ?`,
    [limit]
  );
  return rows;
}

export async function getPendingCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM harvest_log_entries WHERE synced = 0`
  );
  return row?.n ?? 0;
}

export async function getFailedCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM harvest_log_entries WHERE synced = 0 AND error <> ''`
  );
  return row?.n ?? 0;
}

export async function markScanSynced(id: number, remoteName: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE harvest_log_entries SET synced = 1, remote_name = ?, error = '' WHERE id = ?`,
    [remoteName, id]
  );
}

export async function markScanFailed(id: number, message: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE harvest_log_entries SET error = ? WHERE id = ?`,
    [message.slice(0, 300), id]
  );
}

/**
 * Delete a queued scan. If it's already been pushed to Frappe (synced = 1),
 * also tell the server to delete the Harvest Log so an undo from the device
 * undoes the remote record too.
 */
export async function deleteScan(id: number): Promise<{ remote_name: string; was_synced: boolean }> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ remote_name: string; synced: 0 | 1 }>(
    `SELECT remote_name, synced FROM harvest_log_entries WHERE id = ?`,
    [id]
  );
  await db.runAsync(`DELETE FROM harvest_log_entries WHERE id = ?`, [id]);
  return {
    remote_name: row?.remote_name ?? '',
    was_synced: row?.synced === 1,
  };
}
