import { readFile, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export interface LoadedFolders {
  /** the file did not exist, so a template was created */
  created: boolean;
  file: string;
  valid: string[];
  invalid: { raw: string; reason: string }[];
}

const TEMPLATE = `# stackscan - folders to check, one path per line.
# Lines starting with # are ignored. Quotes around paths are optional.
# You can list a single project or a parent folder containing many projects
# (stackscan searches inside each folder for supported projects).
#
# Windows examples:
# C:\\Users\\you\\projects\\my-app
# D:\\work\\client-sites
# "C:\\Users\\you\\Documents\\My Projects\\shop"
# %USERPROFILE%\\code
#
# macOS / Linux examples:
# ~/projects/my-app
# /srv/apps
`;

function expand(raw: string): string {
  let s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1).trim();
  // %VAR% (Windows style) and $VAR / ${VAR}
  s = s.replace(/%([^%]+)%/g, (m, name: string) => lookupEnv(name) ?? m);
  s = s.replace(/\$\{(\w+)\}|\$(\w+)/g, (m, a?: string, b?: string) => lookupEnv((a ?? b)!) ?? m);
  if (s === '~' || s.startsWith('~/') || s.startsWith('~\\')) s = path.join(os.homedir(), s.slice(1));
  return s;
}

function lookupEnv(name: string): string | undefined {
  if (process.env[name] !== undefined) return process.env[name];
  const hit = Object.keys(process.env).find((k) => k.toLowerCase() === name.toLowerCase());
  return hit ? process.env[hit] : undefined;
}

export async function loadFolders(file: string): Promise<LoadedFolders> {
  const abs = path.resolve(file);
  let text: string;
  try {
    text = await readFile(abs, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      await writeFile(abs, TEMPLATE, 'utf8');
      return { created: true, file: abs, valid: [], invalid: [] };
    }
    throw e;
  }
  text = text.replace(/^\uFEFF/, ''); // Notepad adds a BOM

  const valid: string[] = [];
  const invalid: LoadedFolders['invalid'] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw || raw.startsWith('#')) continue;
    const resolved = path.resolve(expand(raw));
    try {
      const st = await stat(resolved);
      if (!st.isDirectory()) {
        invalid.push({ raw, reason: 'not a folder' });
        continue;
      }
    } catch {
      invalid.push({ raw, reason: 'folder not found' });
      continue;
    }
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(resolved);
  }
  return { created: false, file: abs, valid, invalid };
}

export async function resolveFolder(raw: string): Promise<string | undefined> {
  const p = path.resolve(expand(raw));
  try {
    return (await stat(p)).isDirectory() ? p : undefined;
  } catch {
    return undefined;
  }
}
