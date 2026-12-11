import { execa } from 'execa';
import { access } from 'node:fs/promises';

export interface RunResult {
  exitCode: number | undefined;
  stdout: string;
  stderr: string;
  /** the executable could not be started (not installed / not on PATH) */
  missing: boolean;
  timedOut: boolean;
}

export async function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; timeoutMs?: number } = {},
): Promise<RunResult> {
  const r = await execa(cmd, args, {
    cwd: opts.cwd,
    reject: false,
    timeout: opts.timeoutMs ?? 10 * 60_000,
    maxBuffer: 256 * 1024 * 1024,
    stdin: 'ignore',
    windowsHide: true,
    env: {
      NO_COLOR: '1',
      FORCE_COLOR: '0',
      NO_UPDATE_NOTIFIER: '1',
      npm_config_update_notifier: 'false',
      npm_config_fund: 'false',
    },
  });
  const x = r as unknown as { code?: string; message?: string; shortMessage?: string; timedOut?: boolean };
  const text = `${x.code ?? ''} ${x.shortMessage ?? ''} ${x.message ?? ''}`;
  const missing = r.exitCode === undefined && !x.timedOut && /ENOENT/.test(text);
  return {
    exitCode: r.exitCode,
    stdout: String(r.stdout ?? ''),
    stderr: String(r.stderr ?? ''),
    missing,
    timedOut: Boolean(x.timedOut),
  };
}

const cache = new Map<string, Promise<boolean>>();

/** True when `cmd args` can be started and exits with 0 (e.g. `trivy --version`). */
export function hasTool(cmd: string, args: string[] = ['--version']): Promise<boolean> {
  const key = [cmd, ...args].join(' ');
  let p = cache.get(key);
  if (!p) {
    p = run(cmd, args, { timeoutMs: 30_000 }).then((r) => !r.missing && r.exitCode === 0);
    cache.set(key, p);
  }
  return p;
}

export async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

export function clearToolCache(): void {
  cache.clear();
}