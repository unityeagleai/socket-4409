/**
 * SOCKET 0x4409 — Optional Cloudflare Worker Gemini Proxy + KV State Sync
 * Deploy to unityeagleai.com to keep GEMINI_API_KEY server-side.
 *
 * Bindings:
 *   env.GEMINI_API_KEY (secret)
 *   env.SOCKET_STATE   (optional KV namespace for persistent state)
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // POST /api/chat -> Forward to Gemini 2.5 Flash/Pro
    if (url.pathname === '/api/chat' && request.method === 'POST') {
      if (!env.GEMINI_API_KEY) {
        return json({ error: 'GEMINI_API_KEY secret not configured' }, 500);
      }

      try {
        const body = await request.json();
        const allowedModels = new Set(['gemini-2.5-flash', 'gemini-2.5-pro']);
        const model = allowedModels.has(body.model) ? body.model : 'gemini-2.5-flash';

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: String(body.systemPrompt || '') }] },
            contents: Array.isArray(body.contents) ? body.contents.slice(-14) : [],
            generationConfig: {
              temperature: 0.85,
              maxOutputTokens: 560,
            },
          }),
        });

        const data = await upstream.json();
        if (!upstream.ok) {
          return json({ error: data?.error?.message || `Gemini HTTP ${upstream.status}` }, upstream.status);
        }

        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
        return json({ text, model }, 200);
      } catch (err) {
        return json({ error: err.message || 'Proxy error' }, 500);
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

    return json({ status: 'ok', service: 'socket-0x4409-proxy' }, 200);
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
