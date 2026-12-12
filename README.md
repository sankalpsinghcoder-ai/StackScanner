# StackScanner

**Check many project folders, and the software on your computer, for outdated packages and known security problems. One command, easy tables.**

Created by **Sankalp Singh** ([@sankalpsinghcoder-ai](https://github.com/sankalpsinghcoder-ai)) · Copyright © 2026 Sankalp Singh · Licensed under the [Apache License 2.0](LICENSE)

![Description](./ss.svg)

> ⚠️ **StackScanner is a helper tool, not a guarantee.** Read the [Disclaimer](#disclaimer) before you rely on any result.

---

## Table of contents

- [What it does](#what-it-does)
- [Features](#features)
- [What you need](#what-you-need)
- [Install](#install)
- [Set up your folder list](#set-up-your-folder-list)
- [How to use](#how-to-use)
- [What it checks](#what-it-checks)
- [Deeper scan with extra tools (optional)](#deeper-scan-with-extra-tools-optional)
- [Checking your computer (databases and apps)](#checking-your-computer-databases-and-apps)
- [Reading the results](#reading-the-results)
- [Troubleshooting](#troubleshooting)
- [Limits](#limits)
- [Security and privacy](#security-and-privacy)
- [Disclaimer](#disclaimer)
- [Ownership, attribution and license](#ownership-attribution-and-license)
- [Third-party software and trademarks](#third-party-software-and-trademarks)
- [Contributing](#contributing)
- [For developers](#for-developers)

---

## What it does

StackScanner is a command-line tool that checks three things:

- **Updates** – which packages and libraries in your projects are outdated.
- **Vulnerabilities** – which packages have known security problems.
- **Your computer** – which database servers, runtimes and applications are installed, and whether their versions are old or end-of-life.

You write the folders you care about in a text file. StackScanner checks them all and shows the result in easy tables.

StackScanner **does not edit your project files**. It only reports. It writes its own report files. Only if you say yes to the optional deeper scan at the end of a run, it may download helper tools onto your computer (see [Deeper scan with extra tools](#deeper-scan-with-extra-tools-optional)).

![SSMain](./ssmain.png)

---

## Features

- Pick what to check: **updates**, **vulnerabilities**, or **both**.
- Pick where to check: **one folder**, **many folders**, or **all folders** from your list.
- Give it a parent folder and it finds every project inside automatically.
- Works with Node.js, Python, Go, Rust and PHP projects.
- At the end of a run you can choose an optional **deeper scan** with extra tools (OSV-Scanner, Trivy, pip-audit). Missing tools are installed for you, but only if you say yes.
- Checks database servers, runtimes and installed applications on your computer.
- Shows colored tables, sorted from most serious to least serious.
- Saves a full report as **JSON** and **Markdown** after every run.
- Warns you when something could not be scanned, instead of saying "all clear".
- Works on Windows, macOS and Linux.

---

## What you need

- **Node.js 18.19 or newer** – download from <https://nodejs.org>
- **Git** – download from <https://git-scm.com>
- A free **GitHub account** (to fork the project)
- An internet connection (the update and vulnerability databases are online)

Other programs (Python, Go, Rust, PHP) are only needed if you have projects in those languages.

---

## Install

There is only one way to install StackScanner. Follow these steps in order, from getting your own copy to your first scan.

### Step 1 – Install Node.js and Git

- **Node.js 18.19 or newer** – <https://nodejs.org>
- **Git** – <https://git-scm.com>

Check that both work. Open a terminal (PowerShell on Windows) and run:

```
node --version
git --version
```

Both should print a version number.

### Step 2 – Fork the project on GitHub

A fork is your own copy of the project on your GitHub account.

1. Sign in to <https://github.com> (create a free account if you do not have one).
2. Open the project page: <https://github.com/sankalpsinghcoder-ai/StackScanner>
3. Click the **Fork** button at the top right, then click **Create fork**.

You now have your own copy under your own GitHub account.

> If you share or publish your fork, you must keep the `LICENSE` file, the `NOTICE` file and the original author's name. See [Ownership, attribution and license](#ownership-attribution-and-license).


### Step 3 – Download your fork to your computer

On the page of **your fork**, click the green **Code** button and copy the **HTTPS** link.

Open a terminal, type `git clone` followed by a space, paste the link, and press Enter. Git creates a new folder and prints its name. Then go into that folder with `cd` followed by the folder name.

You are now inside the StackScanner folder (the one that contains `package.json`).

### Step 4 – Install, build and link

Run these three commands, one after the other:

```
npm install
npm run build
npm link
```

- `npm install` downloads what StackScanner needs.
- `npm run build` creates the program in the `dist` folder.
- `npm link` gives you the `stackscan` command, so you can run it from anywhere.

> Do not move or rename the StackScanner folder after `npm link`. The command points to that exact folder. If you move it, run `npm link` again.

### Step 5 – Check that it works

Close the terminal, open a **new** one, and run:

```
stackscan --version
```

If it prints a version number, the install worked. If it says the command is not recognized, see [Troubleshooting](#troubleshooting).

### Step 6 – Tell it which folders to check

Run it once:

```
stackscan
```

The first time, it creates an example `folders.txt` file and stops. Open `folders.txt`, replace the examples with your own folder paths (one per line), and save. The exact format is explained in [Set up your folder list](#set-up-your-folder-list).

### Step 7 – Run your first scan

```
stackscan
```

Use the arrow keys and Enter to choose what to check. Results appear in the terminal, and reports are saved in the `reports` folder. At the very end it asks if you want the optional [deeper scan](#deeper-scan-with-extra-tools-optional); press Enter to skip it. All the options are explained in [How to use](#how-to-use).

### Updating later

To get newer versions of your fork, open your fork on GitHub and click **Sync fork**, then in the StackScanner folder run:

```
git pull
npm install
npm run build
```

---

## Set up your folder list

Create a file named `folders.txt` in the folder where you will run StackScanner. Write one folder path on each line:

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
- A path can be **one project** or a **parent folder**. For a parent folder, StackScanner looks inside (up to 4 levels deep) and checks every project it finds.
- Folders named `node_modules`, `venv`, `dist`, `build`, `vendor`, `target` and folders starting with a dot are skipped.
- If `folders.txt` does not exist, StackScanner creates an example file and stops, so you can fill it in and run again.
- **Only list folders you own or have permission to scan.**

---

## How to use

### Interactive mode

```
stackscan
```

Use the arrow keys and Enter:

1. Choose **Updates**, **Vulnerabilities** or **Both**.
2. Choose **All folders**, **Select multiple folders** or **Select one folder**.
   (For multiple, press **Space** to tick folders, then **Enter**.)
3. Wait for the scan. Results appear in the terminal.
4. Reports are saved in a `reports` folder.
5. At the very end, StackScanner asks if you want a **deeper vulnerability scan** with extra tools. Press **Enter** (No) to finish. Choose **Yes** only if you accept that it takes more time and may download tools first. The deeper results are saved as a second report.

![mainmenu](./mainmenu.png)
![foldermenu](./foldermenu.png)
![firstscan](./firstscan.png)

### Quick mode (no questions)

```
stackscan -m both -a
stackscan -m vulns -d C:\code\shop C:\code\api
stackscan -m updates -f D:\lists\my-folders.txt
stackscan -m vulns -a --fail-on high
stackscan -m both -a --no-install --no-system
stackscan -m vulns -a --deep
stackscan -m both -a --no-deep
```

### All options

| Option | What it does |
|---|---|
| `-f, --file <path>` | Folder list file to use. Default: `folders.txt` |
| `-m, --mode <mode>` | `updates`, `vulns` or `both`. Skips the first question |
| `-a, --all` | Use every folder in the file |
| `-d, --dir <paths...>` | Check these folders instead of the file |
| `--depth <number>` | How deep to look for projects inside a folder. Default: 4 |
| `--scanner <name>` | Scanner used in the deeper scan: `auto`, `osv`, `trivy`, `both` or `none`. Default: `auto` |
| `--fail-on <level>` | Exit with an error code if a vulnerability of this level or worse is found (`critical`, `high`, `medium`, `low`) |
| `--out <folder>` | Where to save reports. Default: `reports` |
| `--no-save` | Do not save report files |
| `--deep` | Run the deeper scan at the end without asking |
| `--no-deep` | Skip the deeper scan and do not ask |
| `--no-install` | In the deeper scan, do not download or install any tools (only tools you already have are used) |
| `--no-system` | Skip the check of databases and applications on this computer |
| `--no-logo` | Do not show the StackScanner logo at the start |
| `--full` | Show all rows. By default each table shows the first 20 |
| `-V, --version` | Show the version |
| `-h, --help` | Show help |

`--fail-on` is useful for scheduled jobs. For example, with Windows Task Scheduler you can run StackScanner every week and be told when something serious appears. When no terminal is attached (for example in a scheduled job), StackScanner never asks the deeper-scan question; use `--deep` if you want it.

---

## What it checks

| Language | Found by | Updates check | Vulnerability check |
|---|---|---|---|
| Node.js | `package.json` | `npm outdated` | `npm audit` (needs `package-lock.json`) |
| Python | `requirements.txt` | Compares pinned versions (`==`) with PyPI | `pip-audit` (if installed, or in the deeper scan) |
| Go | `go.mod` | `go list -u -m` | OSV-Scanner or Trivy (deeper scan) |
| Rust | `Cargo.toml` | `cargo outdated` | `cargo audit` |
| PHP | `composer.json` | `composer outdated` | `composer audit` |

The normal scan uses only the programs already on your computer. If a project needs a tool that is missing, it is marked **"could NOT be scanned"** instead of "all clear".

In the optional [deeper scan](#deeper-scan-with-extra-tools-optional), **OSV-Scanner** or **Trivy** scan every lock file they understand (yarn, pnpm, Poetry, Pipfile, Gemfile, Maven and more). Results from all tools are merged, and the same problem is never shown twice.

---

## Deeper scan with extra tools (optional)

The normal scan uses only what is already on your computer, so it starts right away and downloads nothing. After all reports are done and saved, StackScanner asks if you want a **deeper vulnerability scan** with extra tools.

- **No** (the default, just press Enter): StackScanner ends.
- **Yes**: it installs the missing tools (with a progress bar for each), scans for vulnerabilities again, shows the results and saves them as a second report. **This takes more time.** The first time Trivy runs it also downloads its security database, which can take a few more minutes.

| Tool | Why | How StackScanner gets it |
|---|---|---|
| **OSV-Scanner** (best choice) | Scans many kinds of lock files in one go | Downloaded from the official GitHub releases into its own folder: `%LOCALAPPDATA%\stackscan\bin` on Windows, `~/.stackscan/bin` on macOS and Linux |
| **Trivy** (alternative, used only if OSV-Scanner is missing) | Same idea, also scans more kinds of files | Downloaded from the official GitHub releases into the same folder |
| **pip-audit** | Python vulnerability scan | Installed with `pipx` or `pip install --user` |
| **cargo-audit** | Rust vulnerability scan | Installed with `cargo install` (only if Cargo is already installed and you have Rust projects) |

Things to know:

- Downloads show a real progress bar with a percentage. `pip` and `cargo` installs cannot report a percentage, so they show a moving bar and the seconds that have passed.
- Language tools such as Node.js, Go, Cargo and Composer are **not** installed for you. If you do not have them, projects in that language are skipped, and you are told.
- If an install fails, StackScanner shows the reason, carries on, and uses the tools it has.
- Downloaded programs come from third parties. See [Security and privacy](#security-and-privacy).
- **Do not want any downloads?** Answer **No**, or run with `--no-deep`. To run the deeper scan with only the tools you already have, use `--no-install`.

> **[image here]** – Screenshot of the end-of-run question and the install progress bars.

---

## Checking your computer (databases and apps)

After the folder scan, StackScanner also looks at the software installed on your computer:

- **Database servers and runtimes:** PostgreSQL, MySQL, MariaDB, MongoDB, Redis, SQLite, Nginx, Node.js, Python, PHP, Go and Git. For each one it shows the installed version, whether that version line has reached **end-of-life**, and the newest patch available. Release data comes from [endoflife.date](https://endoflife.date).
- **Installed applications with updates:** uses your system's own package manager (`winget` on Windows, Homebrew on macOS, `apt` on Debian/Ubuntu).

Important limits of this check:

- It finds software that is on your `PATH` or in the usual install folders (for example `C:\Program Files` and XAMPP). It does not find databases running inside Docker or on other machines.
- It tells you about **versions and end-of-life dates, not individual security vulnerabilities (CVEs)** for these programs.
- Only applications known to your package manager are listed.

Skip this step with `--no-system`.

> **[image here]** – Screenshot of the "This computer" table.

---

## Reading the results

**Update types**

- `major` – big version jump. It may break things, so read the release notes.
- `minor` – new features, should be safe.
- `patch` – small fixes, usually safe.

**Severity levels:** `critical`, `high`, `medium`, `low`, `unknown`. Fix critical and high first. Some tools (like `pip-audit`) do not give a severity, so those show as `unknown`.

**Fixed in** shows the version that removes the problem. For npm it may say `npm audit fix`, which means npm can fix it for you. Always test before you update.

**Computer check status:** `ok` (supported and up to date), `update` (a newer patch exists), `eol` (no longer supported), `unknown` (could not be checked).

**Warnings.** A yellow `?` or `!` line means some part could not be scanned. Read it, because the list may be incomplete.

> **[image here]** – Screenshot of the saved Markdown report opened in an editor.

---

## Troubleshooting

**"Cannot find module ...\dist\index.js" when running `stackscan`**
The program was not built, or the link points to an old folder. Inside the StackScanner folder run `npm run build`, then fix the link:

```
npm unlink -g stackscan
npm link
```

If `npm link` says `EEXIST: file already exists`, remove the old link first (PowerShell):

```
Remove-Item "$env:APPDATA\npm\stackscan","$env:APPDATA\npm\stackscan.cmd","$env:APPDATA\npm\stackscan.ps1" -ErrorAction SilentlyContinue
Remove-Item "$env:APPDATA\npm\node_modules\stackscan" -Recurse -Force -ErrorAction SilentlyContinue
npm link
```

**The old `depwatch` command still works**
That is a leftover link from the old name. Remove it with `npm unlink -g depwatch`.

**It says `folders.txt` was created and then stops**
That is normal on the first run. Open the file, add your folders, and run again.

**"No supported projects found"**
Check the path is correct. Try a bigger `--depth`, or point to the project folder itself.

**A project is marked "could NOT be scanned"**
That project needs a tool you do not have yet. Answer **Yes** to the deeper scan at the end (or run with `--deep`), or install OSV-Scanner (or Trivy), and `pip-audit` for Python, yourself. For npm projects, make sure a `package-lock.json` exists.

**"(not installed)" in the Current column**
The project has no `node_modules` folder. Run `npm install` in that project for exact versions.

**A tool could not be installed automatically**
The message next to the tool shows the reason. Some computers block downloads, or block the folder where the tools are saved (for example Windows Security "Controlled folder access" or an antivirus program), or need administrator rights. Install the tool by hand from its official website, or ignore the warning if you do not need that part.

**Scan is slow**
Large folders and first-time database downloads take time. Lower `--depth` or check fewer folders.

---

## Limits

- No tool finds every problem. Results depend on online databases that can be incomplete, delayed or wrong.
- Python update checks read `requirements*.txt` files with pinned (`==`) versions only.
- Vulnerability scanning of Go projects, yarn and pnpm lock files and many others needs OSV-Scanner or Trivy (the deeper scan).
- The computer check does not report CVEs and does not see Docker containers or remote servers.
- The check of installed applications depends on your package manager and can be incomplete.
- StackScanner does not check your own source code for bugs, secrets, misconfiguration or malware.

---

## Security and privacy

### What StackScanner does on your computer

- **Reads** your project files (such as `package.json`, `package-lock.json`, `requirements.txt`, `go.mod`, `Cargo.toml`, `composer.json`) to find packages.
- **Runs other programs** to do the checks: `npm`, `pip-audit`, `go`, `cargo`, `composer`, `osv-scanner`, `trivy`, `winget`, `brew`, `apt` and similar. Their behaviour is controlled by their makers, not by StackScanner.
- **Writes** report files into the `reports` folder (or the folder you set with `--out`), and a template `folders.txt` the first time.
- **Downloads and installs helper tools** only if you choose the deeper scan at the end, and never when you use `--no-install` or `--no-deep`.
- It does **not** edit, update or delete anything inside your projects.

### Only scan what you trust

Some of the tools StackScanner runs can download packages or build temporary environments (for example, `pip-audit` may create a temporary environment to resolve unpinned Python requirements, and `go` or `cargo` may download modules). Installing or resolving packages from an untrusted project can run code written by someone else. **Only scan projects you own or trust, and only scan folders you have permission to scan.**

### What leaves your computer

StackScanner itself has **no analytics or tracking** and does not upload your files. The tools and services it uses do contact the internet:

| Service | What is sent |
|---|---|
| npm registry (via `npm outdated` / `npm audit`) | Package names and versions from your project |
| PyPI (`pypi.org`) | Names of packages pinned in your `requirements.txt` |
| OSV.dev (via OSV-Scanner / `pip-audit`) | Package names and versions |
| endoflife.date | Names of software products (such as `postgresql`) |
| GitHub | A download request for OSV-Scanner or Trivy when you choose the deeper scan and they are installed |
| Package managers (`winget`, `brew`, `apt`, `cargo`, `composer`, `go`) | Whatever those tools normally send |

If your package names are secret (for example, private company packages), check what each tool sends before you scan, or use `--no-deep --no-system` and run only the tools you trust.

### Reports can contain sensitive information

Saved reports list folder paths, package names, versions and known weaknesses of your projects. That is useful information for an attacker. **Do not publish reports, post them in public issues or share them with people you do not trust.** Add `reports/` and `folders.txt` to your `.gitignore` so they are never committed by accident.

### Downloaded helper tools

Automatically downloaded programs are fetched from their official sources over HTTPS, but a download can still be tampered with if the source or your network is compromised. If this matters to you, use `--no-install` and install the tools yourself from the official websites, and verify their checksums.

### Reporting a security problem in StackScanner

Please **do not** open a public issue for a security problem. Use the **Security** tab on the project's GitHub page and choose **Report a vulnerability** (this report is private), or contact the author, Sankalp Singh, through his GitHub profile: <https://github.com/sankalpsinghcoder-ai>. See [SECURITY.md](SECURITY.md). Please give a reasonable amount of time for a fix before you share the problem publicly. This is a personal project, so there is no guaranteed response time.

---

## Disclaimer

**StackScanner is a helper tool. It is not a guarantee, not a security audit, not a compliance certificate, and not professional, legal or security advice.**

- It can **miss** vulnerabilities (false negatives) and can **report** problems that do not affect you (false positives).
- A result that says "no vulnerabilities found" does **not** mean your software is safe.
- Its results depend on third-party tools and databases that it does not control and cannot check.
- Version and end-of-life information is taken from public sources and may be wrong or out of date.
- You are responsible for reviewing the results, testing before you update anything, and deciding what action to take.
- Use it only on systems and files you own or have clear permission to check.
- Use of StackScanner is **at your own risk**.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY AND NON-INFRINGEMENT. TO THE FULLEST EXTENT PERMITTED BY LAW, IN NO EVENT SHALL THE AUTHOR OR COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING DIRECT, INDIRECT, INCIDENTAL OR CONSEQUENTIAL DAMAGES, LOSS OF DATA, SECURITY INCIDENTS OR BUSINESS LOSS, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR ITS USE. See sections 7 and 8 of the [LICENSE](LICENSE) for the full legal text.

This README is documentation, not legal advice.

---

## Ownership, attribution and license

**StackScanner was created by Sankalp Singh. Copyright © 2026 Sankalp Singh. All rights reserved except for the rights given in the license below.**

StackScanner is released under the **[Apache License, Version 2.0](LICENSE)**. In plain words (the [LICENSE](LICENSE) file is what legally counts):

- You may use, copy, change and share it, including for commercial work.
- **You may not claim that you wrote it.** If you copy, fork, redistribute or build on StackScanner, you must:
  - keep the copyright notice and the [LICENSE](LICENSE) file;
  - keep the [NOTICE](NOTICE) file and its attribution to the original author;
  - clearly mark any files you changed.
- The license does **not** give you the right to use the name "StackScanner", the command name `stackscan`, or the author's name or logo to suggest that your version is the original or is endorsed by the author (Apache License section 6).
- Removing the author's name or copyright notice, or presenting this work as your own, is a breach of the license.
- If you improve it, you do not have to share your changes, but you must still credit the original author.

If you find a copy of StackScanner that hides or removes the original authorship, please tell the author through his GitHub profile (<https://github.com/sankalpsinghcoder-ai>) or the original project page.

> The original and official project is here: <https://github.com/sankalpsinghcoder-ai/StackScanner>

---

## Third-party software and trademarks

StackScanner is **not affiliated with, endorsed by or sponsored by** Google, Aqua Security, npm, GitHub, the Python Software Foundation, endoflife.date, or the makers of any database or software it mentions. All product names, logos and trademarks belong to their owners and are used only to say what StackScanner works with.

StackScanner does not contain the source code of the helper tools. It calls them, or downloads them on your computer, and each one has its own license and terms:

- OSV-Scanner – <https://github.com/google/osv-scanner>
- Trivy – <https://github.com/aquasecurity/trivy>
- pip-audit – <https://github.com/pypa/pip-audit>
- cargo-audit and cargo-outdated – Rust community crates
- Data from OSV.dev, PyPI, npm, GitHub and endoflife.date is subject to the terms of those services.

StackScanner is built with TypeScript, Node.js, `@clack/prompts`, `commander`, `execa`, `cli-table3` and `picocolors`. See [NOTICE](NOTICE) for details.

---

## Contributing

Bug reports and suggestions are welcome through the project's issue page. Do **not** include secrets, private package names or full scan reports in a public issue.

By sending a pull request, you confirm that you wrote the code (or have the right to share it) and you agree that it is licensed under the same Apache License 2.0 as the rest of the project (Apache License section 5). Your contribution will be credited through the project history.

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
  banner.ts         prints the logo
  config.ts         reads folders.txt
  detect.ts         finds projects inside folders
  runner.ts         runs the checks for each folder and merges results
  scanners.ts       OSV-Scanner and Trivy support
  system.ts         checks databases, runtimes and apps on this computer
  report.ts         tables, JSON and Markdown reports
  tools.ts          checks and installs helper tools
  exec.ts, util.ts  small helpers
  adapters/         one file per language (npm, pip, go, cargo, composer)
scripts/
  gen-adapters.mjs  builds src/adapters/index.ts automatically
```

**Adding a new language:** create `src/adapters/<name>.ts` that exports an `Adapter` (with `detect`, `updates` and `vulns`) named `<name>Adapter`, for example `export const rubyAdapter: Adapter = { ... }`. The next `npm run build` or `npm run dev` registers it automatically. You do not edit `src/adapters/index.ts` by hand (it is generated).

---


**StackScanner** · Created by Sankalp Singh · Copyright © 2026 · Apache License 2.0