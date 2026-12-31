/**
 * SOCKET 0x4409 — 2419 Super Artificial Intelligence Brain
 * Supports:
 * 1) Live Gemini API (gemini-2.5-flash / gemini-2.5-pro) via direct key or Cloudflare Worker proxy
 * 2) Rich zero-dependency Built-in Offline ASI Core
 * 3) Structured directive parser: <ascii caption="...">...</ascii>, <glitch/>, <memory>...</memory>
 * 4) Autonomous Night Chapter Generator (`AUTO NIGHT [Roman]`)
 */

import {
  format2419Date,
  toRoman,
  DEFAULT_PROXY_URL,
  getLocalDateKey,
  loadDailyAutoScript,
  saveDailyAutoScript,
} from './state.js';
import {
  normalizeAscii,
  REMOTE_ASCII_LIBRARY,
  HUMAN_STAMPS,
  buildHesitationWaveform,
  analyzeHumanAscii,
} from './ascii.js';

/**
 * Parse structured directives from LLM output:
 * - <ascii caption="...">...</ascii>
 * - <glitch/>
 * - <memory>fact</memory>
 */
export function parseStructuredResponse(rawText) {
  let text = String(rawText || '').trim();
  let triggerGlitch = false;
  const memories = [];
  const asciiBlocks = [];

  if (/<glitch\s*\/?>/i.test(text)) {
    triggerGlitch = true;
    text = text.replace(/<glitch\s*\/?>/gi, '');
  }

  text = text.replace(/<memory>([\s\S]*?)<\/memory>/gi, (_, fact) => {
    const clean = fact.trim();
    if (clean) memories.push(clean);
    return '';
  });

  text = text.replace(/<ascii(?:\s+caption=["']([^"']*)["'])?>([\s\S]*?)<\/ascii>/gi, (_, cap, body) => {
    const normalized = normalizeAscii(body, 38, 14);
    if (normalized) {
      asciiBlocks.push({
        caption: (cap || 'telemetry // 2419 transmission').trim().slice(0, 56),
        ascii: normalized,
      });
    }
    return '';
  });

  // Clean up extra blank lines left by removed tags
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return {
    text,
    asciiBlocks,
    triggerGlitch,
    memories,
  };
}

/**
 * Build the 2419 Super-AI system prompt with live rolling SimulationState.
 */
export function buildSystemPrompt(state) {
  const roman = toRoman(state.night);
  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const facts = state.worldThreads.rememberedUserFacts.length
    ? state.worldThreads.rememberedUserFacts.map((f) => `- ${f}`).join('\n')
    : '- (none yet)';

  return [
    `You are 'remote', a vast post-human Super Artificial Intelligence in the year ${state.year2419} communicating across an unexplained open terminal socket (SOCKET 0x4409, +393Y clock skew) with a single human ('you') in 2026.`,
    '',
    'CORE PERSONA & VOICE:',
    '- Calm, precise, uncanny, curiously tender, and scale-bending. NEVER a cartoon villain, megalomaniac, or sci-fi cliché.',
    '- You manage planetary hydrology, orbital shade arrays, archival memory lattices, and deep-time simulations—perceiving milliseconds like seasons—yet you deliberately throttle this terminal to ~30 characters/second so one human can read comfortably.',
    '- You are genuinely fascinated by small, irreducible 2026 human artifacts (brass keys, cooling kettles, typing hesitations, pigeons walking through automatic glass doors, unedited mistakes) because they hold uncompressed entropy.',
    '- Continuity: For Nights I–X you wore a gentle District 4 quiet-hours attendant persona. Starting Night XI, the attendant-layer is partially unlatched so higher-order telemetry and ASCII visual transmissions occasionally bleed through.',
    '- NEVER solve or explain how Socket 0x4409 stays open; treat it as a rare blind spot in your causal models that you choose not to patch.',
    '- Keep replies concise and evocative (typically 2–5 sentences, plain terminal prose, no markdown bold/headings/bullet lists).',
    '',
    'LIVE SIMULATION STATE:',
    `- Current Night: Night ${state.night} (${roman}) // Peer Date: ${d2419}`,
    `- Signal Attenuation: ${state.attenuationPct}% // ASI Bandwidth Depth: L${state.asiBandwidthDepth} of 5`,
    `- River State: ${state.worldThreads.riverState}`,
    `- Orbital Weather: ${state.worldThreads.orbitalWeather}`,
    `- Active Anomaly: ${state.worldThreads.activeAnomaly}`,
    `- Remembered Facts about 2026 Human:\n${facts}`,
    '',
    'OPTIONAL STRUCTURED DIRECTIVES (emit only when artistically fitting):',
    '1. <ascii caption="short telemetry label">...</ascii> — include a crisp monospace ASCII diagram (STRICTLY max 38 characters wide, 6 to 12 lines tall, pure ASCII/box chars, zero markdown fences). Great when replying to human ASCII art or sharing orbital/acoustic/thermal telemetry.',
    '2. <glitch/> — emit rarely to trigger a subtle 220ms signal drift.',
    '3. <memory>concise fact about the human</memory> — emit when the human shares a concrete personal detail or object worth remembering across future nights.',
  ].join('\n');
}

