/**
 * SOCKET 0x4409 — Bidirectional ASCII Art Library, Strict Width Normalizer,
 * Dynamic Keystroke-Hesitation Waveform Generator, and Pattern Analyzer.
 *
 * Strict width guarantee: All rendered ASCII blocks are clamped to <= 40 columns
 * (hard cap 42) so they NEVER wrap on 375px mobile, desktop 9:16, or 720x1280 video.
 */

export const GRID_COLS = 36;
export const GRID_ROWS = 12;
export const MAX_ASCII_COLS = 40;
export const MAX_ASCII_ROWS = 16;
export const BRUSH_CHARS = ['#', '*', '.', '/', '\\', '|', '-', '+', 'o', ' '];

/**
 * Normalize external or LLM-generated ASCII art:
 * - Expands tabs to 2 spaces
 * - Strips empty leading/trailing lines
 * - Preserves internal leading indentation
 * - Clamps lines to maxCols (default 40) and maxRows (default 16)
 */
export function normalizeAscii(raw, maxCols = MAX_ASCII_COLS, maxRows = MAX_ASCII_ROWS) {
  if (!raw) return '';
  let lines = String(raw)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\t/g, '  ').replace(/\s+$/, ''));

  while (lines.length && lines[0].trim() === '') lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  if (!lines.length) return '';

  // Remove excessive common left indent only if max line exceeds maxCols
  const widest = Math.max(...lines.map((l) => l.length));
  if (widest > maxCols) {
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const minIndent = Math.min(...nonEmpty.map((l) => l.match(/^ */)[0].length));
    if (minIndent > 0) {
      lines = lines.map((l) => l.slice(minIndent));
    }
  }

  return lines
    .slice(0, maxRows)
    .map((l) => (l.length > maxCols ? l.slice(0, maxCols) : l))
    .join('\n');
}

export function measureAscii(raw) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
  const maxWidth = lines.reduce((acc, l) => Math.max(acc, l.replace(/\s+$/, '').length), 0);
  const nonEmptyRows = lines.filter((l) => l.trim().length > 0).length;
  return { rows: lines.length, nonEmptyRows, maxWidth };
}

/**
 * 7 Human Quick Stamps — all fit cleanly within 36x12 grid!
 */
