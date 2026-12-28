export const LAUNCH_AGENT_LABEL: string;

export interface SaleEvent {
  id?: string;
  project_name?: string;
  product_name?: string;
  display_type?: string;
  price_usd?: number;
  price_local?: number | null;
  currency?: string | null;
  country_code?: string | null;
  store?: string | null;
  received_at_ms?: number;
}

export interface SaleNotification {
  title: string;
  subtitle: string;
  body: string;
}

export function resolveApiEndpoint(envUrl?: string, configUrl?: string | null): string;
export function countryCodeToFlag(code?: string | null): string;
export function formatStore(store?: string | null): string;
export function formatUsd(amount: number): string;
export function formatKindLabel(displayType?: string): string;
export function selectFreshSales<T extends { id?: string }>(items: T[], seenIds: string[]): T[];
export function formatSaleNotification(
  sales: SaleEvent[],
  dashboardHost?: string,
): SaleNotification | null;
export function buildLaunchAgentPlist(opts: {
  nodePath: string;
  scriptPath: string;
  apiUrl: string;
  intervalSec?: number;
  logPath?: string;
}): string;