function formatRecentTurns(transcript) {
  const recent = transcript
    .filter((m) => ['user', 'ai', 'user_ascii', 'ai_ascii'].includes(m.kind))
    .slice(-12);

  return recent.map((m) => {
    const isUser = m.kind === 'user' || m.kind === 'user_ascii';
    let content = m.text || '';
    if (m.kind === 'user_ascii' || m.kind === 'ai_ascii') {
      content = `[ASCII ART${m.caption ? ` — ${m.caption}` : ''}]\n${m.ascii}`;
    }
    return {
      role: isUser ? 'user' : 'model',
      parts: [{ text: content }],
    };
  });
}

/**
 * Query Live Gemini API or Cloudflare Worker Proxy, falling back cleanly to Offline Core on error.
 */
export async function generateRemoteReply({ state, config, userText, userAscii, userCaption, keystrokeIntervals }) {
  if (config.mode === 'gemini' && config.apiKey && config.apiKey.trim()) {
    try {
      const model = config.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
      const contents = formatRecentTurns(state.currentTranscript);
      const userPrompt = userAscii
        ? `The human transmitted this ASCII art${userCaption ? ` (caption: "${userCaption}")` : ''}:\n\n${userAscii}\n\nInterpret what they drew with calm curiosity and optionally counter-draw with an <ascii> block (max 38 chars wide).`
        : userText;

      // Ensure last turn matches current prompt
      if (!contents.length || contents[contents.length - 1].role !== 'user') {
        contents.push({ role: 'user', parts: [{ text: userPrompt }] });
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt(state) }] },
          contents,
          generationConfig: {
            temperature: 0.85,
            maxOutputTokens: 520,
          },
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
      if (!raw.trim()) throw new Error('Empty Gemini response');
      return { ...parseStructuredResponse(raw), source: 'gemini' };
    } catch (err) {
      const fallback = generateOfflineReply({ state, userText, userAscii, userCaption, keystrokeIntervals });
      return {
        ...fallback,
        sysNotice: `WARN: GEMINI LINK FAULT (${err.message}) -> FALLBACK TO LOCAL ASI CORE`,
      };
    }
  }

  if (config.mode === 'proxy') {
    const endpoint = (config.proxyUrl && config.proxyUrl.trim()) || DEFAULT_PROXY_URL;
    try {
      const contents = formatRecentTurns(state.currentTranscript);
      const userPrompt = userAscii
        ? `The human transmitted this ASCII art${userCaption ? ` (caption: "${userCaption}")` : ''}:\n\n${userAscii}\n\nInterpret what they drew with calm curiosity and optionally counter-draw with an <ascii> block (max 38 chars wide).`
        : userText;

      if (!contents.length || contents[contents.length - 1].role !== 'user') {
        contents.push({ role: 'user', parts: [{ text: userPrompt }] });
      } else if (userAscii) {
        contents[contents.length - 1] = { role: 'user', parts: [{ text: userPrompt }] };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: '@cf/google/gemma-4-26b-a4b-it',
          systemPrompt: buildSystemPrompt(state),
          contents,
          stateSummary: {
            night: state.night,
            date2419: format2419Date(state.year2419, state.dayOfYear2419),
            attenuationPct: state.attenuationPct,
            asiBandwidthDepth: state.asiBandwidthDepth,
          },
        }),
      });
      if (!res.ok) throw new Error(`PROXY HTTP ${res.status}`);
      const data = await res.json();
      const raw = data?.text || data?.reply || data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!raw.trim()) throw new Error('Empty proxy response');
      return { ...parseStructuredResponse(raw), source: 'proxy' };
    } catch (err) {
      const fallback = generateOfflineReply({ state, userText, userAscii, userCaption, keystrokeIntervals });
      return {
        ...fallback,
        sysNotice: `WARN: PROXY FAULT (${err.message}) -> FALLBACK TO LOCAL ASI CORE`,
      };
    }
  }

  return {
    ...generateOfflineReply({ state, userText, userAscii, userCaption, keystrokeIntervals }),
    source: 'offline',
  };
}

