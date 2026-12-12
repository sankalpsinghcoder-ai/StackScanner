import { chmod, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { clearToolCache, hasTool, run } from './exec';
import type { Mode } from './types';

interface ToolSpec {
  label: string;
  cmd: string;
  args: string[];
  for: ('updates' | 'vulns')[];
  hint: string;
}

const TOOLS: ToolSpec[] = [
  { label: 'npm', cmd: 'npm', args: ['--version'], for: ['updates', 'vulns'], hint: 'install Node.js: https://nodejs.org' },
  { label: 'osv-scanner', cmd: 'osv-scanner', args: ['--version'], for: ['vulns'], hint: 'https://github.com/google/osv-scanner/releases  (or: go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest)' },
  { label: 'trivy', cmd: 'trivy', args: ['--version'], for: ['vulns'], hint: 'scoop install trivy  |  choco install trivy  |  https://trivy.dev' },
  { label: 'pip-audit', cmd: 'pip-audit', args: ['--version'], for: ['vulns'], hint: 'pip install pip-audit' },
  { label: 'go', cmd: 'go', args: ['version'], for: ['updates'], hint: 'https://go.dev/dl' },
  { label: 'cargo-outdated', cmd: 'cargo', args: ['outdated', '--version'], for: ['updates'], hint: 'cargo install cargo-outdated' },
  { label: 'cargo-audit', cmd: 'cargo', args: ['audit', '--version'], for: ['vulns'], hint: 'cargo install cargo-audit' },
  { label: 'composer', cmd: 'composer', args: ['--version'], for: ['updates', 'vulns'], hint: 'https://getcomposer.org' },
];

export interface ToolStatus {
  label: string;
  ok: boolean;
  hint: string;
}

export async function checkTools(mode: Mode): Promise<ToolStatus[]> {
  const wanted = TOOLS.filter((t) => (mode === 'both' ? true : t.for.includes(mode)));
  return Promise.all(wanted.map(async (t) => ({ label: t.label, ok: await hasTool(t.cmd, t.args), hint: t.hint })));
}

// ---------- auto-install ----------
export const BIN_DIR = path.join(os.homedir(), '.stackscan', 'bin');

export function addBinToPath(): void {
  const cur = process.env.PATH ?? '';
  if (!cur.split(path.delimiter).includes(BIN_DIR)) process.env.PATH = BIN_DIR + path.delimiter + cur;
}

async function installOsv(): Promise<boolean> {
  const plat = ({ win32: 'windows', darwin: 'darwin', linux: 'linux' } as Record<string, string>)[process.platform];
  const arch = ({ x64: 'amd64', arm64: 'arm64' } as Record<string, string>)[process.arch];
  if (!plat || !arch) return false;
  const exe = process.platform === 'win32' ? '.exe' : '';
  const url = `https://github.com/google/osv-scanner/releases/latest/download/osv-scanner_${plat}_${arch}${exe}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) return false;
    await mkdir(BIN_DIR, { recursive: true });
    const file = path.join(BIN_DIR, `osv-scanner${exe}`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    if (!exe) await chmod(file, 0o755);
    return true;
  } catch {
    return false;
  }
}

async function installTrivy(): Promise<boolean> {
  const tries: [string, string[]][] =
    process.platform === 'win32'
      ? [
          ['winget', ['install', '-e', '--id', 'AquaSecurity.Trivy', '--silent', '--accept-source-agreements', '--accept-package-agreements']],
          ['scoop', ['install', 'trivy']],
          ['choco', ['install', 'trivy', '-y']],
        ]
      : [['brew', ['install', 'trivy']]];
  for (const [cmd, args] of tries) {
    const r = await run(cmd, args, { timeoutMs: 10 * 60_000 });
    if (!r.missing && r.exitCode === 0) return true;
  }
  return false;
}

async function installPipAudit(): Promise<boolean> {
  const px = await run('pipx', ['install', 'pip-audit'], { timeoutMs: 5 * 60_000 });
  if (!px.missing && px.exitCode === 0) return true;
  for (const py of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    const r = await run(py, ['-m', 'pip', 'install', '--user', '--upgrade', 'pip-audit'], { timeoutMs: 5 * 60_000 });
    if (r.missing) continue;
    if (r.exitCode !== 0) return false;
    const s = await run(py, ['-c', "import os,sysconfig;print(sysconfig.get_path('scripts','nt_user' if os.name=='nt' else 'posix_user'))"]);
    const dir = s.stdout.trim();
    if (dir) process.env.PATH = dir + path.delimiter + (process.env.PATH ?? '');
    return true;
  }
  return false;
}

async function cargoInstall(crate: string): Promise<boolean> {
  if (!(await hasTool('cargo'))) return false;
  const r = await run('cargo', ['install', crate, '--locked'], { timeoutMs: 20 * 60_000 });
  return !r.missing && r.exitCode === 0;
}

const INSTALLERS: Record<string, () => Promise<boolean>> = {
  'osv-scanner': installOsv,
  trivy: installTrivy,
  'pip-audit': installPipAudit,
  'cargo-audit': () => cargoInstall('cargo-audit'),
  'cargo-outdated': () => cargoInstall('cargo-outdated'),
};

export const canInstall = (label: string): boolean => label in INSTALLERS;

/** Best-effort: never throws. Tools that still fail are reported by the normal "Tools" box. */
export async function installMissing(tools: ToolStatus[], onProgress: (m: string) => void): Promise<void> {
  for (const t of tools) {
    if (t.ok || !canInstall(t.label)) continue;
    // trivy is only an alternative to osv-scanner, so skip it when osv-scanner is now available
    if (t.label === 'trivy' && (await hasTool('osv-scanner'))) continue;
    onProgress(`installing ${t.label}`);
    try {
      await INSTALLERS[t.label]();
    } catch {
      /* ignore, reported later */
    }
    clearToolCache();
  }
}