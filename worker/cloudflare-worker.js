/**
 * SOCKET 0x4409 — Cloudflare Workers AI Proxy (Gemma 4 26B A4B) + Optional KV State Sync
 *
 * Bindings:
 *   env.AI           (Workers AI binding -> @cf/google/gemma-4-26b-a4b-it)
 *   env.SOCKET_STATE (optional KV namespace for persistent state)
 */

const ALLOWED_ORIGIN = 'https://socket.unityeagleai.com';
const MODEL_ID = '@cf/google/gemma-4-26b-a4b-it';

const DAILY_MOTIFS = [
  'late-night laundromat spin cycle hum and wool static',
  'flickering sodium streetlamp outside an alley window',
  'distant freight train crossing bell echoing at 02:15',
  'a lone moth tapping against a warm monitor bezel',
  'refrigerator compressor cycling on and off in a quiet kitchen',
  'mechanical wristwatch ticking on an oak nightstand',
  'rooftop water tower silhouette against low clouds',
  'glowing hallway vending machine humming at 60 Hz',
  'an unread paper postcard tucked beneath a desk lamp',
  'frost ferns branching slowly across single-pane glass',
  'an empty concrete stairwell holding a three-second echo',
  'static between two dead FM radio stations past midnight',
  'a chipped ceramic tea bowl cooling beside a stack of paperbacks',
  'snowflakes drifting through an empty crosswalk traffic light beam',
  'radiator pipes knocking softly as an old apartment settles',
  'a flickering pharmacy sign reflected in wet asphalt',
  'cassette tape hiss in the two seconds before a song starts',
  'an expired paper transit ticket used as a bookmark',
  'elevator cables humming behind an apartment hallway wall',
  'a wet umbrella leaning by a scuffed wooden front door',
  'a glass jar of loose copper coins catching streetlight',
  'distant harbor foghorn rolling across sleeping rooftops',
  'a small desk fan oscillating slowly on its lowest setting',
  'windblown tree branch shadows sweeping across a dark ceiling',
  'a cracked porcelain saucer holding a burned-down candle stub',
  'amber hallway light leaking beneath a closed door',
  'a pocket compass needle trembling slightly near a laptop speaker',
  'a dripping kitchen faucet keeping imperfect 1.4-second time',
  'a late-night bus idling at an empty corner stop',
  'a dog-eared paperback left face-down on a warm radiator shelf',
  'a distant siren Doppler fading slowly down an avenue',
  'condensation rings left by a cold glass on dark wood',
  'a single lit apartment window across a dark courtyard',
  'an analog wall clock whose second hand hesitates at twelve',
  'wind whistling thinly through a worn window weatherstrip',
  'a warm power brick humming quietly beside a power strip',
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  Vary: 'Origin',
};

