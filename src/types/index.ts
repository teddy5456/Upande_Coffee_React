// ── Core Coffee Harvest entities ─────────────────────────────────────────────

export interface Harvester {
  name: string;
  harvester_id: string;
  employee?: string;
  employee_id?: string;
  national_id?: string;
}

export interface HarvestLog {
  name: string;
  block: string;
  date: string;
  harvester_id: string;
  bucket_count: number;
  picked_up: 0 | 1;
  paid: 0 | 1;
  national_id?: string;
  employee_id?: string;
}

export interface BlockBuckets {
  block: string;
  available_buckets: number;
  total_buckets: number;
  weight_kg: number;
}

export interface HarvestPickup {
  name: string;
  date: string;
  tractor?: string;
  status: 'Pending Weighbridge' | 'Weighed' | 'Cancelled' | string;
  total_buckets: number;
  total_weight_kg: number;
  moved_stock: 0 | 1;
  stock_entry?: string;
  block_pickups: HarvestPickupRow[];
}

export interface HarvestPickupRow {
  block: string;
  available_buckets?: number;
  bucket_count: number;
  weight_kg: number;
  picked_log_ids?: string;
}

export interface CoffeePayment {
  name: string;
  date: string;
  harvester_id: string;
  total_buckets: number;
  rate: number;
  total_payment: number;
  remark?: string;
}

export interface DryingTable {
  name: string;
  table_id: string;
  status: 'Available' | 'Occupied' | 'Under Maintenance' | string;
  current_batch?: string;
  current_coffee_type?: string;
  current_debes?: number;
  date_loaded?: string;
}

export interface MoistureReading {
  name?: string;
  drying_table: string;
  batch: string;
  reading_date: string;
  moisture_percentage: number;
  read_by?: string;
  debes?: number;
  notes?: string;
}

export interface DryingAssignment {
  name: string;
  batch: string;
  batch_qty?: number;
  start_date: string;
  end_date?: string;
  drying_status: 'In Progress' | 'Completed' | string;
  total_debes?: number;
  total_initial_weight_kg?: number;
  total_final_weight_kg?: number;
  yield_percentage?: number;
  removal_mode?: 'Full Batch' | 'Per Table' | 'Per Coffee Type' | string;
}

export interface Booking {
  name: string;
  outturn_number: string;
  grower: string;
  grower_code?: string;
  is_internal: 0 | 1;
  parchment_type: string;
  booking_date: string;
  expected_delivery_date?: string;
  status: 'Draft' | 'Booked' | 'Transferred' | 'Milling' | 'Completed' | string;
  cafe?: 0 | 1;
  ra?: 0 | 1;
  no_of_bags?: number;
  bag_weight?: number;
  moisture_?: number;
  gross_weight?: number;
  net_weight?: number;
  source_bin?: string;
  current_bin_stock?: number;
  transfer_date?: string;
  transfer_stock_entry?: string;
}

export interface OutturnStatement {
  name: string;
  outturn_type: 'Normal' | 'Super Outturn';
  outturn_number?: string;
  grower?: string;
  parchment_weight?: number;
  output_weight: number;
  milling_loss?: number;
  comments?: string;
}

export interface BlockSummaryRow {
  block: string;
  harvest_days: number;
  total_buckets: number;
  total_cherry_kg: number;
  estimated_cost: number;
  cost_per_kg: number;
}

export interface DashboardStats {
  today_buckets: number;
  today_kg: number;
  pending_pickups: number;
  drying_in_progress: number;
  open_bookings: number;
  unpaid_logs: number;
}

export type SyncStatus = 'pending' | 'syncing' | 'failed' | 'synced';

// ── Coffee Season ────────────────────────────────────────────────────────────

export interface CoffeeSeason {
  name: string;
  season_name: string;
  is_active: 0 | 1;
  start_date: string;
  end_date: string;
  default_bucket_rate?: number;
  target_cherry_kg?: number;
  cafe_certified?: 0 | 1;
  ra_certified?: 0 | 1;
  notes?: string;
}

export interface ActiveSeason {
  name: string;
  season_name: string;
  start_date: string;
  end_date: string;
  default_bucket_rate?: number;
  target_cherry_kg?: number;
  cafe_certified?: 0 | 1;
  ra_certified?: 0 | 1;
  notes?: string;
}
