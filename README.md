# StackScanner

A command-line tool that checks your projects for two things:

- **Updates** – which packages and libraries are outdated.
- **Vulnerabilities** – which packages have known security problems.

You write the folders you care about in a text file. depwatch checks them all and shows the result in easy tables.

depwatch is **read-only**. It never changes, installs or updates anything in your projects. It only reports.

---

## Features

- Pick what to check: **updates**, **vulnerabilities**, or **both**.
- Pick where to check: **one folder**, **many folders**, or **all folders** from your list.
- Give it a parent folder and it finds every project inside automatically.
- Works with Node.js, Python, Go, Rust and PHP projects.
- Shows colored tables, sorted from most serious to least serious.
- Saves a full report as **JSON** and **Markdown** after every run.
- Warns you when something could not be scanned, instead of saying "all clear".
- Works on Windows, macOS and Linux.

---

## What you need

- **Node.js 18.19 or newer** – download from <https://nodejs.org>
- An internet connection (the update and vulnerability databases are online)

Optional helper tools give better results. See [Optional tools](#optional-tools-recommended).

---

## Install

Open a terminal in the depwatch folder (the one that contains `package.json`) and run:

```
npm install
npm run build
npm link
```

- `npm install` downloads what depwatch needs.
- `npm run build` creates the program in the `dist` folder.
- `npm link` gives you the `depwatch` command, so you can run it from anywhere.

You can skip `npm link` and run `npm start` instead, from inside the depwatch folder.

> Do not move or rename the depwatch folder after `npm link`. The command points to that exact folder. If you move it, run `npm link` again.

---

## Set up your folder list

Create a file named `folders.txt` in the folder where you will run depwatch. Write one folder path on each line:

```
# Lines that start with # are ignored
C:\Users\you\projects\shop
D:\work\client-sites
"C:\Users\you\My Projects\blog"
%USERPROFILE%\code
```

Good to know:

- Quotes around a path are optional.
- `%USERPROFILE%` style variables and `~` (home folder) work.
- A path can be **one project** or a **parent folder**. For a parent folder, depwatch looks inside (up to 4 levels deep) and checks every project it finds.
- Folders named `node_modules`, `venv`, `dist`, `build`, `vendor`, `target` and folders starting with a dot are skipped.
- If `folders.txt` does not exist, depwatch creates an example file and stops, so you can fill it in and run again.

---

## How to use

### Interactive mode

```
depwatch
```

Use the arrow keys and Enter:

1. Choose **Updates**, **Vulnerabilities** or **Both**.
2. Choose **All folders**, **Select multiple folders** or **Select one folder**.
   (For multiple, press **Space** to tick folders, then **Enter**.)
3. Wait for the scan. Results appear in the terminal.
4. Reports are saved in a `reports` folder.

### Quick mode (no questions)

```
depwatch -m both -a
depwatch -m vulns -d C:\code\shop C:\code\api
depwatch -m updates -f D:\lists\my-folders.txt
depwatch -m vulns -a --fail-on high
```

### All options

| Option | What it does |
|---|---|
| `-f, --file <path>` | Folder list file to use. Default: `folders.txt` |
| `-m, --mode <mode>` | `updates`, `vulns` or `both`. Skips the first question |
| `-a, --all` | Use every folder in the file |
| `-d, --dir <paths...>` | Check these folders instead of the file |
| `--depth <number>` | How deep to look for projects inside a folder. Default: 4 |
| `--scanner <name>` | Vulnerability scanner: `auto`, `osv`, `trivy`, `both` or `none`. Default: `auto` |
| `--fail-on <level>` | Exit with an error code if a vulnerability of this level or worse is found (`critical`, `high`, `medium`, `low`) |
| `--out <folder>` | Where to save reports. Default: `reports` |
| `--no-save` | Do not save report files |
| `--full` | Show all rows. By default each table shows the first 20 |
| `-V, --version` | Show the version |
| `-h, --help` | Show help |

`--fail-on` is useful for scheduled jobs. For example, with Windows Task Scheduler you can run depwatch every week and be told when something serious appears.

---

## What it checks

| Language | Found by | Updates check | Vulnerability check |
|---|---|---|---|
| Node.js | `package.json` | `npm outdated` | `npm audit` (needs `package-lock.json`) |
| Python | `requirements.txt` | Compares pinned versions (`==`) with PyPI | `pip-audit` |
| Go | `go.mod` | `go list -u -m` | OSV-Scanner or Trivy |
| Rust | `Cargo.toml` | `cargo outdated` | `cargo audit` |
| PHP | `composer.json` | `composer outdated` | `composer audit` |

On top of that, **OSV-Scanner** or **Trivy** scan every lock file they understand (yarn, pnpm, Poetry, Pipfile, Gemfile, Maven and more). Results from all tools are merged, and the same problem is never shown twice.

---

## Optional tools (recommended)

depwatch tells you at the start which tools it found and which are missing. Nothing breaks if a tool is missing, but that part of the scan is skipped and you are warned.

| Tool | Why | How to get it |
|---|---|---|
| **OSV-Scanner** (best choice) | Scans many kinds of lock files in one go | Download from <https://github.com/google/osv-scanner/releases> and put it on your PATH |
| **Trivy** (alternative) | Same idea, also scans more kinds of files | `scoop install trivy` or `choco install trivy` or <https://trivy.dev> |
| **pip-audit** | Python vulnerability scan | `pip install pip-audit` |
| **cargo-audit**, **cargo-outdated** | Rust checks | `cargo install cargo-audit cargo-outdated` |

---

## Reading the results

**Update types**

- `major` – big version jump. It may break things, so read the release notes.
- `minor` – new features, should be safe.
- `patch` – small fixes, usually safe.

**Severity levels:** `critical`, `high`, `medium`, `low`, `unknown`. Fix critical and high first. Some tools (like `pip-audit`) do not give a severity, so those show as `unknown`.

**Fixed in** shows the version that removes the problem. For npm it may say `npm audit fix`, which means npm can fix it for you.

**Warnings.** A yellow `?` or `!` line means some part could not be scanned. Read it, because the list may be incomplete.

---

## Troubleshooting

**"Cannot find module ...\dist\index.js" when running `depwatch`**
The program was not built, or the link points to an old folder. Inside the depwatch folder run `npm run build`, then fix the link:

```
npm unlink -g depwatch
npm link
```

If `npm link` says `EEXIST: file already exists`, remove the old link first (PowerShell):

```
Remove-Item "$env:APPDATA\npm\depwatch","$env:APPDATA\npm\depwatch.cmd","$env:APPDATA\npm\depwatch.ps1" -ErrorAction SilentlyContinue
Remove-Item "$env:APPDATA\npm\node_modules\depwatch" -Recurse -Force -ErrorAction SilentlyContinue
npm link
```

**It says `folders.txt` was created and then stops**
That is normal on the first run. Open the file, add your folders, and run again.

**"No supported projects found"**
Check the path is correct. Try a bigger `--depth`, or point to the project folder itself.

**A project is marked "could NOT be scanned"**
Install OSV-Scanner (or Trivy), and `pip-audit` for Python. For npm projects, make sure a `package-lock.json` exists.

**"(not installed)" in the Current column**
The project has no `node_modules` folder. Run `npm install` in that project for exact versions.

**Scan is slow**
Large folders and first-time database downloads take time. Lower `--depth` or check fewer folders.

---

## Limits

- Database servers installed on your computer (Postgres, MySQL and so on) are not scanned. Only the database libraries in your code are.
- Python update checks read `requirements*.txt` files with pinned (`==`) versions only.
- Vulnerability data comes from online databases, so results depend on those databases being up to date.
- No tool finds every problem. Treat depwatch as a helpful check, not a guarantee.

---

## For developers

```
npm run dev          # run the TypeScript source directly
npm run build        # build to dist/
npm run typecheck    # check types only
```

Project layout:

```
src/
  index.ts          menus and command-line options
  config.ts         reads folders.txt
  detect.ts         finds projects inside folders
  runner.ts         runs the checks for each folder and merges results
  scanners.ts       OSV-Scanner and Trivy support
  report.ts         tables, JSON and Markdown reports
  tools.ts          checks which helper tools are installed
  exec.ts, util.ts  small helpers
  adapters/         one file per language (npm, pip, go, cargo, composer)
```

**Adding a new language:** create `src/adapters/<name>.ts` that exports an `Adapter` (with `detect`, `updates` and `vulns`), then add it to the list in `src/adapters/index.ts`.

Built with TypeScript, Node.js, `@clack/prompts`, `commander`, `execa`, `cli-table3` and `picocolors`.

---

## License

MIT