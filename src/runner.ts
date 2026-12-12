import { adapterById } from './adapters';
import { discoverProjects } from './detect';
import { universalScan } from './scanners';
import type { FolderResult, Mode, OutdatedItem, UniversalChoice, VulnItem } from './types';
import { SEVERITY_ORDER } from './types';
import { errMsg, relProject } from './util';

export interface ScanOptions {
  mode: Mode;
  depth: number;
  universal: UniversalChoice;
  onProgress: (message: string) => void;
}

const BUMP_RANK = { major: 0, minor: 1, patch: 2, unknown: 3 } as const;

function keysOf(v: VulnItem): string[] {
  return [v.id, ...v.aliases].map((id) => `${v.project}|${v.name.toLowerCase()}|${id.toUpperCase()}`);
}

/** Merge lists, dropping entries that another tool already reported (same package + id/alias). */
function mergeVulns(lists: VulnItem[][]): VulnItem[] {
  const seen = new Set<string>();
  const out: VulnItem[] = [];
  for (const list of lists) {
    const batch: VulnItem[] = [];
    for (const v of list) {
      if (keysOf(v).some((k) => seen.has(k))) continue;
      batch.push(v);
    }
    // register after the batch so duplicates inside one tool's output are kept as-is
    for (const v of batch) for (const k of keysOf(v)) seen.add(k);
    out.push(...batch);
  }
  return out;
}

export async function scanFolder(root: string, o: ScanOptions): Promise<FolderResult> {
  const result: FolderResult = { root, projects: [], outdated: [], vulns: [], unscanned: [], notes: [] };
  const wantUpdates = o.mode !== 'vulns';
  const wantVulns = o.mode !== 'updates';

  o.onProgress('looking for projects');
  const projects = await discoverProjects(root, o.depth);
  result.projects = projects.map((p) => ({ dir: relProject(root, p.dir), ecosystem: p.ecosystem }));
  if (!projects.length) result.notes.push(`no supported projects found (searched ${o.depth} levels deep)`);

  const outdated: OutdatedItem[] = [];
  const nativeVulns: VulnItem[] = [];
  const nativeCovered = new Map<string, boolean>();

  for (const pr of projects) {
    const adapter = adapterById[pr.ecosystem];
    const project = relProject(root, pr.dir);
    const tag = `${project} [${adapter.id}]`;

    if (wantUpdates && adapter.updates) {
      o.onProgress(`${tag} - checking updates`);
      try {
        const r = await adapter.updates(pr.dir);
        outdated.push(...r.items.map((i) => ({ ...i, project, ecosystem: adapter.id })));
        result.notes.push(...r.notes.map((n) => `${tag}: ${n}`));
      } catch (e) {
        result.notes.push(`${tag}: update check crashed: ${errMsg(e)}`);
      }
    }
    if (wantVulns) nativeCovered.set(tag, false);
    if (wantVulns && adapter.vulns) {
      o.onProgress(`${tag} - checking vulnerabilities`);
      try {
        const r = await adapter.vulns(pr.dir);
        nativeVulns.push(...r.items.map((i) => ({ ...i, project, ecosystem: adapter.id })));
        result.notes.push(...r.notes.map((n) => `${tag}: ${n}`));
        nativeCovered.set(tag, !r.skipped);
      } catch (e) {
        result.notes.push(`${tag}: vulnerability check crashed: ${errMsg(e)}`);
      }
    }
  }

  let universal: VulnItem[] = [];
  let universalRan = false;
  if (wantVulns && projects.length && o.universal !== 'none') {
    o.onProgress('running OSV-Scanner / Trivy over the whole folder');
    try {
      const u = await universalScan(root, o.universal);
      universal = u.items;
      universalRan = u.used.length > 0;
      result.notes.push(...u.notes.map((n) => `scanner: ${n}`));
    } catch (e) {
      result.notes.push(`scanner crashed: ${errMsg(e)}`);
    }
  }

  if (wantVulns && !universalRan) {
    result.unscanned = [...nativeCovered.entries()].filter(([, ok]) => !ok).map(([tag]) => tag);
  }

  result.outdated = outdated.sort(
    (a, b) =>
      BUMP_RANK[a.bump] - BUMP_RANK[b.bump] || a.project.localeCompare(b.project) || a.name.localeCompare(b.name),
  );
  result.vulns = mergeVulns([nativeVulns, universal]).sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      a.project.localeCompare(b.project) ||
      a.name.localeCompare(b.name),
  );
  return result;
}
