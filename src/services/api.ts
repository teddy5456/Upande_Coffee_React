import {
  getApiUrl,
  getSid,
  getCsrfToken,
  setCachedHarvesters,
  setCachedBlocks,
  setCachedDryingTables,
  setCachedBatches,
} from '../database/settings';
import { notifyNetworkError, notifyNetworkSuccess } from '../hooks/useNetworkStatus';
import {
  Harvester,
  HarvestLog,
  HarvestPickup,
  CoffeePayment,
  DryingTable,
  DryingAssignment,
  Booking,
  OutturnStatement,
  BlockSummaryRow,
  MoistureReading,
  CoffeeSeason,
  ActiveSeason,
} from '../types';

let _onAuthFailure: (() => void) | null = null;

export function registerAuthFailureHandler(fn: () => void): void {
  _onAuthFailure = fn;
}

interface LoginResponse {
  message: string;
  full_name: string;
  sid: string;
  user: string;
  csrf_token: string;
}

function extractFrappeError(body: any): string {
  if (!body || typeof body !== 'object') return '';
  const raw = body._server_messages;
  if (typeof raw === 'string' && raw.length) {
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length) {
        const first = typeof list[0] === 'string' ? JSON.parse(list[0]) : list[0];
        const msg = first?.message;
        if (typeof msg === 'string' && msg.trim()) {
          return msg.replace(/<[^>]+>/g, '').trim();
        }
      }
    } catch {}
  }
  if (typeof body.message === 'string' && body.message.trim()) return body.message;
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (typeof body.exception === 'string' && body.exception.trim()) return body.exception;
  if (typeof body.exc === 'string' && body.exc.trim()) return body.exc;
  return '';
}