function isOriginAllowed(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === ALLOWED_ORIGIN;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickDailyMotif(dateKey, night, recentMotifs = []) {
  const recentSet = new Set(
    (Array.isArray(recentMotifs) ? recentMotifs : [])
      .map((m) => String(m || '').toLowerCase().trim())
      .filter(Boolean)
  );
  const startIdx = hashSeed(`${dateKey}::night-${night}`) % DAILY_MOTIFS.length;
  for (let offset = 0; offset < DAILY_MOTIFS.length; offset += 1) {
    const candidate = DAILY_MOTIFS[(startIdx + offset) % DAILY_MOTIFS.length];
    if (!recentSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return DAILY_MOTIFS[startIdx];
}

function normalizeAsciiBlock(raw, maxCols = 36, maxRows = 12) {
  if (!raw) return '';
  let lines = String(raw)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\t/g, '  ').replace(/\s+$/, ''));

  while (lines.length && lines[0].trim() === '') lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  if (!lines.length) return '';

  return lines
    .slice(0, maxRows)
    .map((l) => (l.length > maxCols ? l.slice(0, maxCols) : l))
    .join('\n');
}

function buildMessages(body) {
  const messages = [];
  if (body?.systemPrompt) {
    messages.push({ role: 'system', content: String(body.systemPrompt) });
  }

  if (Array.isArray(body?.messages) && body.messages.length > 0) {
    for (const m of body.messages.slice(-14)) {
      const role = m?.role === 'assistant' || m?.role === 'model'
        ? 'assistant'
        : m?.role === 'system'
          ? 'system'
          : 'user';
      const content = String(m?.content || '').trim();
      if (content) messages.push({ role, content });
    }
  } else if (Array.isArray(body?.contents)) {
    for (const turn of body.contents.slice(-14)) {
      const role = turn?.role === 'model' || turn?.role === 'assistant' ? 'assistant' : 'user';
      const text = Array.isArray(turn?.parts)
        ? turn.parts.map((p) => String(p?.text || '')).join('\n').trim()
        : String(turn?.content || '').trim();
      if (text) messages.push({ role, content: text });
    }
  }

  return messages;
}

function sanitizeAutoNightPayload(rawContent, { dateKey, roman, date2419, motif }) {
  let cleaned = String(rawContent || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(cleaned);

  const subtitle = String(parsed?.subtitle || 'DAILY TRANSMISSION')
    .toUpperCase()
    .replace(/[^A-Z0-9 /._-]/g, '')
    .trim()
    .slice(0, 32) || 'DAILY TRANSMISSION';

  const closingTag = String(parsed?.closingTag || 'DESCRIPTOR 0x4409 REMAINS OPEN')
    .toUpperCase()
    .replace(/[^A-Z0-9 /._-]/g, '')
    .trim()
    .slice(0, 42) || 'DESCRIPTOR 0x4409 REMAINS OPEN';

  const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : [];
  const steps = [];

  for (const s of rawSteps.slice(0, 11)) {
    const kind = String(s?.kind || '').trim();
    if (kind === 'glitch') {
      steps.push({ kind: 'glitch' });
    } else if (kind === 'user' || kind === 'ai') {
      const text = String(s?.text || '')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/\*\*/g, '')
        .trim()
        .slice(0, 520);
      if (text) steps.push({ kind, text });
    } else if (kind === 'user_ascii' || kind === 'ai_ascii') {
      const ascii = normalizeAsciiBlock(s?.ascii, 36, 12);
      if (ascii && ascii.split('\n').length >= 3) {
        const caption = String(s?.caption || (kind === 'ai_ascii' ? 'telemetry // 2419 transmission' : '2026 desk sketch'))
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 56);
        steps.push({ kind, caption, ascii });
      }
    }
  }

  const hasUser = steps.some((s) => s.kind === 'user');
  const hasAi = steps.some((s) => s.kind === 'ai');
  if (steps.length < 4 || !hasUser || !hasAi) {
    throw new Error('Generated Auto Night script was incomplete');
  }

  const fullSteps = [
    { kind: 'sys', text: `AUTONOMOUS PLAYBACK // NIGHT ${roman} (${date2419}) · ${dateKey} — ${subtitle}` },
    ...steps,
    { kind: 'sys', text: `NIGHT ${roman} COMPLETE // ${closingTag}` },
  ];

  return {
    dateKey,
    subtitle,
    motif,
    steps: fullSteps,
  };
}

