import * as p from '@clack/prompts';
import { Command } from 'commander';
import pc from 'picocolors';
import pkg from '../package.json';
import { loadFolders, resolveFolder } from './config';
import { printFolderReport, printOverview, saveReports, shouldFail } from './report';
import { scanFolder } from './runner';
import { addBinToPath, canInstall, checkTools, installMissing, type ToolStatus } from './tools';
import type { FolderResult, Mode, Severity, UniversalChoice } from './types';
import { SEVERITY_ORDER } from './types';
import { errMsg, trunc } from './util';
import { printSystem, saveSystem, scanSystem, type SystemResult } from './system';
import { printLogo } from './banner';

interface Opts {
  file: string;
  mode?: string;
  all?: boolean;
  dir?: string[];
  depth: string;
  scanner: string;
  failOn?: string;
  out: string;
  save: boolean;
  full?: boolean;
  deep?: boolean;
  install: boolean;
  system: boolean;
  logo: boolean;
}

function bail(msg: string): never {
  p.cancel(msg);
  process.exit(2);
}

function ask<T>(v: T): Exclude<T, symbol> {
  if (p.isCancel(v)) {
    p.cancel('Cancelled.');
    process.exit(0);
  }
  return v as Exclude<T, symbol>;
}

async function main(): Promise<void> {
  const program = new Command();
  program
    .name('stackscan')
    .description('Check many project folders for outdated packages and known vulnerabilities')
    .version(pkg.version)
    .option('-f, --file <path>', 'text file that lists the folders to check', 'folders.txt')
    .option('-m, --mode <mode>', 'updates | vulns | both  (asks if omitted)')
    .option('-a, --all', 'check every folder in the file (no prompt)')
    .option('-d, --dir <path...>', 'check these folders instead of choosing from the file')
    .option('--depth <n>', 'how many levels deep to look for projects inside each folder', '4')
    .option('--scanner <name>', 'universal vulnerability scanner: auto | osv | trivy | both | none', 'auto')
    .option('--fail-on <severity>', 'exit with code 1 if a vulnerability of this severity or worse is found (for CI/scheduling)')
    .option('--out <dir>', 'folder for saved reports', 'reports')
    .option('--no-save', 'do not write report files')
    .option('--full', 'show every row instead of the first 20 per table')
    .option('--deep', 'also run the deeper scan with extra tools, without asking')
    .option('--no-deep', 'skip the deeper scan and do not ask')
    .option('--no-logo', 'do not show the logo')
    .option('--no-install', 'do not auto-install missing helper tools')
    .option('--no-system', 'skip the check of databases / apps installed on this computer')
    .parse();
  const o = program.opts<Opts>();

  // ---- validate flags -----------------------------------------------------
  if (o.mode && !['updates', 'vulns', 'both'].includes(o.mode)) bail('--mode must be updates, vulns or both');
  if (!['auto', 'osv', 'trivy', 'both', 'none'].includes(o.scanner)) bail('--scanner must be auto, osv, trivy, both or none');
  if (o.failOn && !SEVERITY_ORDER.includes(o.failOn as Severity)) bail('--fail-on must be critical, high, medium or low');
  const depth = Number.parseInt(o.depth, 10);
  if (!Number.isInteger(depth) || depth < 0 || depth > 12) bail('--depth must be a number between 0 and 12');

  if (o.logo) printLogo();

  p.intro(`${pc.bgCyan(pc.black(' stackscan '))} ${pc.dim('dependency update & vulnerability checker')}`);

  // ---- 1. what to check ---------------------------------------------------
  const mode: Mode =
    (o.mode as Mode | undefined) ??
    ask(
      await p.select<Mode>({
        message: 'What do you want to check?',
        options: [
          { value: 'updates', label: 'Updates', hint: 'outdated packages / libraries' },
          { value: 'vulns', label: 'Vulnerabilities', hint: 'known CVEs / security advisories' },
          { value: 'both', label: 'Both' },
        ],
      }),
    );

  // ---- 2. which folders ---------------------------------------------------
  let folders: string[];
  if (o.dir?.length) {
    folders = [];
    for (const raw of o.dir) {
      const f = await resolveFolder(raw);
      if (!f) bail(`Folder not found: ${raw}`);
      folders.push(f);
    }
  } else {
    const cfg = await loadFolders(o.file);
    if (cfg.created) {
      p.log.warn(`${cfg.file} did not exist, so I created a template.`);
      p.outro('Add your folder paths (one per line) to that file and run stackscan again.');
      return;
    }
    if (cfg.invalid.length) {
      p.log.warn(
        `Ignoring ${cfg.invalid.length} entr${cfg.invalid.length === 1 ? 'y' : 'ies'} in ${cfg.file}:\n` +
          cfg.invalid.map((i) => `  ${i.raw}  ${pc.dim('(' + i.reason + ')')}`).join('\n'),
      );
    }
    if (!cfg.valid.length) bail(`No valid folders in ${cfg.file}. Add one path per line.`);

    if (o.all) {
      folders = cfg.valid;
    } else {
      const scope = ask(
        await p.select<'one' | 'multiple' | 'all'>({
          message: `Which folders? ${pc.dim(`(${cfg.valid.length} in ${o.file})`)}`,
          options: [
            { value: 'all', label: 'All folders', hint: `${cfg.valid.length} folders` },
            { value: 'multiple', label: 'Select multiple folders' },
            { value: 'one', label: 'Select one folder' },
          ],
        }),
      );
      if (scope === 'all') folders = cfg.valid;
      else if (scope === 'one') {
        const pick = ask(
          await p.select<string>({ message: 'Choose a folder', options: cfg.valid.map((f) => ({ value: f, label: f })) }),
        );
        folders = [pick];
      } else {
        folders = ask(
          await p.multiselect<string>({
            message: 'Choose folders  (space = select, enter = confirm)',
            options: cfg.valid.map((f) => ({ value: f, label: f })),
            required: true,
          }),
        );
      }
    }
  }

  // ---- 3. tools -----------------------------------------------------------
  addBinToPath();
  const showTools = (list: ToolStatus[]): void => {
    p.note(
      list
        .map((t) => (t.ok ? `${pc.green('✔')} ${t.label}` : `${pc.yellow('✖')} ${t.label} ${pc.dim('- ' + t.hint)}`))
        .join('\n'),
      'Tools',
    );
  };
  // normal scan: only the basic programs are shown; the extra scanners are offered at the very end
  showTools((await checkTools(mode)).filter((t) => !canInstall(t.label)));

  // ---- 4. scan ------------------------------------------------------------
  const results: FolderResult[] = [];
  const width = Math.max(40, (process.stdout.columns ?? 100) - 12);
  for (const [i, root] of folders.entries()) {
    const s = p.spinner();
    s.start(trunc(`[${i + 1}/${folders.length}] ${root}`, width));
    try {
      const res = await scanFolder(root, {
        mode,
        depth,
        universal: 'none',
        onProgress: (m) => s.message(trunc(`[${i + 1}/${folders.length}] ${root} - ${m}`, width)),
      });
      s.stop(trunc(`[${i + 1}/${folders.length}] ${root}`, width));
      results.push(res);
      printFolderReport(res, mode, Boolean(o.full));
    } catch (e) {
      s.stop(pc.red(`Failed: ${root}`));
      p.log.error(errMsg(e));
    }
  }

  printOverview(results, mode);

  let sys: SystemResult | undefined;
  if (o.system) {
    const s = p.spinner();
    s.start('Checking databases and applications on this computer');
    try {
      sys = await scanSystem((m) => s.message(m));
      s.stop('Computer check done');
      printSystem(sys);
    } catch (e) {
      s.stop(pc.red('Computer check failed'));
      p.log.error(errMsg(e));
    }
  }

  // ---- 5. save ------------------------------------------------------------
  if (o.save && results.length) {
    try {
      const files = await saveReports(results, mode, o.out);
      if (sys) files.push(await saveSystem(sys, o.out));
      if (sys) files.push(await saveSystem(sys, o.out));
      p.log.info(`Reports saved:\n  ${files.join('\n  ')}`);
    } catch (e) {
      p.log.warn(`Could not save reports: ${errMsg(e)}`);
    }
  }

  // ---- 6. optional deeper scan with extra tools ---------------------------
  let finalResults = results;
  const canAsk = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const deepWanted =
    mode !== 'updates' &&
    o.scanner !== 'none' &&
    results.length > 0 &&
    o.deep !== false &&
    (o.deep === true ||
      (canAsk &&
        ask(
          await p.confirm({
            message:
              'Do you also want a deeper vulnerability scan using extra tools (OSV-Scanner, Trivy...)?\n' +
              pc.dim('  It may need to download the tools first and will take more time.'),
            initialValue: false,
          }),
        )));

  if (deepWanted) {
    let dtools = await checkTools('vulns');
    if (o.install && dtools.some((t) => !t.ok && canInstall(t.label))) {
      p.log.step('Installing missing tools');
      const needCargo = results.some((r) => r.projects.some((pr) => pr.ecosystem === 'cargo'));
      await installMissing(dtools.filter((t) => needCargo || !t.label.startsWith('cargo')));
      dtools = await checkTools('vulns');
    }
    showTools(dtools);

    const deepResults: FolderResult[] = [];
    for (const [i, root] of folders.entries()) {
      const s = p.spinner();
      s.start(trunc(`[${i + 1}/${folders.length}] ${root} - deep scan`, width));
      try {
        const res = await scanFolder(root, {
          mode: 'vulns',
          depth,
          universal: o.scanner as UniversalChoice,
          onProgress: (m) => s.message(trunc(`[${i + 1}/${folders.length}] ${root} - ${m}`, width)),
        });
        s.stop(trunc(`[${i + 1}/${folders.length}] ${root}`, width));
        deepResults.push(res);
        printFolderReport(res, 'vulns', Boolean(o.full));
      } catch (e) {
        s.stop(pc.red(`Failed: ${root}`));
        p.log.error(errMsg(e));
      }
    }
    printOverview(deepResults, 'vulns');
    if (o.save && deepResults.length) {
      try {
        const files = await saveReports(deepResults, 'vulns', o.out);
        p.log.info(`Deep scan reports saved:\n  ${files.join('\n  ')}`);
      } catch (e) {
        p.log.warn(`Could not save reports: ${errMsg(e)}`);
      }
    }
    if (deepResults.length) finalResults = deepResults;
  }

  p.outro('Done.');
  if (o.failOn && shouldFail(finalResults, o.failOn as Severity)) process.exitCode = 1;
}

main().catch((e) => {
  console.error(pc.red(errMsg(e)));
  process.exit(2);
});
