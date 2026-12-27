# SOCKET 0x4409 — Ongoing 2419 Super-AI Terminal Simulation

A zero-dependency, obsidian 9:16 vertical terminal simulation where a present-day human (`you`, 2026) communicates across an unexplained open descriptor (`SOCKET 0x4409`, `+393Y` clock skew) with a post-human Super Artificial Intelligence (`remote`, 2419).

## Quick Start

Serve the static directory with any HTTP server (no build step required):

```bash
python3 -m http.server 4409
```

## Architecture

- `index.html` & `styles.css`: Mobile-first 9:16 vertical obsidian shell (`#040507` stage / `#090B0E` terminal), 54px top fade dissolve, CRT scanlines, radial vignette, 220ms RGB horizontal glitch drift, and `9:16` / `FULL` toggle.
- `js/audio.js`: Pure Web Audio synthesizer — continuous `55 / 110 / 165 Hz` ambient sine triad, warm triangle keystrokes (`190–245 Hz -> 75 Hz`), crystalline `remote` packet ticks (`980–1120 Hz`), rhythmic ASCII row raster-scan hum + data-chirp, and `1400 Hz` bandpass noise glitch bursts dual-routed to speakers and `MediaStreamAudioDestinationNode`.
- `js/state.js`: Persistent `localStorage` `SimulationState`, Canon Nights I–X Continuity Log ending at Night X (`2026-12-14` / `2419.141`), starting at Night XI (`2419.142`), real-time elapsed idle drift (`idle Xh Ym`), evolving `worldThreads`, and Night archival (`+1 NIGHT`).
- `js/ascii.js`: Strict 40-column ASCII width normalizer, 7 one-tap Quick Stamps (`Coffee Mug`, `Rain Window`, `Brass Key`, `Pigeon`, `Crescent Moon`, `Signal Wave`, `Heartbeat`), curated 2419 Super-AI telemetry diagrams, live keystroke-hesitation waveform generator, and pattern analyzer.
- `js/brain.js`: Live Gemini (`gemini-2.5-flash` / `gemini-2.5-pro`) direct key or serverless proxy integration with `<ascii>`, `<glitch/>`, and `<memory>` structured directive parsing, plus a zero-dependency Built-in Offline ASI Core and `AUTO NIGHT` cinematic chapter playback.
- `js/recorder.js`: Offscreen 9:16 canvas renderer (`720×1280` or `1080×1920`, `30fps`) with full unwrapped monospace ASCII support, raster scan-bar, blinking cursor, scanlines, vignette, RGB glitch displacement, `● REC 9:16`, and `↺ REPLAY REC` hindsight export.
- `worker/cloudflare-worker.js` & `worker/wrangler.toml`: Cloudflare Workers AI proxy running `@cf/google/gemma-4-26b-a4b-it` with CORS locked to `https://socket.unityeagleai.com` and optional KV state persistence.