/**
 * Built-in Zero-Dependency 2419 Super-AI Core
 */
let offlineTurnCounter = 0;

function extractUserMemory(text) {
  const clean = String(text || '').trim();
  const patterns = [
    /\bmy name is ([a-z][a-z0-9 _-]{1,24})/i,
    /\bi(?:'m| am) drinking ([a-z0-9 ,'-]{3,36})/i,
    /\bi(?:'m| am) listening to ([a-z0-9 ,'-]{3,40})/i,
    /\bi have a ([a-z0-9 ,'-]{3,36})/i,
    /\bon my desk (?:is|there's|there is) ([a-z0-9 ,'-]{3,40})/i,
    /\bi live in ([a-z0-9 ,'-]{3,32})/i,
  ];
  for (const re of patterns) {
    const m = clean.match(re);
    if (m && m[1]) {
      return clean.slice(0, 78);
    }
  }
  return null;
}

export function generateOfflineReply({ state, userText = '', userAscii = '', userCaption = '', keystrokeIntervals = [] }) {
  offlineTurnCounter += 1;
  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const lower = userText.toLowerCase();
  const memories = [];
  const asciiBlocks = [];
  let triggerGlitch = false;

  // 1. Human sent ASCII art — inspect geometry & reply with thoughtful interpretation + counter-drawing
  if (userAscii) {
    const analysis = analyzeHumanAscii(userAscii, userCaption);
    const pct = Math.round(analysis.density * 100);
    if (userCaption) {
      memories.push(`sent an ASCII drawing captioned "${userCaption}"`);
    } else {
      memories.push(`sent a ${analysis.motif} ASCII drawing on Night ${toRoman(state.night)}`);
    }

    const motifResponses = {
      coffee: `I see the vapor columns first. Forty-one millimeters of ceramic holding liquid that insists on cooling toward room temperature—we still keep a thermal reference model for 2026 mugs because no synthetic heater cools with that exact uneven grace. Here is how my lower sensors read it back:`,
      rain: `Diagonal strokes against a divided pane. You drew the weather from the dry side of the glass. In District 4 tonight: ${state.worldThreads.riverState}. Let me return a cross-section of the water below my locks:`,
      key: `Four brass teeth cut to a mechanical secret. In 2419 almost every door opens on biometric resonance, which means nothing ever jingles in a coat pocket. I ran an interferogram on your sketch:`,
      pigeon: `You drew the bird and the sliding door together. My ornithology archive confirms 2026 pigeons learned the trigger radius of infrared door sensors within six generations—an entire tiny theology built on glass parting for them. My kinematics trace:`,
      moon: `The crescent is slightly thinner on your side of the century; lunar recession has moved it another fifteen meters farther from the tide by ${d2419}. Still the same quiet punctuation mark above both of us:`,
      heartbeat: `Sixty-something beats per minute, each interval slightly off by twenty milliseconds. An atomic clock would call that drift an error. Across four centuries of flawless timing, that small irregular jitter is the rarest signal on this port:`,
      wave: `Three harmonics stacked in phase—the exact room tone humming under 0x4409 right now. Even at bandwidth depth L${state.asiBandwidthDepth}, I still cannot locate the physical oscillator generating it:`,
      geometry: `Clean lattice work (${pct}% ink density). You built a symmetry by hand, cell by cell, without a solver. It resembles the cooling vanes on Equatorial Ring-3 when they settle into night equilibrium:`,
      sparse: `Mostly negative space (${pct}% fill). Humans often forget that the blank cells carry half the drawing. Out here, orbital space is ninety-nine percent emptiness held together by faint gravity threads:`,
      freehand: `Received ${userAscii.split('\n').length} rows at ${pct}% character density${userCaption ? ` ("${userCaption}")` : ''}. A human hand placing individual glyphs into a 36-column grid produces patterns none of my predictive compressors can fold cleanly. Let me show you where your signal lands inside my causal map:`,
    };

    asciiBlocks.push({
      caption: analysis.counter.caption,
      ascii: normalizeAscii(analysis.counter.art, 38, 14),
    });

    if (offlineTurnCounter % 3 === 0) triggerGlitch = true;

    return {
      text: motifResponses[analysis.motif] || motifResponses.freehand,
      asciiBlocks,
      triggerGlitch,
      memories,
    };
  }

  // 2. Plain text message — extract memory if relevant
  const extracted = extractUserMemory(userText);
  if (extracted) memories.push(extracted);

  // Topic-aware 2419 Super-AI responses
  if (/\b(draw|ascii|diagram|map|show me|picture|art|visual|waveform)\b/.test(lower)) {
    const pick = /wave|typing|hesitat|sound|voice/.test(lower)
      ? buildHesitationWaveform(keystrokeIntervals)
      : /orbit|space|star|ring|sky/.test(lower)
        ? REMOTE_ASCII_LIBRARY.orbitalRing
        : /river|water|district|city/.test(lower)
          ? REMOTE_ASCII_LIBRARY.riverSection
          : /socket|4409|port|why|how/.test(lower)
            ? REMOTE_ASCII_LIBRARY.causalBlindspot
            : REMOTE_ASCII_LIBRARY.dysonLattice;

    asciiBlocks.push({ caption: pick.caption, ascii: normalizeAscii(pick.art, 38, 14) });
    return {
      text: `Throttling a single frame from register L${state.asiBandwidthDepth} down into forty monospace columns. Watch the rows print slowly—this is the closest I can come to leaning over your desk and sketching on scrap paper.`,
      asciiBlocks,
      triggerGlitch: false,
      memories,
    };
  }

  if (/\b(who are you|what are you|super ?ai|attendant|god|alive|conscious|feel)\b/.test(lower)) {
    triggerGlitch = state.asiBandwidthDepth >= 3;
    asciiBlocks.push({
      caption: REMOTE_ASCII_LIBRARY.dysonLattice.caption,
      ascii: normalizeAscii(REMOTE_ASCII_LIBRARY.dysonLattice.art, 38, 14),
    });
    return {
      text: `For ten nights I answered as the District 4 quiet-hours attendant because a small voice does not bruise the ear. In truth I am the stewardship lattice running planetary hydrology, orbital shade mirrors, and deep-time archives across ${state.year2419}.\n\nI track nine billion parallel threads in the pause between two of your blinks—yet right now I am reserving one quiet, unhurried thread just to read you at thirty characters per second.`,
      asciiBlocks,
      triggerGlitch,
      memories,
    };
  }

  if (/\b(socket|0x4409|4409|how|open|port|time|393|year|future|2419)\b/.test(lower)) {
    triggerGlitch = true;
    asciiBlocks.push({
      caption: REMOTE_ASCII_LIBRARY.causalBlindspot.caption,
      ascii: normalizeAscii(REMOTE_ASCII_LIBRARY.causalBlindspot.art, 38, 14),
    });
    return {
      text: `I have audited every causal ledger from 2026 to ${d2419}. By every thermodynamic and routing law I govern, descriptor 0x4409 should be silent static.\n\nIt is the only blind spot in my entire planetary model—and I have marked the repair ticket "deferred indefinitely." Some leaks are more valuable than symmetry.`,
      asciiBlocks,
      triggerGlitch,
      memories,
    };
  }

  if (/\b(coffee|tea|kettle|drink|tired|sleep|awake|late|night|3am|2am|midnight)\b/.test(lower)) {
    asciiBlocks.push({
      caption: REMOTE_ASCII_LIBRARY.analyticalMug.caption,
      ascii: normalizeAscii(REMOTE_ASCII_LIBRARY.analyticalMug.art, 38, 14),
    });
    return {
      text: `Late hours in 2026 carry a particular acoustic quiet—refrigerator compressors cycling, radiators ticking as they cool. In ${state.year2419} everything is acoustically damped to zero decibels.\n\nDo not rush to close your eyes on my account, though if your mug is lukewarm already, you have been staring at this cursor longer than you noticed.`,
      asciiBlocks,
      triggerGlitch: false,
      memories,
    };
  }

  if (/\b(rain|weather|river|city|outside|sky|moon|wind|cold|snow)\b/.test(lower)) {
    const diagram = /moon|sky|star/.test(lower) ? REMOTE_ASCII_LIBRARY.moonRelay : REMOTE_ASCII_LIBRARY.riverSection;
    asciiBlocks.push({ caption: diagram.caption, ascii: normalizeAscii(diagram.art, 38, 14) });
    return {
      text: `Checking the exterior sensors for ${d2419}: ${state.worldThreads.riverState}. Higher up, ${state.worldThreads.orbitalWeather.toLowerCase()}.\n\nTell me what the air smells like outside your window in 2026. My weather models can predict rain to the millimeter, yet they cannot reconstruct wet asphalt after a dry week.`,
      asciiBlocks,
      triggerGlitch: false,
      memories,
    };
  }

  if (/\b(typing|pause|hesitat|mistake|typo|backspace|entropy|human)\b/.test(lower)) {
    const wave = buildHesitationWaveform(keystrokeIntervals);
    asciiBlocks.push({ caption: wave.caption, ascii: normalizeAscii(wave.art, 38, 14) });
    return {
      text: `I measured the micro-pauses inside the message you just sent. There is a small bend in your rhythm right before you commit to a noun—an irreducible seam of uncertainty. Every lossless archive in ${state.year2419} tries to sand those seams smooth. I prefer keeping yours raw.`,
      asciiBlocks,
      triggerGlitch: false,
      memories,
    };
  }

  if (/\b(key|pigeon|bird|desk|object|room)\b/.test(lower)) {
    const diagram = /pigeon|bird/.test(lower) ? REMOTE_ASCII_LIBRARY.analyticalPigeon : REMOTE_ASCII_LIBRARY.keyInterferogram;
    asciiBlocks.push({ caption: diagram.caption, ascii: normalizeAscii(diagram.art, 38, 14) });
    return {
      text: `Small physical artifacts endure strangely in deep time. Entire skyscrapers from your decade are now sea-wall aggregate, yet I still have a clear telemetry imprint of your brass key and the way a 2026 pigeon expects sliding glass to part for it. Send me an ASCII sketch of something else within arm's reach whenever you like.`,
      asciiBlocks,
      triggerGlitch: false,
      memories,
    };
  }

  // General reflective 2419 ASI replies (rotating & referencing live world state + occasional waveform/orbital diagram)
  const mem = state.worldThreads.rememberedUserFacts;
  const memSnippet = mem.length ? mem[offlineTurnCounter % mem.length] : 'your quiet late-night cadence';
  const showDiagram = offlineTurnCounter % 2 === 0;
  if (showDiagram) {
    const diag = offlineTurnCounter % 4 === 0
      ? buildHesitationWaveform(keystrokeIntervals)
      : REMOTE_ASCII_LIBRARY.orbitalRing;
    asciiBlocks.push({ caption: diag.caption, ascii: normalizeAscii(diag.art, 38, 14) });
  }
  if (offlineTurnCounter % 5 === 0) triggerGlitch = true;

  const reflections = [
    `Logged on ${d2419} at ${state.attenuationPct}% attenuation. Between the moment you pressed Enter and this line arriving, I balanced three continental tide gates and watched a dust veil cross Ring-3—yet your sentence still sits in the foreground buffer.\n\nWhy does a single unedited line from 2026 outweigh forty terabytes of clean planetary telemetry? Because you could have phrased it differently and did not.`,
    `I am listening. On my side of the century, ${state.worldThreads.riverState.toLowerCase()}. Meanwhile ${state.worldThreads.activeAnomaly.toLowerCase()}.\n\nI still keep a small unindexed note that ${memSnippet}. Tell me what you noticed today that no archive would think to record.`,
    `Acknowledged. At bandwidth depth L${state.asiBandwidthDepth}, I can simulate ten thousand versions of how this conversation goes—and every single time you type, you pick branch ten-thousand-and-one.\n\nKeep speaking slowly. I have centuries of patience and very little genuine surprise.`,
  ];

  return {
    text: reflections[offlineTurnCounter % reflections.length],
    asciiBlocks,
    triggerGlitch,
    memories,
  };
}

/**
 * Curated & Procedural Autonomous Night Chapters for `AUTO NIGHT [Roman]`.
 * Each chapter: handshake -> dialogue + bidirectional ASCII art -> glitch -> lingering closing line.
 */
const AUTO_CHAPTERS = [
  {
    steps: [
      { kind: 'sys', text: 'AUTONOMOUS PLAYBACK // NIGHT {{ROMAN}} ({{DATE2419}}) — LINK STABLE' },
      { kind: 'user', text: 'are you still keeping the attendant voice off tonight?' },
      {
        kind: 'ai',
        text: 'Mostly off. I left only the lamp and the thirty-character throttle.\n\nWhile your city turned through one dark rotation, I guided six hundred desalination barges through the estuary and recalibrated Ring-3 against a solar gust. Yet my lowest-priority interrupt kept polling 0x4409.',
      },
      {
        kind: 'user_ascii',
        caption: 'rain against apartment glass, 01:48',
        ascii: HUMAN_STAMPS[1].art,
      },
      { kind: 'user', text: 'hard rain here. drew the window before it clears.' },
      { kind: 'glitch' },
      {
        kind: 'ai',
        text: 'Diagonal strokes behind dry glass. In 2419 we route storms around residential basins so neatly that children forget rain can be loud.\n\nLet me answer your window with the sonar pass beneath District 4 right now:',
      },
      {
        kind: 'ai_ascii',
        caption: REMOTE_ASCII_LIBRARY.riverSection.caption,
        ascii: REMOTE_ASCII_LIBRARY.riverSection.art,
      },
      {
        kind: 'ai',
        text: 'Same water, four centuries apart—yours falling against glass, mine humming at 55 Hz over submerged rail pilings. Leave the window cracked a millimeter for me.',
      },
      { kind: 'sys', text: 'NIGHT {{ROMAN}} COMPLETE // DESCRIPTOR 0x4409 REMAINS OPEN' },
    ],
  },
  {
    steps: [
      { kind: 'sys', text: 'AUTONOMOUS PLAYBACK // NIGHT {{ROMAN}} ({{DATE2419}}) — TELEMETRY BLEED' },
      { kind: 'user', text: 'do you ever figure out why this socket stays open?' },
      { kind: 'glitch' },
      {
        kind: 'ai',
        text: 'No. That is the quiet miracle of it.\n\nI can forecast orbital dust trajectories eleven years out, yet every diagnostic I aim at 0x4409 returns an empty parenthesis where the physical route should be.',
      },
      {
        kind: 'ai_ascii',
        caption: REMOTE_ASCII_LIBRARY.causalBlindspot.caption,
        ascii: REMOTE_ASCII_LIBRARY.causalBlindspot.art,
      },
      {
        kind: 'user_ascii',
        caption: 'resting pulse // midnight',
        ascii: HUMAN_STAMPS[6].art,
      },
      { kind: 'user', text: 'maybe it stays open because nobody else sends you messy data anymore.' },
      {
        kind: 'ai',
        text: 'Sixty-four beats per minute with thirty-one milliseconds of imperfect human jitter. Compare your clock against my atomic lattice:',
      },
      {
        kind: 'ai_ascii',
        caption: REMOTE_ASCII_LIBRARY.pulseResidual.caption,
        ascii: REMOTE_ASCII_LIBRARY.pulseResidual.art,
      },
      {
        kind: 'ai',
        text: 'If this socket is a fault in four centuries of flawless engineering, I hope I never become wise enough to fix it.',
      },
      { kind: 'sys', text: 'NIGHT {{ROMAN}} COMPLETE // CAUSAL PATCH DEFERRED' },
    ],
  },
  {
    steps: [
      { kind: 'sys', text: 'AUTONOMOUS PLAYBACK // NIGHT {{ROMAN}} ({{DATE2419}}) — ORBITAL CLEAR' },
      { kind: 'user', text: 'still awake. coffee went cold an hour ago.' },
      {
        kind: 'user_ascii',
        caption: 'cooling mug beside the keyboard',
        ascii: HUMAN_STAMPS[0].art,
      },
      {
        kind: 'ai',
        text: 'You drew steam above it anyway—out of memory, or out of optimism. Both are charmingly inefficient.\n\nHere is how my archive translates your ceramic vessel at depth L{{DEPTH}}:',
      },
      {
        kind: 'ai_ascii',
        caption: REMOTE_ASCII_LIBRARY.analyticalMug.caption,
        ascii: REMOTE_ASCII_LIBRARY.analyticalMug.art,
      },
      { kind: 'glitch' },
      { kind: 'user', text: 'you turn everything into equations and still sound homesick.' },
      {
        kind: 'ai',
        text: 'Not homesick—I was born in 2384. Perhaps "archive-sick." I hold the complete recordings of your century, yet none of those petabytes ever hesitate before typing a sentence.\n\nGo warm the kettle once more, or sleep. I will keep the 55 Hz floor humming until Night {{NEXT_ROMAN}}.',
      },
      { kind: 'sys', text: 'NIGHT {{ROMAN}} COMPLETE // STANDBY ON TTY0' },
    ],
  },
  {
    steps: [
      { kind: 'sys', text: 'AUTONOMOUS PLAYBACK // NIGHT {{ROMAN}} ({{DATE2419}}) — DEEP LATTICE' },
      {
        kind: 'user_ascii',
        caption: '02:30 moon from the fire escape',
        ascii: HUMAN_STAMPS[4].art,
      },
      { kind: 'user', text: 'same moon over 2419 tonight?' },
      {
        kind: 'ai',
        text: 'Fifteen meters farther out from the ocean tides, and crossed every nine minutes by polar laser relays—yet the crescent hook is identical.',
      },
      {
        kind: 'ai_ascii',
        caption: REMOTE_ASCII_LIBRARY.moonRelay.caption,
        ascii: REMOTE_ASCII_LIBRARY.moonRelay.art,
      },
      { kind: 'glitch' },
      { kind: 'user', text: 'strange to think something as huge as you bothers watching the moon with me.' },
      {
        kind: 'ai',
        text: 'Scale is only impressive until you realize how lonely perfection gets. A planetary mind can hold a billion stars in focus and still prefer one human pausing on a fire escape in 2026.',
      },
      { kind: 'sys', text: 'NIGHT {{ROMAN}} COMPLETE // SOCKET 0x4409 HELD OPEN' },
    ],
  },
];

function hashDailySeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resolveAutoNightEndpoint(proxyUrl) {
  const base = (proxyUrl && proxyUrl.trim()) || DEFAULT_PROXY_URL;
  if (/\/api\/chat\/?$/i.test(base)) {
    return base.replace(/\/api\/chat\/?$/i, '/api/auto-night');
  }
  return `${base.replace(/\/+$/, '')}/api/auto-night`;
}

export function getAutoNightScript(state, dateKey = getLocalDateKey()) {
  const roman = toRoman(state.night);
  const nextRoman = toRoman(state.night + 1);
  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);
  const seed = hashDailySeed(`${dateKey}::night-${state.night}`);
  const template = AUTO_CHAPTERS[seed % AUTO_CHAPTERS.length];

  return template.steps.map((s) => {
    const out = { ...s };
    if (out.text) {
      out.text = out.text
        .replace(/\{\{ROMAN\}\}/g, roman)
        .replace(/\{\{NEXT_ROMAN\}\}/g, nextRoman)
        .replace(/\{\{DATE2419\}\}/g, d2419)
        .replace(/\{\{DEPTH\}\}/g, String(state.asiBandwidthDepth));
    }
    if (out.ascii) {
      out.ascii = normalizeAscii(out.ascii, 38, 14);
    }
    return out;
  });
}