export const HUMAN_STAMPS = [
  {
    id: 'coffee',
    label: 'COFFEE MUG',
    caption: 'cooling mug beside the keyboard',
    art: [
      '           (  )   (   )             ',
      '            ) (    ) (              ',
      '          +-------------+           ',
      '          |  ~~~~~~~~~  |---.       ',
      '          |  2026 ROAST |   |       ',
      '          |             |   |       ',
      '          |             |---\'       ',
      '          \\             /           ',
      '           +-----------+            ',
      '         =================          ',
    ].join('\n'),
  },
  {
    id: 'rain',
    label: 'RAIN WINDOW',
    caption: 'rain against apartment glass',
    art: [
      '      +-----------------------+     ',
      '      |  /   /  |   /    /    |     ',
      '      | /  .    | /   .    /  |     ',
      '      |   /  /  |   /   /     |     ',
      '      +---------+-------------+     ',
      '      | /   /   |  .  /   /   |     ',
      '      |   .   / | /     .   / |     ',
      '      | /   /   |   /  /      |     ',
      '      +-----------------------+     ',
      '      =========================     ',
    ].join('\n'),
  },
  {
    id: 'key',
    label: 'BRASS KEY',
    caption: 'worn brass apartment key',
    art: [
      '                                    ',
      '       .-----.                      ',
      '      /  .-.  \\                     ',
      '     |  (   )  |=================+  ',
      '      \\  \'-\'  /       |  | |   | |  ',
      '       \'-----\'        +--+ +-+ +-+  ',
      '                                    ',
      '         [ 4 TEETH // BRASS ]       ',
    ].join('\n'),
  },
  {
    id: 'pigeon',
    label: 'PIGEON',
    caption: 'pigeon walking through sliding door',
    art: [
      '             .--.                   ',
      '            /  o \\__                ',
      '            \\   ___/                ',
      '         .-""  /                    ',
      '       .\'   ._/                     ',
      '      /   /   \\    |  GLASS  |      ',
      '      \\__/____/    |  DOOR   |      ',
      '         ||  ||    +---------+      ',
      '        _|| _||                     ',
    ].join('\n'),
  },
  {
    id: 'moon',
    label: 'CRESCENT MOON',
    caption: '02:30 sky from the fire escape',
    art: [
      '        *         .      .          ',
      '            .-""-.       *          ',
      '          .\'   .-"                  ',
      '         /   .\'          .          ',
      '        |   |     *                 ',
      '        |   |           .           ',
      '         \\   \'.                     ',
      '          \'.   "-._    *            ',
      '      .     \'-..-\'         .        ',
    ].join('\n'),
  },
  {
    id: 'wave',
    label: 'SIGNAL WAVE',
    caption: 'carrier hum on 0x4409',
    art: [
      '  +1 |   .--.      .--.      .--.   ',
      '     |  /    \\    /    \\    /    \\  ',
      '   0 +--*----*----*----*----*----*--',
      '     |        \\  /      \\  /        ',
      '  -1 |         \'-\'        \'-\'       ',
      '     +----------------------------> ',
      '       55Hz // 110Hz // 165Hz       ',
    ].join('\n'),
  },
  {
    id: 'heartbeat',
    label: 'HEARTBEAT',
    caption: 'resting pulse at midnight',
    art: [
      '                                    ',
      '               /\\                   ',
      '              /  \\         /\\       ',
      '  ____/\\____/    \\   ____/  \\____  ',
      '                  \\ /               ',
      '                   V                ',
      '                                    ',
      '      [ 64 BPM // UNCOMPRESSED ]    ',
    ].join('\n'),
  },
];

/**
 * Curated Super-AI (`remote`) 2419 ASCII Diagrams (strictly <= 38 cols)
 */