async function apiCall<T>(method: string, payload: object, httpMethod: 'POST' | 'GET' = 'POST'): Promise<T> {
  let baseUrl = await getApiUrl();
  if (!baseUrl) throw new Error('Server URL not configured — go to Settings');

  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    baseUrl = `https://${baseUrl}`;
  }
  baseUrl = baseUrl.replace(/\/+$/, '');

  const url = `${baseUrl}/api/method/${method}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const [sid, csrfToken] = await Promise.all([getSid(), getCsrfToken()]);
  if (sid) headers['Cookie'] = `sid=${sid}`;
  if (csrfToken) headers['X-Frappe-CSRF-Token'] = csrfToken;

  let res: Response;
  try {
    res = await fetch(url, {
      method: httpMethod,
      headers,
      body: httpMethod === 'POST' ? JSON.stringify(payload) : undefined,
    });
    notifyNetworkSuccess();
  } catch (err) {
    notifyNetworkError();
    throw err;
  }

  const body = await res.json().catch(() => ({}));

  if (res.status === 401) {
    _onAuthFailure?.();
    throw new Error('Session expired — please log in again');
  }

  if (!res.ok) {
    throw new Error(extractFrappeError(body) || `Request failed: ${res.status}`);
  }

  return body as T;
}

const apiPost = <T,>(m: string, p: object) => apiCall<T>(m, p, 'POST');

// ── Auth ─────────────────────────────────────────────────────────────────────

export async function loginToServer(
  serverUrl: string,
  usr: string,
  pwd: string
): Promise<LoginResponse> {
  let baseUrl = serverUrl.trim().replace(/\/+$/, '');
  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    baseUrl = `https://${baseUrl}`;
  }
  const url = `${baseUrl}/api/method/login`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ usr, pwd }),
    });
  } catch (err: any) {
    throw new Error(`Cannot reach server: ${err.message}. Check the URL and your internet connection.`);
  }

  const text = await res.text();
  let body: any;
  try { body = JSON.parse(text); } catch {
    throw new Error(`Server returned invalid response (${res.status}). Check that the URL points to a valid Frappe instance.`);
  }

  if (res.status === 401 || body.http_status_code === 401) {
    throw new Error('Invalid username or password');
  }
  if (!res.ok || (body.http_status_code && body.http_status_code >= 400)) {
    const msg = body.message || body.error || body.exc || `Login failed (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  let sid = body.sid ?? '';
  if (!sid) {
    const setCookie = res.headers.get('set-cookie') ?? '';
    const match = setCookie.match(/sid=([^;]+)/);
    if (match) sid = match[1];
  }

  let csrf_token = '';
  if (sid) {
    try {
      const csrfRes = await fetch(`${baseUrl}/api/method/frappe.auth.get_csrf_token`, {
        headers: { Cookie: `sid=${sid}`, Accept: 'application/json' },
      });
      const csrfBody = await csrfRes.json().catch(() => ({}));
      csrf_token = csrfBody.message ?? '';
    } catch {}
  }

  return {
    message: body.message,
    full_name: body.full_name || '',
    user: body.user || usr,
    sid,
    csrf_token,
  };
}

export async function fetchUserRoles(): Promise<{ roles: string[] }> {
  // frappe.client.get_value works for the logged-in user document
  const res = await apiPost<{ message?: any }>('frappe.client.get_value', {
    doctype: 'User',
    filters: { name: 'frappe.session.user' },
    fieldname: ['name'],
  });
  // Use get_list on Has Role to fetch roles for the current user.
  const me = res?.message?.name ?? '';
  if (!me) return { roles: [] };
  const rolesRes = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Has Role',
    filters: [['parent', '=', me]],
    fields: ['role'],
    limit_page_length: 500,
  });
  const rows = Array.isArray(rolesRes.message) ? rolesRes.message : [];
  return { roles: rows.map((r: any) => String(r.role ?? '')).filter(Boolean) };
}

// ── Lookup data (cached) ─────────────────────────────────────────────────────

export async function fetchHarvesters(): Promise<Harvester[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvester',
    fields: ['name', 'harvester_id', 'employee', 'employee_id', 'national_id'],
    order_by: 'harvester_id asc',
    limit_page_length: 5000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const harvesters: Harvester[] = rows.map((r: any) => ({
    name: String(r.name ?? ''),
    harvester_id: String(r.harvester_id ?? r.name ?? ''),
    employee: r.employee ? String(r.employee) : undefined,
    employee_id: r.employee_id ? String(r.employee_id) : undefined,
    national_id: r.national_id ? String(r.national_id) : undefined,
  }));
  setCachedHarvesters(harvesters).catch(() => {});
  return harvesters;
}

export async function fetchBlocks(): Promise<{ name: string; warehouse_name: string }[]> {
  // Blocks are stored as Warehouse records — coffee blocks are typically under
  // a parent "Coffee Blocks" group; we fall back to all leaf warehouses if not.
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Warehouse',
    fields: ['name', 'warehouse_name', 'is_group', 'parent_warehouse'],
    filters: [['is_group', '=', 0]],
    order_by: 'warehouse_name asc',
    limit_page_length: 2000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const blocks = rows.map((r: any) => ({
    name: String(r.name ?? ''),
    warehouse_name: String(r.warehouse_name ?? r.name ?? ''),
  }));
  setCachedBlocks(blocks).catch(() => {});
  return blocks;
}

export async function fetchDryingTables(): Promise<DryingTable[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Drying Table',
    fields: ['name', 'table_id', 'status', 'current_batch', 'current_coffee_type', 'current_debes', 'date_loaded'],
    order_by: 'table_id asc',
    limit_page_length: 500,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const tables: DryingTable[] = rows.map((r: any) => ({
    name: String(r.name ?? ''),
    table_id: String(r.table_id ?? r.name ?? ''),
    status: String(r.status ?? 'Available'),
    current_batch: r.current_batch ? String(r.current_batch) : undefined,
    current_coffee_type: r.current_coffee_type ? String(r.current_coffee_type) : undefined,
    current_debes: r.current_debes != null ? Number(r.current_debes) : undefined,
    date_loaded: r.date_loaded ? String(r.date_loaded) : undefined,
  }));
  setCachedDryingTables(tables).catch(() => {});
  return tables;
}

export async function fetchBatches(limit: number = 200): Promise<{ name: string; item: string }[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Batch',
    fields: ['name', 'item'],
    order_by: 'creation desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const batches = rows.map((r: any) => ({
    name: String(r.name ?? ''),
    item: String(r.item ?? ''),
  }));
  setCachedBatches(batches).catch(() => {});
  return batches;
}

// ── Harvest Log ──────────────────────────────────────────────────────────────

/**
 * Parse a scanned QR string into a harvester_id.
 * Mirrors the ERP "Continuous Scan & Auto Save" client script: payloads may
 * be raw IDs or JSON `{"harvester_id": "H-042", ...}`.
 */
export function parseHarvesterQr(scanned: string): string {
  if (!scanned) return '';
  const raw = scanned.trim();
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.harvester_id) {
      return String(parsed.harvester_id).trim();
    }
  } catch {
    // not JSON — treat as raw harvester id
  }
  return raw;
}

/**
 * Parse a scanned QR — harvester ID and (optionally) the bucket ID.
 *
 * Supported payload shapes:
 *   - Plain string `H-042` → harvester only
 *   - Plain string `B-1234` → bucket only (the screen handles pair-mode)
 *   - JSON `{"harvester_id": "H-042"}` → harvester only
 *   - JSON `{"bucket_id": "B-1234"}` → bucket only
 *   - JSON `{"harvester_id": "H-042", "bucket_id": "B-1234"}` → both at once
 *
 * We detect "looks like a bucket" by a `B-` / `BUCKET-` / `BKT-` prefix on
 * raw strings — the harvester QRs at Endebess are numeric/sequential, so this
 * is unambiguous.
 */
export function parseScanPayload(scanned: string): { harvester_id?: string; bucket_id?: string } {
  if (!scanned) return {};
  const raw = scanned.trim();
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const out: { harvester_id?: string; bucket_id?: string } = {};
      if (parsed.harvester_id) out.harvester_id = String(parsed.harvester_id).trim();
      if (parsed.bucket_id) out.bucket_id = String(parsed.bucket_id).trim();
      if (out.harvester_id || out.bucket_id) return out;
    }
  } catch {
    // not JSON
  }
  // Raw string — distinguish bucket vs harvester by prefix.
  if (/^(B|BKT|BUCKET)[-_]/i.test(raw)) return { bucket_id: raw };
  return { harvester_id: raw };
}

/**
 * Ensure a Harvester record exists for the given ID. Idempotent — safe to
 * call before every Harvest Log insert. New harvesters are created with only
 * harvester_id populated; an HR clerk attaches an Employee record later.
 */
export async function ensureHarvester(harvesterId: string): Promise<void> {
  const id = harvesterId.trim();
  if (!id) throw new Error('Empty harvester ID');

  const exists = await apiPost<{ message?: { name?: string } }>(
    'frappe.client.get_value',
    { doctype: 'Harvester', filters: { harvester_id: id }, fieldname: ['name'] }
  );
  if (exists?.message?.name) return;

  await apiPost('frappe.client.insert', {
    doc: { doctype: 'Harvester', harvester_id: id, employee: '' },
  }).catch((e) => {
    // Race: another scan may have created the harvester between our check and
    // insert. Swallow duplicate-key errors so the scan still proceeds.
    if (!String(e?.message ?? '').toLowerCase().includes('duplicate')) throw e;
  });
}

export async function createHarvestLog(payload: {
  block: string;
  harvester_id: string;
  bucket_count: number;
  bucket_id?: string;
  date?: string;
}): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: {
      doctype: 'Harvest Log',
      block: payload.block,
      harvester_id: payload.harvester_id,
      bucket_count: payload.bucket_count,
      ...(payload.bucket_id && { bucket_id: payload.bucket_id }),
      ...(payload.date && { date: payload.date }),
    },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function deleteHarvestLog(name: string): Promise<void> {
  await apiPost('frappe.client.delete', {
    doctype: 'Harvest Log',
    name,
  });
}

/**
 * One-shot scan handler: parse QR → ensure harvester → create log.
 * Returns the resolved harvester ID so the UI can display confirmation.
 * Pair-mode (separate harvester + bucket scans) is handled in HarvestScreen.
 */
export async function logScannedHarvest(
  scannedQr: string,
  block: string,
  bucketId?: string
): Promise<{ harvester_id: string; bucket_id?: string; log_name: string }> {
  const { harvester_id, bucket_id: qrBucket } = parseScanPayload(scannedQr);
  if (!harvester_id) throw new Error('Invalid QR — no harvester ID found');
  if (!block) throw new Error('Pick a block before scanning');

  const bucket_id = qrBucket ?? bucketId;
  await ensureHarvester(harvester_id);
  const { name } = await createHarvestLog({
    block,
    harvester_id,
    bucket_count: 1,
    bucket_id,
  });
  return { harvester_id, bucket_id, log_name: name };
}

/**
 * Today's unpicked Harvest Logs for a block, oldest first (for FIFO picking).
 * Mirrors the per-block bucket-count check in the desktop Pickup form.
 */
export async function getAvailableBucketsForBlock(
  block: string
): Promise<{ available_buckets: number; logs: { name: string; bucket_count: number }[] }> {
  const today = new Date().toISOString().slice(0, 10);
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvest Log',
    fields: ['name', 'bucket_count'],
    filters: [
      ['block', '=', block],
      ['picked_up', '=', 0],
      ['date', '>=', today],
    ],
    order_by: 'creation asc',
    limit_page_length: 1000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const available = rows.reduce((s: number, r: any) => s + Number(r.bucket_count ?? 0), 0);
  return {
    available_buckets: available,
    logs: rows.map((r: any) => ({ name: String(r.name), bucket_count: Number(r.bucket_count ?? 0) })),
  };
}

/**
 * Per-block summary of how many buckets are available for pickup today.
 * The Pickup screen uses this to filter the block dropdown down to only the
 * blocks that have something to collect.
 */
export async function getBlocksWithAvailableBuckets(): Promise<
  { block: string; available_buckets: number }[]
> {
  const today = new Date().toISOString().slice(0, 10);
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvest Log',
    fields: ['block', 'bucket_count'],
    filters: [
      ['picked_up', '=', 0],
      ['date', '>=', today],
    ],
    limit_page_length: 5000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const tally = new Map<string, number>();
  for (const r of rows) {
    const b = String(r.block ?? '');
    if (!b) continue;
    tally.set(b, (tally.get(b) ?? 0) + Number(r.bucket_count ?? 0));
  }
  return Array.from(tally.entries())
    .filter(([_, v]) => v > 0)
    .map(([block, available_buckets]) => ({ block, available_buckets }))
    .sort((a, b) => b.available_buckets - a.available_buckets);
}

/**
 * Mark logs as picked_up after a Harvest Pickup is saved (FIFO).
 * Mirrors the desktop `mark_buckets_as_picked` after_save logic.
 */
export async function markLogsPicked(logNames: string[]): Promise<void> {
  // Run in parallel — each row is a tiny set_value call.
  await Promise.all(
    logNames.map((name) =>
      apiPost('frappe.client.set_value', {
        doctype: 'Harvest Log',
        name,
        fieldname: { picked_up: 1 },
      })
    )
  );
}

export async function listHarvestLogs(
  fromDate: string,
  toDate: string,
  filters?: { block?: string; harvester_id?: string }
): Promise<HarvestLog[]> {
  const f: any[] = [
    ['date', '>=', fromDate],
    ['date', '<=', toDate],
  ];
  if (filters?.block) f.push(['block', '=', filters.block]);
  if (filters?.harvester_id) f.push(['harvester_id', '=', filters.harvester_id]);

  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvest Log',
    fields: ['name', 'block', 'date', 'harvester_id', 'bucket_count', 'picked_up', 'paid', 'national_id', 'employee_id'],
    filters: f,
    order_by: 'date desc, modified desc',
    limit_page_length: 1000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    block: String(r.block ?? ''),
    date: String(r.date ?? ''),
    harvester_id: String(r.harvester_id ?? ''),
    bucket_count: Number(r.bucket_count ?? 0),
    picked_up: (r.picked_up ? 1 : 0) as 0 | 1,
    paid: (r.paid ? 1 : 0) as 0 | 1,
    national_id: r.national_id ?? '',
    employee_id: r.employee_id ?? '',
  }));
}

// ── Harvest Pickup ───────────────────────────────────────────────────────────

export async function createHarvestPickup(payload: {
  date: string;
  tractor?: string;
  status: 'Pending Weighbridge' | 'Weighed';
  block_pickups: { block: string; bucket_count: number; weight_kg: number }[];
}): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: {
      doctype: 'Harvest Pickup',
      date: payload.date,
      ...(payload.tractor && { tractor: payload.tractor }),
      status: payload.status,
      block_pickups: payload.block_pickups,
    },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function submitHarvestPickup(name: string): Promise<void> {
  await apiPost('frappe.client.submit', {
    doc: { doctype: 'Harvest Pickup', name },
  });
}

export async function listHarvestPickups(limit: number = 30): Promise<HarvestPickup[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvest Pickup',
    fields: ['name', 'date', 'tractor', 'status', 'total_buckets', 'total_weight_kg', 'moved_stock', 'docstatus'],
    order_by: 'date desc, modified desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    date: String(r.date ?? ''),
    tractor: r.tractor ? String(r.tractor) : undefined,
    status: String(r.status ?? ''),
    total_buckets: Number(r.total_buckets ?? 0),
    total_weight_kg: Number(r.total_weight_kg ?? 0),
    moved_stock: (r.moved_stock ? 1 : 0) as 0 | 1,
    block_pickups: [],
  }));
}

export async function updatePickupWeights(
  name: string,
  rows: { block: string; weight_kg: number }[]
): Promise<void> {
  // frappe.client.set_value only handles scalar fields, so for the child-table
  // edit we fetch the full doc, mutate it, and round-trip through .save which
  // re-runs validation and persists the table.
  const doc = await apiPost<{ message?: any }>('frappe.client.get', {
    doctype: 'Harvest Pickup',
    name,
  });
  const m = doc.message;
  if (!m) throw new Error('Pickup not found');

  const updated = {
    ...m,
    status: 'Weighed',
    block_pickups: (m.block_pickups || []).map((r: any) => {
      const upd = rows.find((x) => x.block === r.block);
      return upd ? { ...r, weight_kg: upd.weight_kg } : r;
    }),
  };

  await apiPost('frappe.client.save', { doc: updated });
}

// ── Daily Moisture ───────────────────────────────────────────────────────────

export async function createMoistureReading(payload: MoistureReading): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: { doctype: 'Daily Moisture Reading', ...payload },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function listMoistureReadings(
  fromDate: string,
  toDate: string
): Promise<MoistureReading[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Daily Moisture Reading',
    fields: ['name', 'drying_table', 'batch', 'reading_date', 'moisture_percentage', 'debes', 'notes'],
    filters: [
      ['reading_date', '>=', fromDate],
      ['reading_date', '<=', toDate],
    ],
    order_by: 'reading_date desc, modified desc',
    limit_page_length: 500,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    drying_table: String(r.drying_table ?? ''),
    batch: String(r.batch ?? ''),
    reading_date: String(r.reading_date ?? ''),
    moisture_percentage: Number(r.moisture_percentage ?? 0),
    debes: r.debes != null ? Number(r.debes) : undefined,
    notes: r.notes ?? '',
  }));
}

// ── Drying Assignment ────────────────────────────────────────────────────────

export async function listDryingAssignments(limit: number = 50): Promise<DryingAssignment[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Drying Assignment',
    fields: [
      'name', 'batch', 'batch_qty', 'start_date', 'end_date',
      'drying_status', 'total_debes', 'total_initial_weight_kg',
      'total_final_weight_kg', 'yield_percentage', 'removal_mode',
    ],
    order_by: 'start_date desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    batch: String(r.batch ?? ''),
    batch_qty: r.batch_qty != null ? Number(r.batch_qty) : undefined,
    start_date: String(r.start_date ?? ''),
    end_date: r.end_date ? String(r.end_date) : undefined,
    drying_status: String(r.drying_status ?? 'In Progress'),
    total_debes: r.total_debes != null ? Number(r.total_debes) : undefined,
    total_initial_weight_kg: r.total_initial_weight_kg != null ? Number(r.total_initial_weight_kg) : undefined,
    total_final_weight_kg: r.total_final_weight_kg != null ? Number(r.total_final_weight_kg) : undefined,
    yield_percentage: r.yield_percentage != null ? Number(r.yield_percentage) : undefined,
    removal_mode: r.removal_mode ? String(r.removal_mode) : undefined,
  }));
}

// ── Booking ──────────────────────────────────────────────────────────────────

export async function createBooking(payload: {
  outturn_number: string;
  grower: string;
  is_internal?: 0 | 1;
  parchment_type: string;
  booking_date: string;
  expected_delivery_date?: string;
  cafe?: 0 | 1;
  ra?: 0 | 1;
}): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: { doctype: 'Booking', ...payload, status: 'Draft' },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function listBookings(limit: number = 50): Promise<Booking[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Booking',
    fields: [
      'name', 'outturn_number', 'grower', 'grower_code', 'is_internal',
      'parchment_type', 'booking_date', 'expected_delivery_date',
      'status', 'cafe', 'ra', 'no_of_bags', 'bag_weight', 'moisture_',
      'gross_weight', 'net_weight',
    ],
    order_by: 'booking_date desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    outturn_number: String(r.outturn_number ?? ''),
    grower: String(r.grower ?? ''),
    grower_code: r.grower_code ?? '',
    is_internal: (r.is_internal ? 1 : 0) as 0 | 1,
    parchment_type: String(r.parchment_type ?? ''),
    booking_date: String(r.booking_date ?? ''),
    expected_delivery_date: r.expected_delivery_date ?? '',
    status: String(r.status ?? 'Draft'),
    cafe: (r.cafe ? 1 : 0) as 0 | 1,
    ra: (r.ra ? 1 : 0) as 0 | 1,
    no_of_bags: r.no_of_bags != null ? Number(r.no_of_bags) : undefined,
    bag_weight: r.bag_weight != null ? Number(r.bag_weight) : undefined,
    moisture_: r.moisture_ != null ? Number(r.moisture_) : undefined,
    gross_weight: r.gross_weight != null ? Number(r.gross_weight) : undefined,
    net_weight: r.net_weight != null ? Number(r.net_weight) : undefined,
  }));
}

export async function listCustomers(query: string = '', limit: number = 50): Promise<{ name: string; customer_name: string }[]> {
  const filters: any[] = query ? [['customer_name', 'like', `%${query}%`]] : [];
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Customer',
    fields: ['name', 'customer_name'],
    filters,
    order_by: 'customer_name asc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({ name: String(r.name), customer_name: String(r.customer_name ?? r.name) }));
}

// ── Outturn Statement ────────────────────────────────────────────────────────

export async function listOutturnStatements(limit: number = 30): Promise<OutturnStatement[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Outturn Statement',
    fields: ['name', 'outturn_type', 'outturn_number', 'grower', 'parchment_weight', 'output_weight', 'milling_loss'],
    order_by: 'modified desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    outturn_type: String(r.outturn_type ?? 'Normal') as 'Normal' | 'Super Outturn',
    outturn_number: r.outturn_number ?? '',
    grower: r.grower ?? '',
    parchment_weight: r.parchment_weight != null ? Number(r.parchment_weight) : undefined,
    output_weight: Number(r.output_weight ?? 0),
    milling_loss: r.milling_loss != null ? Number(r.milling_loss) : undefined,
  }));
}

// ── Coffee Payment ───────────────────────────────────────────────────────────

export async function createCoffeePayment(payload: {
  date: string;
  harvester_id: string;
  total_buckets: number;
  rate: number;
  remark?: string;
}): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: {
      doctype: 'Coffee Payment',
      ...payload,
      total_payment: payload.total_buckets * payload.rate,
    },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function submitCoffeePayment(name: string): Promise<void> {
  await apiPost('frappe.client.submit', {
    doc: { doctype: 'Coffee Payment', name },
  });
}

export async function listCoffeePayments(limit: number = 50): Promise<CoffeePayment[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Coffee Payment',
    fields: ['name', 'date', 'harvester_id', 'total_buckets', 'rate', 'total_payment', 'remark'],
    order_by: 'date desc, modified desc',
    limit_page_length: limit,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    date: String(r.date ?? ''),
    harvester_id: String(r.harvester_id ?? ''),
    total_buckets: Number(r.total_buckets ?? 0),
    rate: Number(r.rate ?? 0),
    total_payment: Number(r.total_payment ?? 0),
    remark: r.remark ?? '',
  }));
}

export async function getUnpaidBucketsForHarvester(
  harvesterId: string
): Promise<{ buckets: number; logs: string[] }> {
  // Find Harvest Logs that have been picked up but not paid.
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Harvest Log',
    fields: ['name', 'bucket_count'],
    filters: [
      ['harvester_id', '=', harvesterId],
      ['picked_up', '=', 1],
      ['paid', '=', 0],
    ],
    limit_page_length: 1000,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  const buckets = rows.reduce((s, r: any) => s + Number(r.bucket_count ?? 0), 0);
  return { buckets, logs: rows.map((r: any) => String(r.name)) };
}

// ── Reports ──────────────────────────────────────────────────────────────────

export async function getBlockSummary(
  start_date: string,
  end_date: string
): Promise<BlockSummaryRow[]> {
  const res = await apiPost<{ message?: any[] }>(
    'coffee_harvest.coffee_harvest.dashboard_api.get_harvest_block_summary',
    { start_date, end_date }
  );
  return Array.isArray(res?.message) ? (res.message as BlockSummaryRow[]) : [];
}

export async function runFrappeReport(reportName: string, filters: object = {}): Promise<{ columns: any[]; result: any[] }> {
  const res = await apiPost<{ message?: any }>(
    'frappe.desk.query_report.run',
    { report_name: reportName, filters }
  );
  const m = res?.message ?? {};
  return { columns: m.columns ?? [], result: m.result ?? [] };
}

// ── Coffee Season ────────────────────────────────────────────────────────────

export async function getActiveSeason(): Promise<ActiveSeason | null> {
  // The cloud Kaitet instance can't run Python module endpoints (custom
  // doctype, no app code), so both instances expose the active-season helper
  // as a Server Script API under the same short name. See the
  // 'Get Active Coffee Season' server scripts on kaitet.local and the cloud.
  const res = await apiPost<{ message?: any }>('get_active_coffee_season', {});
  const m = res?.message;
  if (!m || !m.name) return null;
  return {
    name: String(m.name),
    season_name: String(m.season_name ?? m.name),
    start_date: String(m.start_date ?? ''),
    end_date: String(m.end_date ?? ''),
    default_bucket_rate: m.default_bucket_rate != null ? Number(m.default_bucket_rate) : undefined,
    target_cherry_kg: m.target_cherry_kg != null ? Number(m.target_cherry_kg) : undefined,
    cafe_certified: (m.cafe_certified ? 1 : 0) as 0 | 1,
    ra_certified: (m.ra_certified ? 1 : 0) as 0 | 1,
    notes: m.notes ?? '',
  };
}

export async function listCoffeeSeasons(): Promise<CoffeeSeason[]> {
  const res = await apiPost<{ message?: any[] }>('frappe.client.get_list', {
    doctype: 'Coffee Season',
    fields: [
      'name',
      'season_name',
      'is_active',
      'start_date',
      'end_date',
      'default_bucket_rate',
      'target_cherry_kg',
      'cafe_certified',
      'ra_certified',
      'notes',
    ],
    order_by: 'start_date desc',
    limit_page_length: 50,
  });
  const rows = Array.isArray(res.message) ? res.message : [];
  return rows.map((r: any) => ({
    name: String(r.name ?? ''),
    season_name: String(r.season_name ?? r.name ?? ''),
    is_active: (r.is_active ? 1 : 0) as 0 | 1,
    start_date: String(r.start_date ?? ''),
    end_date: String(r.end_date ?? ''),
    default_bucket_rate: r.default_bucket_rate != null ? Number(r.default_bucket_rate) : undefined,
    target_cherry_kg: r.target_cherry_kg != null ? Number(r.target_cherry_kg) : undefined,
    cafe_certified: (r.cafe_certified ? 1 : 0) as 0 | 1,
    ra_certified: (r.ra_certified ? 1 : 0) as 0 | 1,
    notes: r.notes ?? '',
  }));
}

export async function createCoffeeSeason(payload: Omit<CoffeeSeason, 'name'>): Promise<{ name: string }> {
  const res = await apiPost<{ message?: any }>('frappe.client.insert', {
    doc: { doctype: 'Coffee Season', ...payload },
  });
  return { name: String(res?.message?.name ?? '') };
}

export async function updateCoffeeSeason(name: string, patch: Partial<CoffeeSeason>): Promise<void> {
  await apiPost('frappe.client.set_value', {
    doctype: 'Coffee Season',
    name,
    fieldname: patch,
  });
}

export async function setSeasonActive(name: string): Promise<void> {
  // The Python validate() handler deactivates the other seasons, so all we
  // need to do is flip the chosen one to active.
  await updateCoffeeSeason(name, { is_active: 1 });
}
