/**
 * Background sync: pushes queued Harvest Log scans up to Frappe.
 *
 * Always runs against the device's *local* queue (SQLite). Called by:
 *   - HarvestScreen, immediately after enqueueing a new scan
 *   - AppContext, on every reconnect
 *   - A manual "Retry sync" button in Settings
 *
 * Failures don't block the queue — each row gets an `error` string and we
 * keep trying. A row stays in the queue until either it syncs or the user
 * deletes it via the undo flow.
 */
import {
  listPendingScans,
  markScanSynced,
  markScanFailed,
} from '../database/harvest_queue';
import { createHarvestLog, ensureHarvester } from './api';

export interface HarvestSyncResult {
  attempted: number;
  synced: number;
  failed: number;
}

let _running = false;

export async function syncPendingHarvestScans(
  onProgress?: (done: number, total: number) => void
): Promise<HarvestSyncResult> {
  if (_running) return { attempted: 0, synced: 0, failed: 0 };
  _running = true;

  const result: HarvestSyncResult = { attempted: 0, synced: 0, failed: 0 };
  try {
    const queue = await listPendingScans();
    result.attempted = queue.length;
    let done = 0;

    for (const row of queue) {
      try {
        await ensureHarvester(row.harvester_id);
        const { name } = await createHarvestLog({
          block: row.block,
          harvester_id: row.harvester_id,
          bucket_count: row.bucket_count,
          bucket_id: row.bucket_id || undefined,
          date: row.date,
        });
        await markScanSynced(row.id, name);
        result.synced++;
      } catch (e: any) {
        const msg = e?.message ?? 'Sync failed';
        await markScanFailed(row.id, msg);
        result.failed++;
      } finally {
        done++;
        onProgress?.(done, queue.length);
      }
    }
  } finally {
    _running = false;
  }
  return result;
}