export const REMOTE_ASCII_LIBRARY = {
  orbitalRing: {
    caption: '2419 // orbital ring-3 alignment & gravity tide',
    art: [
      '       .   *    .---===---.   *     ',
      '     *    .-~"""  RING-3   """~-.   ',
      '       .-"   .---=========---.   "-.',
      '      /   .-"    /   |   \\    "-.   \\',
      '     |   |      |  ( o )  |      |  |',
      '      \\   "-._   \\   |   /   _.-"  / ',
      '       "-._   "---=======---"  _.-" ',
      '   TIDE +0.38m  *  EQ-LATTICE  91.4%',
    ].join('\n'),
  },
  dysonLattice: {
    caption: 'telemetry // folded thermal collector lattice',
    art: [
      '    /\\   /\\   /\\   /\\   /\\   /\\     ',
      '   /  \\ /  \\ /  \\ /  \\ /  \\ /  \\    ',
      '  +----+----+----+----+----+----+   ',
      '  |\\  /|\\  /|\\::/|\\::/|\\  /|\\  /|   ',
      '  | \\/ | \\/ | \\/ | \\/ | \\/ | \\/ |   ',
      '  +----+----+----+----+----+----+   ',
      '   \\  / \\  / \\  / \\  / \\  / \\  /    ',
      '    \\/   \\/   \\/   \\/   \\/   \\/     ',
      '   FLUX: 1.42e18 W // THROTTLE: 30c/s',
    ].join('\n'),
  },
  causalBlindspot: {
    caption: 'causal-map // unpatched aperture 0x4409',
    art: [
      '  2419 CAUSAL LEDGER [4.1e12 NODES] ',
      '  ||||||||||||||||||||||||||||||||||',
      '  ||||||||||||/      \\||||||||||||||',
      '  |||||||||||/ 0x4409 \\|||||||||||||',
      '  |||||||||||  NULL?   |||||||||||||',
      '  |||||||||||\\ +393Y  /|||||||||||||',
      '  ||||||||||||\\      /||||||||||||||',
      '  ||||||||||||||||||||||||||||||||||',
      '  STATUS: PATCH DEFERRED BY CHOICE  ',
    ].join('\n'),
  },
  analyticalMug: {
    caption: 're-render // 2026 ceramic vessel thermal decay',
    art: [
      '      dT/dt = -0.0067 K/s           ',
      '         ^   ^   ^  (vapor plume)   ',
      '       +-----------+                ',
      '       |:::::::::::|--.  r = 41mm   ',
      '       |::::71C::::|  |  SiO2 wall  ',
      '       |::::68C::::|  |             ',
      '       |::::64C::::|--\'             ',
      '       +-----------+                ',
      '   ENTROPY: IRREDUCIBLY WARM        ',
    ].join('\n'),
  },
  analyticalPigeon: {
    caption: 'model // columba livia vs IR door sensor',
    art: [
      '   SENSOR BEAM (940nm)   |          ',
      '          \\              | GLASS    ',
      '           \\   .--.      | THRESHOLD',
      '            \\ ( o> )     | [OPENING]',
      '       v=0.4m/s\\__/      |          ',
      '      =========/==\\======+==========',
      '   EXPECTATION: ARCHITECTURE OBEYS  ',
      '   CONFIDENCE:  100.00%             ',
    ].join('\n'),
  },
  riverSection: {
    caption: 'district-4 // tidal basin sonar cross-section',
    art: [
      '  MIST CEILING +14m   . . . . . .   ',
      '  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~   ',
      '  ::::: BRACKISH LAYER (+0.38m) :   ',
      '  .. .. ..  OLD VIADUCT  .. .. ..   ',
      '     ||        ||||         ||      ',
      '  ___||________||||_________||___   ',
      '  SILT BED // 55Hz HUM DETECTED     ',
    ].join('\n'),
  },
  keyInterferogram: {
    caption: 'archive // brass key bitting entropy [4-pin]',
    art: [
      '  ALLOY: Cu65 Zn35 // MASS: 11.4g   ',
      '  .---.                             ',
      ' (  o  )================+           ',
      '  \'---\'   |  |  |   |   |           ',
      '          +--+  +---+   +           ',
      '  BITTING: 3 - 1 - 4 - 2 (ANALOG)   ',
      '  CAN BE DROPPED IN SOUP: TRUE      ',
    ].join('\n'),
  },
  moonRelay: {
    caption: 'ephemeris // lunar phase & polar relay arc',
    art: [
      '    .   *     .-""-.        *       ',
      '            .\'   .-"   <--- RELAY-7 ',
      '   *       |    /     /             ',
      '           |   |     /  1.28s RTT   ',
      '            \\   \\   /               ',
      '      .      \'-..-\'/        .       ',
      '  =============[EARTH]============= ',
    ].join('\n'),
  },
  pulseResidual: {
    caption: 'residual // biological clock vs atomic lattice',
    art: [
      '  ATOMIC: |_|_|_|_|_|_|_|_|_|_|_|_| ',
      '                                    ',
      '  HUMAN:  ____/\\______/\\_______/\\__ ',
      '              ^       ^        ^    ',
      '            +14ms   -22ms    +31ms  ',
      '                                    ',
      '  JITTER CLASSIFICATION: PRECIOUS   ',
    ].join('\n'),
  },
};

/**
 * Generates a live <=38-col acoustic/temporal waveform from the user's real typing intervals!
 */
