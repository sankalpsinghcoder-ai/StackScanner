import { chmod, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { clearToolCache, hasTool, run } from './exec';
import type { Mode } from './types';
import { errMsg, firstLine } from './util';
import { mkdirSync } from 'node:fs';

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

// ---------- auto-install (with progress bars) ----------
function pickBinDir(): string {
  const candidates = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'stackscan', 'bin'),
    path.join(os.homedir(), '.stackscan', 'bin'),
    path.join(os.tmpdir(), 'stackscan', 'bin'),
  ].filter((x): x is string => Boolean(x));
  for (const c of candidates) {
    try {
      mkdirSync(c, { recursive: true });
      return c;
    } catch {
      /* try the next folder */
    }
  }
  return candidates[0];
}

export const BIN_DIR = pickBinDir();

export function addBinToPath(): void {
  const cur = process.env.PATH ?? '';
  if (!cur.split(path.delimiter).includes(BIN_DIR)) process.env.PATH = BIN_DIR + path.delimiter + cur;
}

type Report = (fraction: number | undefined, note?: string) => void;

async function latestAsset(repo: string, pattern: RegExp): Promise<{ name: string; url: string }> {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { 'User-Agent': 'stackscan', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} (no internet, or too many requests - try again later)`);
  const assets: any[] = ((await res.json()) as any).assets ?? [];
  const a = assets.find((x) => pattern.test(String(x.name)));
  if (!a) throw new Error('no download found for this computer type');
  return { name: String(a.name), url: String(a.browser_download_url) };
}

async function download(url: string, file: string, report: Report): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000), headers: { 'User-Agent': 'stackscan' } });
  if (!res.ok || !res.body) throw new Error(`download failed (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks: Buffer[] = [];
  let got = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
    got += chunk.length;
    report(total ? got / total : undefined, `downloading ${(got / 1048576).toFixed(1)} MB`);
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.concat(chunks));
}

async function installOsv(report: Report): Promise<boolean> {
  const win = process.platform === 'win32';
  const plat = ({ win32: 'windows', darwin: 'darwin', linux: 'linux' } as Record<string, string>)[process.platform];
  const arch = ({ x64: 'amd64', arm64: 'arm64' } as Record<string, string>)[process.arch];
  if (!plat || !arch) throw new Error('unsupported computer type');
  report(undefined, 'finding latest version');
  const a = await latestAsset('google/osv-scanner', new RegExp(`${plat}_${arch}${win ? '\\.exe' : ''}$`, 'i'));
  const file = path.join(BIN_DIR, win ? 'osv-scanner.exe' : 'osv-scanner');
  await download(a.url, file, report);
  if (!win) await chmod(file, 0o755);
  return true;
}

async function installTrivy(report: Report): Promise<boolean> {
  const win = process.platform === 'win32';
  const arm = process.arch === 'arm64';
  const pattern = win
    ? /windows-64bit\.zip$/i
    : process.platform === 'darwin'
      ? arm ? /macos-arm64\.tar\.gz$/i : /macos-64bit\.tar\.gz$/i
      : arm ? /linux-arm64\.tar\.gz$/i : /linux-64bit\.tar\.gz$/i;
  report(undefined, 'finding latest version');
  const a = await latestAsset('aquasecurity/trivy', pattern);
  const archive = path.join(BIN_DIR, a.name);
  await download(a.url, archive, report);
  report(undefined, 'unpacking');
  const exe = win ? 'trivy.exe' : 'trivy';
  const r = await run('tar', ['-xf', archive, '-C', BIN_DIR, exe], { timeoutMs: 120_000 });
  await rm(archive, { force: true });
  if (r.missing || r.exitCode !== 0) throw new Error('could not unpack the download (the "tar" command is needed)');
  if (!win) await chmod(path.join(BIN_DIR, exe), 0o755);
  return true;
}

