import { hasTool } from './exec';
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
