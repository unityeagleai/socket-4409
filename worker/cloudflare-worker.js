/**
 * SOCKET 0x4409 — Cloudflare Workers AI Proxy (Gemma 4 26B A4B) + Optional KV State Sync
 *
 * Bindings:
 *   env.AI           (Workers AI binding -> @cf/google/gemma-4-26b-a4b-it)
 *   env.SOCKET_STATE (optional KV namespace for persistent state)
 */

const ALLOWED_ORIGIN = 'https://socket.unityeagleai.com';
const MODEL_ID = '@cf/google/gemma-4-26b-a4b-it';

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
