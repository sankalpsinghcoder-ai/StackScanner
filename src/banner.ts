import pc from 'picocolors';

// Logo converted from ss.svg: [text, mask] per row. Mask: 1 = purple, 0 = gray.
const ART: [string, string][] = [
  ["  ██████+     ██+                           ██+         ██████+                                                                      ",
   "0011111100000011000000000000000000000000000011000000000011111100000000000000000000000000000000000000000000000000000000000000000000000"],
  ["██+-----██+   ██|                           ██|       ██+-----██+                                                                    ",
   "1100000011000011000000000000000000000000000011000000001100000011000000000000000000000000000000000000000000000000000000000000000000000"],
  ["██|     +-+ ██████+     ██████+     ██████+ ██|   ██+ ██|     +-+   ██████+   ██████+   ██+ ████+   ██+ ████+     ██████+   ██+ ████+",
   "1100000000001111110000001111110000001111110011000011001100000000000011111100001111110000110011110000110011110000001111110000110011110"],
  ["+-██████+   +-██+-+     +-----██+ ██+-----+ ██| ██+-+ +-██████+   ██+-----+   +-----██+ ████+---██+ ████+---██+ ██+-----██+ ████+---+",
   "0011111100000011000000000000001100110000000011001100000011111100001100000000000000001100111100001100111100001100110000001100111100000"],
  ["  +-----██+   ██|       ████████| ██|       ████+-+     +-----██+ ██|         ████████| ██+-+   ██| ██+-+   ██| ██████████| ██+-+    ",
   "0000000011000011000000001111111100110000000011110000000000000011001100000000001111111100110000001100110000001100111111111100110000000"],
  ["██+     ██|   ██|     ██+-----██| ██|       ██+-██+   ██+     ██| ██|       ██+-----██| ██|     ██| ██|     ██| ██+-------+ ██|      ",
   "1100000011000011000000110000001100110000000011001100001100000011001100000000110000001100110000001100110000001100110000000000110000000"],
  ["+-██████+-+   +-████+ +-████████| +-██████+ ██| +-██+ +-██████+-+ +-██████+ +-████████| ██|     ██| ██|     ██| +-████████+ ██|      ",
   "0011111100000000111100001111111100001111110011000011000011111100000011111100001111111100110000001100110000001100001111111100110000000"],
  ["  +-----+       +---+   +-------+   +-----+ +-+   +-+   +-----+     +-----+   +-------+ +-+     +-+ +-+     +-+   +-------+ +-+      ",
   "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"],
];
const TAGLINE = "Check for outdated and vulnerable packages, libs & softwares";
const WIDTH = ART[0][0].length; // full logo: "StackScanner" on one line
const SPLIT = 54; // column between "Stack" and "Scanner" (used on narrower terminals)
const PURPLE = '\x1b[38;2;171;125;248m';
const GRAY = '\x1b[38;2;145;152;161m';
const RESET = '\x1b[0m';

function draw(from: number, to: number, color: boolean): void {
  for (const [fullText, fullMask] of ART) {
    const text = fullText.slice(from, to);
    const mask = fullMask.slice(from, to);
    if (!color) {
      console.log(text.trimEnd());
      continue;
    }
    let out = '';
    let cur = '';
    for (let i = 0; i < text.length; i++) {
      const c = mask[i] === '1' ? PURPLE : GRAY;
      if (c !== cur && text[i] !== ' ') {
        out += c;
        cur = c;
      }
      out += text[i];
    }
    console.log(out.trimEnd() + RESET);
  }
}

/** Prints the StackScanner logo. Does nothing when output is not a terminal (pipes, scheduled jobs). */
export function printLogo(): void {
  if (!process.stdout.isTTY) return;
  const color = pc.isColorSupported;
  const cols = process.stdout.columns ?? 80;
  console.log('');
  if (cols >= WIDTH + 2) {
    draw(0, WIDTH, color); // wide terminal: one line
  } else if (cols >= WIDTH - SPLIT + 2) {
    draw(0, SPLIT, color); // medium terminal: "Stack" above "Scanner"
    console.log('');
    draw(SPLIT, WIDTH, color);
  } else {
    console.log(color ? `  ${PURPLE}StackScanner${RESET}` : '  StackScanner'); // narrow terminal
  }
  console.log(color ? `  ${GRAY}${TAGLINE}${RESET}` : `  ${TAGLINE}`);
}
