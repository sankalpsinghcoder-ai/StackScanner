export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unknown';
export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'unknown'];

export type Mode = 'updates' | 'vulns' | 'both';
export type BumpType = 'major' | 'minor' | 'patch' | 'unknown';
export type EcosystemId = 'npm' | 'pip' | 'go' | 'cargo' | 'composer';

export interface OutdatedItem {
  /** project directory relative to the scanned root ('.' = root itself) */
  project: string;
  ecosystem: string;
  name: string;
  current: string;
  latest: string;
  bump: BumpType;
}

export interface VulnItem {
  project: string;
  ecosystem: string;
  name: string;
  version: string;
  id: string;
  aliases: string[];
  severity: Severity;
  title: string;
  fixedIn: string;
  /** which tool reported it, e.g. "npm audit", "osv-scanner" */
  source: string;
}

export type OutdatedRow = Omit<OutdatedItem, 'project' | 'ecosystem'>;
export type VulnRow = Omit<VulnItem, 'project' | 'ecosystem'>;

export interface AdapterResult<T> {
  items: T[];
  notes: string[];
  /** the check could not run (tool missing, no lockfile, tool error) - results are incomplete */
  skipped?: boolean;
}

export interface Adapter {
  id: EcosystemId;
  label: string;
  /** receives the file names inside a directory */
  detect(files: string[]): boolean;
  updates?(dir: string): Promise<AdapterResult<OutdatedRow>>;
  vulns?(dir: string): Promise<AdapterResult<VulnRow>>;
}

export interface FolderResult {
  root: string;
  projects: { dir: string; ecosystem: EcosystemId }[];
  outdated: OutdatedItem[];
  vulns: VulnItem[];
  /** projects whose vulnerability check did not run (shown as a warning, never as "clean") */
  unscanned: string[];
  notes: string[];
}

export type UniversalChoice = 'auto' | 'osv' | 'trivy' | 'both' | 'none';