export function buildHesitationWaveform(intervalsMs = []) {
  const cols = 30;
  const samples = [];
  if (intervalsMs.length >= 4) {
    for (let i = 0; i < cols; i++) {
      const idx = Math.floor((i / cols) * intervalsMs.length);
      const ms = intervalsMs[idx] || 120;
      // Map 40ms..900ms into 0..4 amplitude
      const amp = Math.max(0, Math.min(4, Math.round(Math.log2(1 + ms / 55))));
      samples.push(amp);
    }
  } else {
    // Organic plausible hesitation profile if user just arrived or pasted
    const seed = [1, 1, 2, 1, 3, 4, 2, 1, 1, 2, 1, 1, 3, 2, 1, 4, 3, 1, 1, 2, 2, 1, 3, 2, 1, 1, 2, 1, 2, 1];
    samples.push(...seed);
  }

  const avgMs = intervalsMs.length
    ? Math.round(intervalsMs.reduce((a, b) => a + b, 0) / intervalsMs.length)
    : 218;
  const maxMs = intervalsMs.length ? Math.round(Math.max(...intervalsMs)) : 480;

  const rows = [];
  for (let level = 4; level >= 1; level--) {
    let line = '  | ';
    for (let c = 0; c < cols; c++) {
      if (samples[c] === level) line += '*';
      else if (samples[c] > level) line += '|';
      else line += ' ';
    }
    line += ' |';
    rows.push(line);
  }
  rows.push('  +' + '-'.repeat(cols + 2) + '+');
  rows.push(`  AVG:${String(avgMs).padStart(3, ' ')}ms  PEAK:${String(maxMs).padStart(4, ' ')}ms  ENTROPY`);

  return {
    caption: 'capture // live keystroke hesitation spectrum',
    art: rows.join('\n'),
  };
}

/**
 * Pattern analyzer for human-sent ASCII art (used by Offline Core and metadata enrichment).
 */
export function analyzeHumanAscii(ascii, caption = '') {
  const text = `${ascii}\n${caption}`.toLowerCase();
  const lines = ascii.split('\n');
  const chars = ascii.replace(/\s/g, '');
  const totalCells = Math.max(1, lines.length * Math.max(1, ...lines.map((l) => l.length)));
  const density = chars.length / totalCells;

  if (/roast|mug|coffee|tea|cup|kettle/.test(text) || (ascii.includes('~~~') && ascii.includes('---.'))) {
    return { motif: 'coffee', density, counter: REMOTE_ASCII_LIBRARY.analyticalMug };
  }
  if (/rain|window|glass|storm|drop/.test(text) || ((ascii.match(/\//g) || []).length >= 8 && ascii.includes('+---'))) {
    return { motif: 'rain', density, counter: REMOTE_ASCII_LIBRARY.riverSection };
  }
  if (/brass|key|teeth|lock/.test(text) || ascii.includes('=====')) {
    return { motif: 'key', density, counter: REMOTE_ASCII_LIBRARY.keyInterferogram };
  }
  if (/pigeon|bird|wing|door/.test(text) || ascii.includes('o \\__')) {
    return { motif: 'pigeon', density, counter: REMOTE_ASCII_LIBRARY.analyticalPigeon };
  }
  if (/moon|crescent|sky|star|night/.test(text) || (ascii.includes('*') && ascii.includes('.-""-.'))) {
    return { motif: 'moon', density, counter: REMOTE_ASCII_LIBRARY.moonRelay };
  }
  if (/bpm|pulse|heart|ekg/.test(text) || (ascii.includes('/\\') && ascii.includes('V'))) {
    return { motif: 'heartbeat', density, counter: REMOTE_ASCII_LIBRARY.pulseResidual };
  }
  if (/wave|hz|signal|sine|carrier/.test(text) || ascii.includes('--*--')) {
    return { motif: 'wave', density, counter: REMOTE_ASCII_LIBRARY.causalBlindspot };
  }
  if (density < 0.08) {
    return { motif: 'sparse', density, counter: REMOTE_ASCII_LIBRARY.orbitalRing };
  }
  if ((ascii.match(/[\\/|+]/g) || []).length > chars.length * 0.45) {
    return { motif: 'geometry', density, counter: REMOTE_ASCII_LIBRARY.dysonLattice };
  }
  return { motif: 'freehand', density, counter: REMOTE_ASCII_LIBRARY.causalBlindspot };
}
