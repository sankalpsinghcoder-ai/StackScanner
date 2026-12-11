import path from 'node:path';
import type { BumpType, Severity } from './types';

/** Parse JSON, tolerating warning text printed before the JSON by some tools. */
export function safeJson<T = any>(text: string): T | undefined {
  const t = text.trim();
  if (!t) return undefined;
  try {
    return JSON.parse(t) as T;
  } catch {
    const i = t.search(/[[{]/);
    if (i > 0) {
      try {
        return JSON.parse(t.slice(i)) as T;
      } catch {
        /* fall through */
      }
    }
    return undefined;
  }
}

/** Parse several JSON objects printed one after another (go list -json, govulncheck...). */
export function jsonStream(text: string): any[] {
  const out: any[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"' && depth > 0) {
      inStr = true;
    } else if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          out.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
          /* ignore broken chunk */
        }
        start = -1;
      }
    }
  }
  return out;
}

function nums(v: string): number[] {
  const m = /^\D*(\d+(?:\.\d+)*)/.exec(v);
  return m ? m[1].split('.').map(Number) : [];
}

export function cmpVersions(a: string, b: string): number {
  const x = nums(a);
  const y = nums(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function bumpType(current: string, latest: string): BumpType {
  const x = nums(current);
  const y = nums(latest);
  if (!x.length || !y.length) return 'unknown';
  if ((y[0] ?? 0) !== (x[0] ?? 0)) return 'major';
  if ((y[1] ?? 0) !== (x[1] ?? 0)) return 'minor';
  if ((y[2] ?? 0) !== (x[2] ?? 0)) return 'patch';
  return 'unknown';
}

export function sevFromString(s: unknown): Severity {
  const v = String(s ?? '').toLowerCase();
  if (v === 'critical') return 'critical';
  if (v === 'high') return 'high';
  if (v === 'moderate' || v === 'medium') return 'medium';
  if (v === 'low') return 'low';
  return 'unknown';
}

export function sevFromCvss(score: unknown): Severity {
  const n = typeof score === 'number' ? score : parseFloat(String(score));
  if (!Number.isFinite(n)) return 'unknown';
  if (n >= 9) return 'critical';
  if (n >= 7) return 'high';
  if (n >= 4) return 'medium';
  if (n > 0) return 'low';
  return 'unknown';
}

export function trunc(s: string, n: number): string {
  return s.length > n ? s.slice(0, Math.max(0, n - 1)) + '…' : s;
}

export function firstLine(s: string): string {
  return (s.split(/\r?\n/).find((l) => l.trim()) ?? '').trim();
}

export function relProject(root: string, dir: string): string {
  return path.relative(root, dir) || '.';
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