async function installPipAudit(report: Report): Promise<boolean> {
  report(undefined, 'installing with pipx');
  const px = await run('pipx', ['install', 'pip-audit'], { timeoutMs: 5 * 60_000 });
  if (!px.missing && px.exitCode === 0) return true;
  for (const py of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    report(undefined, 'installing with pip');
    const r = await run(py, ['-m', 'pip', 'install', '--user', '--upgrade', 'pip-audit'], { timeoutMs: 5 * 60_000 });
    if (r.missing) continue;
    if (r.exitCode !== 0) throw new Error(`pip failed: ${firstLine(r.stderr) || 'unknown error'}`);
    const s = await run(py, ['-c', "import os,sysconfig;print(sysconfig.get_path('scripts','nt_user' if os.name=='nt' else 'posix_user'))"]);
    const dir = s.stdout.trim();
    if (dir) process.env.PATH = dir + path.delimiter + (process.env.PATH ?? '');
    return true;
  }
  throw new Error('Python was not found');
}

function cargoInstall(crate: string): (report: Report) => Promise<boolean> {
  return async (report) => {
    if (!(await hasTool('cargo'))) throw new Error('Rust (cargo) is not installed');
    report(undefined, 'compiling (can take several minutes)');
    const r = await run('cargo', ['install', crate, '--locked'], { timeoutMs: 20 * 60_000 });
    if (r.missing || r.exitCode !== 0) throw new Error(`cargo failed: ${firstLine(r.stderr) || 'unknown error'}`);
    return true;
  };
}

const INSTALLERS: Record<string, (report: Report) => Promise<boolean>> = {
  'osv-scanner': installOsv,
  trivy: installTrivy,
  'pip-audit': installPipAudit,
  'cargo-audit': cargoInstall('cargo-audit'),
  'cargo-outdated': cargoInstall('cargo-outdated'),
};

export const canInstall = (label: string): boolean => label in INSTALLERS;

function bar(fraction: number | undefined, tick: number, width = 24): string {
  if (fraction === undefined) {
    const pos = tick % (width - 5); // moving block = "working, size unknown"
    return '░'.repeat(pos) + '█████' + '░'.repeat(width - 5 - pos);
  }
  const n = Math.round(Math.max(0, Math.min(1, fraction)) * width);
  return '█'.repeat(n) + '░'.repeat(width - n);
}

/** Best-effort: never throws. Tools that still fail are reported by the normal "Tools" box. */
export async function installMissing(tools: ToolStatus[]): Promise<void> {
  const todo = tools.filter((t) => !t.ok && canInstall(t.label));
  const out = process.stdout;
  const tty = Boolean(out.isTTY);
  let n = 0;
  for (const t of todo) {
    n++;
    // trivy is only an alternative to osv-scanner, so skip it when osv-scanner is now available
    if (t.label === 'trivy' && (await hasTool('osv-scanner'))) continue;

    let fraction: number | undefined;
    let note = 'starting';
    let tick = 0;
    const started = Date.now();
    const secs = () => Math.floor((Date.now() - started) / 1000);
    const draw = () => {
      if (!tty) return;
      const pct = fraction === undefined ? '' : ` ${String(Math.round(fraction * 100)).padStart(3)}%`;
      out.write(`\r\x1b[2K  [${n}/${todo.length}] ${t.label.padEnd(15)} ${bar(fraction, tick++)}${pct}  ${note} (${secs()}s)`);
    };
    const timer = setInterval(draw, 120);
    let reason = '';
    try {
      await INSTALLERS[t.label]((f, msg) => {
        fraction = f;
        if (msg) note = msg;
      });
    } catch (e) {
      reason = errMsg(e);
    }
    clearInterval(timer);
    clearToolCache();
    const ok = !reason;
    out.write(`${tty ? '\r\x1b[2K' : ''}  ${ok ? '✔' : '✖'} [${n}/${todo.length}] ${t.label} ${ok ? 'installed' : 'could not be installed: ' + reason} (${secs()}s)\n`);
  }
}