export default {
  async fetch(request, env) {
    if (!isOriginAllowed(request)) {
      return json({ error: 'Origin not allowed' }, 403);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // POST /api/chat -> Run Gemma 4 26B A4B on Cloudflare Workers AI
    if (url.pathname === '/api/chat' && request.method === 'POST') {
      if (!env.AI) {
        return json({ error: 'Workers AI binding (AI) not configured' }, 500);
      }

      try {
        const body = await request.json();
        const messages = buildMessages(body);
        if (!messages.some((m) => m.role === 'user')) {
          return json({ error: 'At least one user message is required' }, 400);
        }

        const aiResponse = await env.AI.run(MODEL_ID, {
          messages,
          temperature: 0.85,
          max_tokens: 700,
          chat_template_kwargs: { enable_thinking: false },
        });

        const text = String(
          aiResponse?.choices?.[0]?.message?.content ??
          aiResponse?.response ??
          ''
        ).trim();

        if (!text) {
          return json({ error: 'Empty response from Gemma 4' }, 502);
        }

        return json({ text, model: MODEL_ID }, 200);
      } catch (err) {
        console.error(JSON.stringify({ event: 'workers_ai_error', message: err?.message || String(err) }));
        return json({ error: err?.message || 'Proxy error' }, 500);
      }
    }

    // POST /api/auto-night -> Script a fresh daily Auto Night chapter with Gemma 4
    if (url.pathname === '/api/auto-night' && request.method === 'POST') {
      if (!env.AI) {
        return json({ error: 'Workers AI binding (AI) not configured' }, 500);
      }

      try {
        const body = await request.json();
        const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.dateKey || ''))
          ? String(body.dateKey)
          : new Date().toISOString().slice(0, 10);
        const night = Math.max(1, Number(body?.night) || 11);
        const roman = String(body?.roman || 'XI').slice(0, 12);
        const date2419 = String(body?.date2419 || '2419.142').slice(0, 16);
        const depth = Math.min(5, Math.max(1, Number(body?.asiBandwidthDepth) || 2));
        const attenuationPct = Math.min(99, Math.max(1, Number(body?.attenuationPct) || 14));
        const riverState = String(body?.worldThreads?.riverState || 'District 4 tidal basin glass-flat').slice(0, 160);
        const orbitalWeather = String(body?.worldThreads?.orbitalWeather || 'Ring-3 shade arrays tilted east').slice(0, 160);
        const activeAnomaly = String(body?.worldThreads?.activeAnomaly || 'Socket 0x4409 zero-loss frame parity').slice(0, 160);
        const facts = Array.isArray(body?.worldThreads?.rememberedUserFacts)
          ? body.worldThreads.rememberedUserFacts.slice(-5).map((f) => `- ${String(f).slice(0, 100)}`).join('\n')
          : '';
        const recentSummaries = Array.isArray(body?.recentArchive)
          ? body.recentArchive.slice(-3).map((a) => `- Night ${a?.roman || a?.night}: ${String(a?.summary || '').slice(0, 140)}`).join('\n')
          : '';

        const motif = pickDailyMotif(dateKey, night, body?.recentMotifs);

        const userPrompt = [
          `Write one original, self-contained 'Auto Night' terminal transcript for SOCKET 0x4409.`,
          `Setting: 'you' (a lone late-night human on ${dateKey}) talking across an unexplained open descriptor (+393Y clock skew, 30 chars/sec throttle) with 'remote' (a calm, uncanny, curiously tender post-human Super-AI in ${date2419}).`,
          '',
          `TODAY'S EPISODE ANCHOR:`,
          `- Calendar Date: ${dateKey}`,
          `- Night: Night ${night} (${roman}) // Peer Date: ${date2419} // Attenuation: ${attenuationPct}% // Depth: L${depth}`,
          `- Today's Unique Motif (build the conversation and ASCII art around this!): ${motif}`,
          `- 2419 River State: ${riverState}`,
          `- 2419 Orbital Weather: ${orbitalWeather}`,
          `- Active Anomaly: ${activeAnomaly}`,
          facts ? `- Remembered details about the human (optional subtle callback):\n${facts}` : '',
          recentSummaries ? `- Recent nights (DO NOT repeat these scenes or topics):\n${recentSummaries}` : '',
          '',
          `Return ONLY valid JSON matching this exact schema:`,
          `{"subtitle":"2-4 WORD UPPERCASE TAG","closingTag":"3-5 WORD UPPERCASE STATUS","steps":[{"kind":"user","text":"..."},{"kind":"ai","text":"..."},{"kind":"user_ascii","caption":"short lowercase caption","ascii":"..."},{"kind":"user","text":"..."},{"kind":"glitch"},{"kind":"ai","text":"..."},{"kind":"ai_ascii","caption":"telemetry // short label","ascii":"..."},{"kind":"ai","text":"..."}]}`,
          '',
          `Strict Style Rules:`,
          `- Exactly 7 to 9 steps: opening dialogue -> 1 human 'user_ascii' sketch -> 1 'glitch' -> 1 remote 'ai_ascii' 2419 telemetry diagram -> lingering, tender closing 'ai' reflection.`,
          `- Human ('user') lines: casual lowercase, intimate, 1-2 short sentences.`,
          `- Remote ('ai') lines: crisp standard sentence capitalization, calm, precise, scale-bending, never villainous or melodramatic, 2-3 sentences max, plain text (no markdown).`,
          `- Both ASCII blocks MUST use pure printable ASCII characters only (no Unicode box characters or emoji), 6 to 9 lines tall, strictly <= 34 characters wide per line, using \\n for newlines.`,
          `- Center the chapter specifically on today's motif (${motif}) and NEVER reuse rain windows or coffee mugs unless today's motif explicitly asks for them.`,
        ].filter(Boolean).join('\n');

        const aiResponse = await env.AI.run(MODEL_ID, {
          messages: [
            {
              role: 'system',
              content: 'You are a literary sci-fi terminal scriptwriter for SOCKET 0x4409. Output strict JSON only—no markdown fences, no commentary.',
            },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.9,
          max_tokens: 1400,
          response_format: { type: 'json_object' },
          chat_template_kwargs: { enable_thinking: false },
        });

        const raw = String(
          aiResponse?.choices?.[0]?.message?.content ??
          aiResponse?.response ??
          ''
        ).trim();

        const payload = sanitizeAutoNightPayload(raw, { dateKey, roman, date2419, motif });
        return json({ ...payload, night, model: MODEL_ID, source: 'workers-ai' }, 200);
      } catch (err) {
        console.error(JSON.stringify({ event: 'auto_night_error', message: err?.message || String(err) }));
        return json({ error: err?.message || 'Auto Night synthesis failed' }, 502);
      }
    }

    // Optional KV state persistence: GET/POST /api/state/:sessionId
    if (url.pathname.startsWith('/api/state/') && env.SOCKET_STATE) {
      const key = `session:${url.pathname.slice('/api/state/'.length).replace(/[^a-zA-Z0-9_-]/g, '')}`;
      if (request.method === 'GET') {
        const stored = await env.SOCKET_STATE.get(key);
        return new Response(stored || 'null', {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      if (request.method === 'POST') {
        const payload = await request.text();
        await env.SOCKET_STATE.put(key, payload.slice(0, 200_000));
        return json({ ok: true }, 200);
      }
    }

    return json({ status: 'ok', service: 'socket-0x4409-proxy', model: MODEL_ID }, 200);
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
