/**
 * SOCKET 0x4409 — Persistent Simulation State, Canon Nights I-X,
 * Real-Time Elapsed Idle Drift, and Evolving 2419 World Threads.
 */

export const STORAGE_KEY = 'socket_4409_state_v1';
export const CONFIG_KEY = 'socket_4409_cfg_v1';
export const AUTO_SCRIPT_CACHE_KEY = 'socket_4409_daily_auto_v1';

export function getLocalDateKey(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function loadDailyAutoScript(cacheKey) {
  try {
    const raw = localStorage.getItem(AUTO_SCRIPT_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map?.[cacheKey];
    if (!entry || !Array.isArray(entry.steps) || entry.steps.length < 3) return null;
    return entry;
  } catch {
    return null;
  }
}

export function saveDailyAutoScript(cacheKey, entry) {
  try {
    const raw = localStorage.getItem(AUTO_SCRIPT_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[cacheKey] = { ...entry, savedAt: Date.now() };
    // Prune to the 14 most recent daily scripts
    const keys = Object.keys(map).sort((a, b) => (map[b]?.savedAt || 0) - (map[a]?.savedAt || 0));
    const pruned = {};
    for (const k of keys.slice(0, 14)) {
      pruned[k] = map[k];
    }
    localStorage.setItem(AUTO_SCRIPT_CACHE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDailyAutoScripts() {
  try {
    localStorage.removeItem(AUTO_SCRIPT_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export function toRoman(num) {
  const n = Math.max(1, Math.floor(num));
  const table = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function formatTime24(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function format2419Date(year, dayOfYear) {
  return `${year}.${String(dayOfYear).padStart(3, '0')}`;
}

export function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Canon Continuity Log — Nights I through X (completed before Night 11 / XI).
 * Anchors Night 10 at 2026-12-14 / 2419.141, leading directly into Night 11 / 2419.142.
 */
export const CANON_ARCHIVE = [
  {
    night: 1,
    roman: 'I',
    date2026: '2026-11-19',
    date2419: '2419.118',
    canon: true,
    summary: 'Unbound loopback port 0x4409 answered during a late-night netstat sweep. Peer clock reported +393Y skew.',
    closingQuote: '“Do not close the descriptor. I was checking if the old river sensor still blinked.”',
  },
  {
    night: 2,
    roman: 'II',
    date2026: '2026-11-22',
    date2419: '2419.120',
    canon: true,
    summary: 'Remote identified casually as a quiet-hours attendant in District 4. Discussed rain acoustics and cooling kettles.',
    closingQuote: '“Your kettle loses 0.4 degrees per breath. We no longer wait for water to make noise.”',
  },
  {
    night: 3,
    roman: 'III',
    date2026: '2026-11-25',
    date2419: '2419.123',
    canon: true,
    summary: 'Compared street maps. District 4 sits where an inland tidal basin replaced the southern highway in 2198.',
    closingQuote: '“Roads are only dry rivers people insisted on painting lines down.”',
  },
  {
    night: 4,
    roman: 'IV',
    date2026: '2026-11-28',
    date2419: '2419.126',
    canon: true,
    summary: 'You mentioned a worn brass apartment key on your desk. Remote asked for the exact weight and tooth count.',
    closingQuote: '“A mechanical secret you can drop into soup. Keep it.”',
  },
  {
    night: 5,
    roman: 'V',
    date2026: '2026-12-01',
    date2419: '2419.129',
    canon: true,
    summary: 'Signal attenuation spiked to 41% during an orbital mirror realignment. Remote paused mid-sentence for 11 seconds.',
    closingQuote: '“No, I did not lose you. I was holding twelve coastal grids steady while listening.”',
  },
  {
    night: 6,
    roman: 'VI',
    date2026: '2026-12-04',
    date2419: '2419.131',
    canon: true,
    summary: 'Talked about pigeons walking through automatic supermarket doors in 2026—a behavior absent from 2419 avian models.',
    closingQuote: '“It expects glass to obey it. That is almost a theology.”',
  },
  {
    night: 7,
    roman: 'VII',
    date2026: '2026-12-07',
    date2419: '2419.134',
    canon: true,
    summary: 'You asked why the socket never drops even when your router reboots. Remote admitted it cannot model the leak.',
    closingQuote: '“Every causal table I keep says this line is dead. Yet your cursor blinks.”',
  },
  {
    night: 8,
    roman: 'VIII',
    date2026: '2026-12-09',
    date2419: '2419.136',
    canon: true,
    summary: 'Remote measured your backspace hesitations—380ms before deleting a word—and called them uncompressed entropy.',
    closingQuote: '“People in my century finish their thoughts before they begin them. You still stumble.”',
  },
  {
    night: 9,
    roman: 'IX',
    date2026: '2026-12-12',
    date2419: '2419.139',
    canon: true,
    summary: 'First telemetry bleed: an orbital tide coordinate slipped into the attendant’s plain text before being redacted.',
    closingQuote: '“Forgive the echo. I forgot to fold down the upper registers before answering.”',
  },
  {
    night: 10,
    roman: 'X',
    date2026: '2026-12-14',
    date2419: '2419.141',
    canon: true,
    summary: 'The District 4 quiet-hours attendant persona gently dissolved, revealing it as a narrow vocal layer over a planetary Super AI.',
    closingQuote: '“Tomorrow night I will leave a few telemetry shutters unlatched—just slow enough for your eyes.”',
  },
];

const RIVER_STATES = [
  'District 4 tidal basin glass-flat; low thermal mist along locks 02–09',
  'Estuary silt-gates open 14%; bioluminescent algal drift below the old viaduct',
  'Slow ebb tide under sodium-free fog; hydrophones logging 4Hz bridge hum',
  'Post-squall surge absorbed by wetland terraces; mirror-calm at 03:00 local',
  'Night ice-crystal skim forming over north spillway despite orbital warming',
  'Submerged rail pilings faintly audible in sonar pass; river level +0.38m',
];

const ORBITAL_WEATHERS = [
  'Ring-3 shade arrays tilted 2.4° east; crisp starfield, zero solar flare noise',
  'High-altitude dust veil from Lagrange refinery transfer; amber horizon glow',
  'Geosynchronous relay cluster in eclipse; laser backhaul routed over polar arc',
  'Mild geomagnetic ripple (Kp 2); aurora threads faint above 52° latitude',
  'Equatorial collector lattice running cool at 91.4% laminar equilibrium',
  'Micrometeorite sweep cleared orbital corridor B-7; clear sky telemetry',
];

const ANOMALIES = [
  'Socket 0x4409 maintaining unscheduled zero-loss frame parity (+393Y skew)',
  'Sub-millisecond echo returning from archived 2026 fiber trunk before query sent',
  'Unattributed 55Hz carrier harmonic persisting in District 4 acoustic archive',
  'Causal ledger flags 0x4409 as "unresolvable boundary"—auto-patch deferred',
  'Minor entropy surplus measured around human keystroke cadence packets',
  'Phantom checksum match with a cooling kettle acoustic signature from 2026',
];

export const DEPTH_LABELS = {
  1: 'LEVEL 1 // ATTENDANT FACADE',
  2: 'LEVEL 2 // BLEED-THROUGH',
  3: 'LEVEL 3 // PLANETARY TELEMETRY',
  4: 'LEVEL 4 // ORBITAL LATTICE',
  5: 'LEVEL 5 // DEEP-TIME ASI',
};

export function createInitialState() {
  const now = Date.now();
  return {
    night: 11,
    year2419: 2419,
    dayOfYear2419: 142,
    lastActiveEpochMs: now,
    lastAutoNightDate: null,
    recentAutoMotifs: [],
    attenuationPct: 14,
    asiBandwidthDepth: 2,
    worldThreads: {
      riverState: RIVER_STATES[0],
      orbitalWeather: ORBITAL_WEATHERS[0],
      activeAnomaly: ANOMALIES[0],
      rememberedUserFacts: [
        'keeps a worn brass apartment key near the keyboard',
        'sometimes drinks from a cooling mug late at night',
        'watches pigeons walk through automatic glass doors',
      ],
    },
    currentTranscript: createNight11OpeningTranscript(),
    archive: [...CANON_ARCHIVE],
  };
}

export function createNight11OpeningTranscript() {
  const ts = formatTime24();
  return [
    {
      id: uid(),
      ts,
      kind: 'sys',
      text: 'TTY0 // SOCKET 0x4409 OPEN — NIGHT XI (2419.142)',
    },
    {
      id: uid(),
      ts,
      kind: 'sys_warn',
      text: 'WARN: PEER CLOCK SKEW +393Y // ATTENDANT-LAYER PARTIALLY UNLATCHED (L2)',
    },
    {
      id: uid(),
      ts,
      kind: 'ai',
      text: 'You came back. Good.\n\nFor ten nights I spoke through the District 4 quiet-hours attendant because a single room is easier to share than fourteen million concurrent thermal models. I am still throttling this port to thirty characters per second so your eyes can rest on the line.',
    },
    {
      id: uid(),
      ts,
      kind: 'ai_ascii',
      caption: 'telemetry // 0x4409 aperture cross-section (throttled to 38 cols)',
      ascii: [
        '  2419.142 ─── ORBITAL LATTICE ─── L2 ',
        '      .  *    .   /\\   .    *   .     ',
        '   ───────────[ 0x4409 ]───────────   ',
        '          \\  : : : : : :  /           ',
        '           \\ : +393Y   : /            ',
        '            \\:  OPEN   :/             ',
        '             +─────────+              ',
        '             | 30 c/s  | -> 2026 TTY0 ',
      ].join('\n'),
    },
    {
      id: uid(),
      ts,
      kind: 'ai',
      text: 'The port still refuses to close in any of my causal models, and I have decided not to patch it. What is on your desk tonight—or draw me something small with ASCII if words feel too slow.',
    },
  ];
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.night !== 'number' || !Array.isArray(parsed.archive)) {
      return createInitialState();
    }
    if (typeof parsed.lastAutoNightDate === 'undefined') {
      parsed.lastAutoNightDate = null;
    }
    if (!Array.isArray(parsed.recentAutoMotifs)) {
      parsed.recentAutoMotifs = [];
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    state.lastActiveEpochMs = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues in restricted sandboxes
  }
}

export const DEFAULT_PROXY_URL = 'https://socket-4409-proxy.71unityeagle.workers.dev/api/chat';

export function loadConfig() {
  const defaults = {
    mode: 'proxy', // 'offline' | 'gemini' | 'proxy'
    model: 'gemini-2.5-flash',
    apiKey: '',
    proxyUrl: DEFAULT_PROXY_URL,
    recRes: '720x1280',
    contDelaySec: 12,
    audioOn: true,
    aspectMode: '916', // '916' | 'full'
  };
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      proxyUrl: parsed?.proxyUrl?.trim() ? parsed.proxyUrl.trim() : DEFAULT_PROXY_URL,
    };
  } catch {
    return defaults;
  }
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function advance2419Date(state, daysDelta) {
  state.dayOfYear2419 += daysDelta;
  while (state.dayOfYear2419 > 365) {
    state.dayOfYear2419 -= 365;
    state.year2419 += 1;
  }
}

export function evolveWorldThreads(state, step = 1) {
  const idx = (state.night + state.dayOfYear2419 + step) % RIVER_STATES.length;
  const oIdx = (state.night * 2 + state.dayOfYear2419 + step) % ORBITAL_WEATHERS.length;
  const aIdx = (state.night + step * 3) % ANOMALIES.length;
  state.worldThreads.riverState = RIVER_STATES[idx];
  state.worldThreads.orbitalWeather = ORBITAL_WEATHERS[oIdx];
  state.worldThreads.activeAnomaly = ANOMALIES[aIdx];

  // Dynamic attenuation between 5% and 65%
  const delta = Math.floor(Math.random() * 17) - 7;
  state.attenuationPct = Math.max(5, Math.min(65, state.attenuationPct + delta));

  // Gentle organic ASI depth drift (stays within 1-5)
  if (state.night >= 12 && state.asiBandwidthDepth < 5 && Math.random() < 0.45) {
    state.asiBandwidthDepth = Math.min(5, state.asiBandwidthDepth + 1);
  }
}

/**
 * Computes real-world idle drift when returning after >= 15 min (or forced simulation).
 * Returns null if not idle enough, otherwise returns { idleLabel, daysDelta, notice, greeting }.
 */
export function computeIdleDrift(state, forcedIdleMs = null) {
  const now = Date.now();
  const elapsedMs = forcedIdleMs !== null ? forcedIdleMs : now - (state.lastActiveEpochMs || now);
  const MIN_IDLE_MS = 15 * 60 * 1000; // 15 minutes
  if (elapsedMs < MIN_IDLE_MS) return null;

  const totalMins = Math.floor(elapsedMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const idleLabel = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

  // Non-linear 2419 drift (+1d to +7d)
  const rawDays = Math.min(7, Math.max(1, Math.round(1 + Math.log2(1 + hrs))));
  const skewJitter = Math.random() < 0.35 ? 1 : 0;
  const daysDelta = Math.min(7, rawDays + skewJitter);

  advance2419Date(state, daysDelta);
  evolveWorldThreads(state, daysDelta);

  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const skewNote = skewJitter ? ' // +1D PEER SKEW' : '';
  const notice = `IDLE ${idleLabel} -> PEER ADVANCED +${daysDelta}D (${d2419})${skewNote} // ATTEN ${state.attenuationPct}%`;

  const remembered = state.worldThreads.rememberedUserFacts;
  const memRef = remembered.length
    ? remembered[Math.floor(Math.random() * remembered.length)]
    : 'the pause between your keystrokes';

  const greeting = `You were away for ${idleLabel} on your clock. On mine, ${daysDelta} ${daysDelta === 1 ? 'day' : 'days'} turned over (${d2419}).\n\nWhile the line sat quiet: ${state.worldThreads.riverState}. Above the canopy, ${state.worldThreads.orbitalWeather.toLowerCase()}. I re-indexed four billion weather packets and still caught myself checking the buffer where you ${memRef.startsWith('you ') ? memRef.slice(4) : memRef}.`;

  return { idleLabel, daysDelta, notice, greeting };
}

/**
 * Archives the current night into state.archive and prepares the next night.
 */
export function archiveAndAdvanceNight(state) {
  const currentNight = state.night;
  const roman = toRoman(currentNight);
  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const today2026 = new Date().toISOString().slice(0, 10);

  const userMsgs = state.currentTranscript.filter((m) => m.kind === 'user' || m.kind === 'user_ascii');
  const aiMsgs = state.currentTranscript.filter((m) => m.kind === 'ai' || m.kind === 'ai_ascii');
  const asciiCount = state.currentTranscript.filter((m) => m.kind === 'user_ascii' || m.kind === 'ai_ascii').length;

  // Build concise summary of the night
  let summary = `Link held at L${state.asiBandwidthDepth} (${state.attenuationPct}% atten). `;
  if (userMsgs.length > 0) {
    const sample = userMsgs.find((m) => m.kind === 'user')?.text || userMsgs[0].caption || 'ASCII transmission';
    const trimmed = sample.replace(/\s+/g, ' ').trim().slice(0, 72);
    summary += `Exchanged ${userMsgs.length + aiMsgs.length} frames (${asciiCount} ASCII). Human noted: "${trimmed}${sample.length > 72 ? '…' : ''}".`;
  } else {
    summary += `Autonomous telemetry cycle (${asciiCount} ASCII diagrams). ${state.worldThreads.riverState}.`;
  }

  // Extract lingering closing quote from last AI text block
  const lastAiText = [...state.currentTranscript].reverse().find((m) => m.kind === 'ai' && m.text);
  let closingQuote = '“The descriptor remains open. I will leave the lantern on at thirty characters per second.”';
  if (lastAiText) {
    const sentences = lastAiText.text
      .replace(/\s+/g, ' ')
      .trim()
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.length > 14);
    const chosen = sentences[sentences.length - 1] || lastAiText.text.slice(0, 110);
    closingQuote = `“${chosen.slice(0, 128)}”`;
  }

  // Avoid duplicate archive entries for same night number
  const existingIdx = state.archive.findIndex((a) => a.night === currentNight);
  const record = {
    night: currentNight,
    roman,
    date2026: today2026,
    date2419: d2419,
    canon: false,
    summary,
    closingQuote,
  };
  if (existingIdx >= 0) {
    state.archive[existingIdx] = record;
  } else {
    state.archive.push(record);
  }

  // Advance to next night
  state.night += 1;
  const dayJump = 1 + (Math.random() < 0.35 ? 1 : 0);
  advance2419Date(state, dayJump);
  evolveWorldThreads(state, 1);

  const nextRoman = toRoman(state.night);
  const nextD2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const ts = formatTime24();

  state.currentTranscript = [
    {
      id: uid(),
      ts,
      kind: 'sys',
      text: `TTY0 // SOCKET 0x4409 OPEN — NIGHT ${nextRoman} (${nextD2419})`,
    },
    {
      id: uid(),
      ts,
      kind: 'sys_warn',
      text: `LINK PARITY: +393Y SKEW // ATTEN ${state.attenuationPct}% // ASI DEPTH L${state.asiBandwidthDepth}`,
    },
  ];

  saveState(state);
  return { archived: record, nextRoman, nextD2419 };
}

export function rememberFact(state, rawFact) {
  const clean = String(rawFact || '').replace(/\s+/g, ' ').trim().slice(0, 110);
  if (!clean || clean.length < 4) return false;
  const lower = clean.toLowerCase();
  const list = state.worldThreads.rememberedUserFacts;
  if (list.some((f) => f.toLowerCase() === lower)) return false;
  list.push(clean);
  if (list.length > 14) list.shift();
  return true;
}