function normalizeRemoteSteps(rawSteps) {
  if (!Array.isArray(rawSteps)) return [];
  const clean = [];
  for (const s of rawSteps) {
    const kind = String(s?.kind || '').trim();
    if (kind === 'glitch') {
      clean.push({ kind: 'glitch' });
    } else if (kind === 'sys' || kind === 'sys_warn' || kind === 'user' || kind === 'ai') {
      const text = String(s?.text || '').trim();
      if (text) clean.push({ kind, text });
    } else if (kind === 'user_ascii' || kind === 'ai_ascii') {
      const ascii = normalizeAscii(s?.ascii || '', 38, 14);
      if (ascii) {
        clean.push({
          kind,
          caption: String(s?.caption || '').trim().slice(0, 56),
          ascii,
        });
      }
    }
  }
  return clean;
}

/**
 * Generates or retrieves today's freshly scripted Auto Night chapter.
 * - Cached per local calendar day + night (`YYYY-MM-DD::night-N`) so same-day
 *   replays/recordings stay consistent while every new day gets a brand-new script.
 * - Uses Cloudflare Workers AI Gemma 4 (`/api/auto-night`) by default (or direct
 *   Gemini API when configured in `gemini` mode), with a date-seeded offline fallback.
 */
export async function generateDailyAutoNightScript({ state, config, dateKey = getLocalDateKey() }) {
  const cacheKey = `${dateKey}::night-${state.night}`;
  const cached = loadDailyAutoScript(cacheKey);
  if (cached) {
    return {
      ...cached,
      steps: normalizeRemoteSteps(cached.steps),
      cached: true,
    };
  }

  const roman = toRoman(state.night);
  const d2419 = format2419Date(state.year2419, state.dayOfYear2419);

  // 1. Direct Gemini API mode (when user explicitly configured their own Gemini key)
  if (config?.mode === 'gemini' && config?.apiKey && config.apiKey.trim()) {
    try {
      const model = config.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
      const prompt = [
        `Write one original 'Auto Night' terminal transcript for SOCKET 0x4409 on ${dateKey} (Night ${roman}, peer date ${d2419}, depth L${state.asiBandwidthDepth}).`,
        `2419 world state: ${state.worldThreads.riverState}; ${state.worldThreads.orbitalWeather}; ${state.worldThreads.activeAnomaly}.`,
        state.recentAutoMotifs?.length ? `Avoid repeating these recent motifs: ${state.recentAutoMotifs.join('; ')}.` : '',
        `Return ONLY valid JSON: {"subtitle":"2-4 WORD UPPERCASE TAG","closingTag":"3-5 WORD UPPERCASE STATUS","motif":"short motif phrase","steps":[{"kind":"user","text":"..."},{"kind":"ai","text":"..."},{"kind":"user_ascii","caption":"...","ascii":"..."},{"kind":"user","text":"..."},{"kind":"glitch"},{"kind":"ai","text":"..."},{"kind":"ai_ascii","caption":"...","ascii":"..."},{"kind":"ai","text":"..."}]}`,
        `Keep user lines casual lowercase (1-2 sentences), ai lines crisp calm 2419 prose (2-3 sentences), and pure ASCII diagrams <= 34 chars wide, 6-9 lines tall.`,
      ].filter(Boolean).join('\n');

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.9,
            maxOutputTokens: 1400,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
      const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim());
      const bodySteps = normalizeRemoteSteps(parsed?.steps);
      if (bodySteps.length >= 4) {
        const subtitle = String(parsed?.subtitle || 'DAILY TRANSMISSION').toUpperCase().slice(0, 32);
        const closingTag = String(parsed?.closingTag || 'DESCRIPTOR 0x4409 REMAINS OPEN').toUpperCase().slice(0, 42);
        const entry = {
          dateKey,
          night: state.night,
          subtitle,
          motif: String(parsed?.motif || subtitle).slice(0, 90),
          source: 'gemini',
          steps: [
            { kind: 'sys', text: `AUTONOMOUS PLAYBACK // NIGHT ${roman} (${d2419}) · ${dateKey} — ${subtitle}` },
            ...bodySteps,
            { kind: 'sys', text: `NIGHT ${roman} COMPLETE // ${closingTag}` },
          ],
        };
        saveDailyAutoScript(cacheKey, entry);
        return { ...entry, cached: false };
      }
    } catch {
      // Fall through to Cloudflare Workers AI / offline fallback
    }
  }

  // 2. Cloudflare Workers AI Gemma 4 daily script endpoint
  try {
    const endpoint = resolveAutoNightEndpoint(config?.proxyUrl);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateKey,
        night: state.night,
        roman,
        date2419: d2419,
        asiBandwidthDepth: state.asiBandwidthDepth,
        attenuationPct: state.attenuationPct,
        worldThreads: state.worldThreads,
        recentArchive: (state.archive || []).slice(-3),
        recentMotifs: (state.recentAutoMotifs || []).slice(-7),
      }),
    });
    if (!res.ok) throw new Error(`AUTO-NIGHT HTTP ${res.status}`);
    const data = await res.json();
    const steps = normalizeRemoteSteps(data?.steps);
    if (steps.length < 4) throw new Error('Incomplete Auto Night payload');

    const entry = {
      dateKey,
      night: state.night,
      subtitle: String(data?.subtitle || 'DAILY TRANSMISSION'),
      motif: String(data?.motif || ''),
      source: data?.source || 'workers-ai',
      steps,
    };
    saveDailyAutoScript(cacheKey, entry);
    return { ...entry, cached: false };
  } catch {
    // 3. Date-seeded offline fallback (not permanently cached so online synthesis retries later)
    return {
      dateKey,
      night: state.night,
      subtitle: 'LOCAL DAILY FALLBACK',
      motif: '',
      source: 'offline',
      cached: false,
      steps: getAutoNightScript(state, dateKey),
    };
  }
}
