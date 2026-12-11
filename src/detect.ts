import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { adapters } from './adapters';
import type { EcosystemId } from './types';

const IGNORE = new Set([
  'node_modules', 'venv', 'env', '__pycache__', 'dist', 'build', 'target', 'vendor',
  'site-packages', 'coverage', 'out', 'tmp', 'temp',
]);

export interface Project {
  dir: string;
  ecosystem: EcosystemId;
}

/** Find every supported project inside `root` (the root itself and sub-folders up to maxDepth). */
export async function discoverProjects(root: string, maxDepth: number): Promise<Project[]> {
  const found: Project[] = [];

  async function walk(dir: string, depth: number): Promise<void> {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return; // no permission etc.
    }
    const files = entries.filter((e) => e.isFile()).map((e) => e.name);
    for (const a of adapters) if (a.detect(files)) found.push({ dir, ecosystem: a.id });

    if (depth >= maxDepth) return;
    for (const e of entries) {
      if (!e.isDirectory()) continue; // symlinks are not followed
      if (e.name.startsWith('.') || IGNORE.has(e.name.toLowerCase())) continue;
      await walk(path.join(dir, e.name), depth + 1);
    }
  }

  await walk(root, 0);
  return found.sort((a, b) => a.dir.localeCompare(b.dir) || a.ecosystem.localeCompare(b.ecosystem));
}
