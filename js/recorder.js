/**
 * SOCKET 0x4409 — 9:16 Offscreen Canvas Renderer & MediaRecorder Video Exporter
 * Mirrors the exact terminal chrome, scrolled messages, unwrapped monospace ASCII art,
 * blinking cursor, 54px top fade dissolve, scanlines, vignette, and RGB glitch drift.
 */

import { toRoman } from './state.js';

const COLORS = {
  bg: '#090B0E',
  border: '#222A32',
  chromeMuted: '#606E7A',
  chromeAccent: '#72B2A0',
  sysText: '#707E8A',
  sysWarn: '#C49466',
  ts: '#54606C',
  youTag: '#D6A676',
  youBody: '#EAE5DA',
  remoteTag: '#6EBAA6',
  remoteBody: '#B6E0D4',
  recRed: '#D96B6B',
};

const FONT_STACK = `'Noto Sans Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace`;

export class TerminalVideoRecorder {
  constructor(canvas, audioEngine, getRenderSnapshot, onStateChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.audio = audioEngine;
    this.getRenderSnapshot = getRenderSnapshot;
    this.onStateChange = onStateChange;

    this.width = 720;
    this.height = 1280;
    this.isRecording = false;
    this.startTimeMs = 0;
    this.rafId = null;
    this.mediaRecorder = null;
    this.chunks = [];
    this.lastBlobUrl = null;
    this.lastFilename = null;
    this.mimeType = 'video/webm';
    this.ext = 'webm';
    this._stopResolver = null;
  }

  setResolution(resStr) {
    if (resStr === '1080x1920') {
      this.width = 1080;
      this.height = 1920;
    } else {
      this.width = 720;
      this.height = 1280;
    }
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  pickMimeType() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
      return { mime: 'video/webm', ext: 'webm' };
    }
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch {
        // continue
      }
    }
    return { mime: '', ext: 'webm' };
  }

  getElapsedLabel() {
    if (!this.isRecording) return '00:00';
    const secs = Math.max(0, Math.floor((Date.now() - this.startTimeMs) / 1000));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  start(nightNumber) {
    if (this.isRecording) return false;
    if (typeof MediaRecorder === 'undefined' || !this.canvas.captureStream) {
      return false;
    }

    this.audio.ensureInit();
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    const picked = this.pickMimeType();
    this.mimeType = picked.mime;
    this.ext = picked.ext;
    this.chunks = [];
    this.isRecording = true;
    this.startTimeMs = Date.now();
    this._recordingNight = nightNumber;

    // Render frame 0 before captureStream begins
    this.renderFrame();

    const videoStream = this.canvas.captureStream(30);
    const audioStream = this.audio.getRecordStream();
    const combinedTracks = [...videoStream.getVideoTracks()];
    if (audioStream) {
      combinedTracks.push(...audioStream.getAudioTracks());
    }
    const combinedStream = new MediaStream(combinedTracks);

    const options = this.mimeType
      ? { mimeType: this.mimeType, videoBitsPerSecond: this.width >= 1080 ? 5_500_000 : 3_000_000 }
      : { videoBitsPerSecond: 3_000_000 };

    try {
      this.mediaRecorder = new MediaRecorder(combinedStream, options);
    } catch {
      this.mediaRecorder = new MediaRecorder(combinedStream);
    }

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };

    this.mediaRecorder.onstop = () => {
      this._finalizeRecording();
    };

    this.mediaRecorder.start(250);
    this._loop();
    this.onStateChange?.({ recording: true, elapsed: '00:00', hasVideo: Boolean(this.lastBlobUrl) });
    return true;
  }

  stop() {
    if (!this.isRecording) return Promise.resolve(null);
    return new Promise((resolve) => {
      this._stopResolver = resolve;
      this.isRecording = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      try {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        } else {
          this._finalizeRecording();
        }
      } catch {
        this._finalizeRecording();
      }
    });
  }

  _finalizeRecording() {
    const blobType = this.mimeType || 'video/webm';
    const blob = new Blob(this.chunks, { type: blobType });
    let result = null;

    if (blob.size > 0) {
      if (this.lastBlobUrl) URL.revokeObjectURL(this.lastBlobUrl);
      this.lastBlobUrl = URL.createObjectURL(blob);
      this.lastFilename = `socket_4409_night${this._recordingNight || 11}_terminal.${this.ext}`;
      this.downloadLastVideo();
      result = { url: this.lastBlobUrl, filename: this.lastFilename, size: blob.size };
    }

    this.onStateChange?.({
      recording: false,
      elapsed: '00:00',
      hasVideo: Boolean(this.lastBlobUrl),
      filename: this.lastFilename,
    });

    if (this._stopResolver) {
      const r = this._stopResolver;
      this._stopResolver = null;
      r(result);
    }
  }

  downloadLastVideo() {
    if (!this.lastBlobUrl || !this.lastFilename) return false;
    const a = document.createElement('a');
    a.href = this.lastBlobUrl;
    a.download = this.lastFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  _loop() {
    if (!this.isRecording) return;
    this.renderFrame();
    this.onStateChange?.({
      recording: true,
      elapsed: this.getElapsedLabel(),
      hasVideo: Boolean(this.lastBlobUrl),
    });
    this.rafId = requestAnimationFrame(() => this._loop());
  }

  /**
   * Renders one complete 9:16 terminal frame to the offscreen canvas.
   * Uses horizontal and vertical safe-area insets so that when social players
   * (e.g., X full-screen on 19.5:9 / 20:9 phones) aspect-fill a 9:16 video and
   * overlay the OS status bar, no header, footer, text, or ASCII art clips off-screen.
   */
  renderFrame() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const S = W / 720; // Scale factor (1.0 for 720x1280, 1.5 for 1080x1920)
    const snap = this.getRenderSnapshot();
    const now = performance.now();

    // Exact 9:16 frame with mobile full-screen safe-area margins:
    // - padX (88*S = 12.2% per side) clears horizontal center-crop on 19.5:9/20:9/21:9
    //   displays plus edge UI handles in X's full-screen vertical video player.
    // - safeTop (80*S = 6.25%) places the header cleanly below the phone status bar / Dynamic Island.
    // - safeBottom (48*S = 3.75%) keeps the footer above rounded corners / home indicator.
    const safeTop = Math.round(80 * S);
    const safeBottom = Math.round(48 * S);
    const headerH = Math.round(64 * S);
    const footerH = Math.round(56 * S);
    const padX = Math.round(88 * S);
    const contentW = W - padX * 2;
    const viewTop = safeTop + headerH;
    const viewBottom = H - safeBottom - footerH;
    const viewH = viewBottom - viewTop;

    // 1. Background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Build visual layout lines for all visible messages
    const bodyFontSize = Math.round(18 * S);
    const bodyLineH = Math.round(27 * S);
    const sysFontSize = Math.round(15.5 * S);
    const sysLineH = Math.round(23 * S);
    const metaFontSize = Math.round(15 * S);
    const metaLineH = Math.round(22 * S);
    const captionFontSize = Math.round(14.5 * S);
    const captionLineH = Math.round(20 * S);
    const blockGap = Math.round(18 * S);

    // Compute exact ASCII font size so 42 columns ALWAYS fit within contentW - 24*S
    let asciiFontSize = Math.round(14 * S);
    ctx.font = `400 ${asciiFontSize}px ${FONT_STACK}`;
    const charW = ctx.measureText('M').width || asciiFontSize * 0.6;
    const maxAsciiBoxW = contentW - Math.round(24 * S);
    if (charW * 42 > maxAsciiBoxW) {
      asciiFontSize = Math.max(9, Math.floor(asciiFontSize * (maxAsciiBoxW / (charW * 42))));
    }
    const asciiLineH = Math.round(asciiFontSize * 1.18);

    const drawOps = [];
    let cursorY = 0;

    for (const block of snap.blocks) {
      if (block.kind === 'sys' || block.kind === 'sys_warn') {
        ctx.font = `400 ${sysFontSize}px ${FONT_STACK}`;
        const wrapped = this._wrapText(ctx, block.text || '', contentW);
        for (const line of wrapped) {
          drawOps.push({
            type: 'sys',
            warn: block.kind === 'sys_warn',
            text: line,
            y: cursorY,
            lineH: sysLineH,
            fontSize: sysFontSize,
          });
          cursorY += sysLineH;
        }
        cursorY += Math.round(10 * S);
        continue;
      }

      const isUser = block.kind === 'user' || block.kind === 'user_ascii';
      const isAscii = block.kind === 'user_ascii' || block.kind === 'ai_ascii';
      const tag = isUser ? 'you' : 'remote';

      // Meta row (timestamp + tag)
      drawOps.push({
        type: 'meta',
        ts: block.ts || '',
        tag,
        isUser,
        y: cursorY,
        lineH: metaLineH,
        fontSize: metaFontSize,
      });
      cursorY += metaLineH;

      if (isAscii) {
        const rows = (block.visibleAscii ?? block.ascii ?? '').split('\n');
        const boxPadY = Math.round(10 * S);
        const boxH = Math.max(1, rows.length) * asciiLineH + boxPadY * 2;
        drawOps.push({
          type: 'ascii_box',
          isUser,
          rows,
          activeRowIndex: block.isAnimating ? rows.length - 1 : -1,
          y: cursorY + Math.round(4 * S),
          height: boxH,
          boxPadY,
          fontSize: asciiFontSize,
          lineH: asciiLineH,
        });
        cursorY += boxH + Math.round(8 * S);

        if (block.caption && !block.isAnimating) {
          ctx.font = `400 ${captionFontSize}px ${FONT_STACK}`;
          const capLines = this._wrapText(ctx, `// ${block.caption}`, contentW);
          for (const cl of capLines) {
            drawOps.push({
              type: 'caption',
              isUser,
              text: cl,
              y: cursorY,
              fontSize: captionFontSize,
              lineH: captionLineH,
            });
            cursorY += captionLineH;
          }
        }
        cursorY += blockGap;
      } else {
        ctx.font = `400 ${bodyFontSize}px ${FONT_STACK}`;
        const textToRender = block.visibleText ?? block.text ?? '';
        const paragraphs = textToRender.split('\n');
        const allLines = [];
        const bodyWrapW = contentW - Math.round(14 * S);
        for (const p of paragraphs) {
          if (p === '') {
            allLines.push('');
          } else {
            allLines.push(...this._wrapText(ctx, p, bodyWrapW));
          }
        }
        if (allLines.length === 0) allLines.push('');

        allLines.forEach((line, idx) => {
          const isLast = idx === allLines.length - 1;
          drawOps.push({
            type: 'body',
            isUser,
            text: line,
            y: cursorY,
            fontSize: bodyFontSize,
            lineH: bodyLineH,
            showCursor: Boolean(block.isAnimating && isLast),
          });
          cursorY += bodyLineH;
        });
        cursorY += blockGap;
      }
    }

    const totalContentH = cursorY + Math.round(20 * S);
    const topPadding = Math.round(48 * S);
    const scrollOffset = Math.max(0, totalContentH + topPadding - viewH);

    // 3. Draw Messages (clipped to viewport, with optional horizontal RGB glitch displacement)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, viewTop, W, viewH);
    ctx.clip();

    const glitchOn = Boolean(snap.glitchActive);
    const glitchDx = glitchOn ? (Math.random() < 0.5 ? -5 : 5) * S : 0;

    const drawPass = (offsetX, overrideColor, alpha = 1.0) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const op of drawOps) {
        const y = viewTop + topPadding + op.y - scrollOffset;
        if (y + (op.height || op.lineH) < viewTop - 20 || y > viewBottom + 20) continue;

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;

        if (op.type === 'sys') {
          ctx.font = `400 ${op.fontSize}px ${FONT_STACK}`;
          ctx.fillStyle = overrideColor || (op.warn ? COLORS.sysWarn : COLORS.sysText);
          ctx.textBaseline = 'top';
          ctx.fillText(op.text, padX + offsetX, y);
        } else if (op.type === 'meta') {
          ctx.font = `400 ${op.fontSize}px ${FONT_STACK}`;
          ctx.textBaseline = 'top';
          ctx.fillStyle = overrideColor || COLORS.ts;
          const tsText = op.ts ? `[${op.ts}] ` : '';
          ctx.fillText(tsText, padX + offsetX, y);
          const tsW = ctx.measureText(tsText).width;
          ctx.font = `700 ${op.fontSize}px ${FONT_STACK}`;
          ctx.fillStyle = overrideColor || (op.isUser ? COLORS.youTag : COLORS.remoteTag);
          ctx.fillText(op.tag, padX + tsW + offsetX, y);
        } else if (op.type === 'body') {
          ctx.font = `400 ${op.fontSize}px ${FONT_STACK}`;
          ctx.textBaseline = 'top';
          ctx.fillStyle = overrideColor || (op.isUser ? COLORS.youBody : COLORS.remoteBody);
          if (!op.isUser && !overrideColor) {
            ctx.shadowColor = 'rgba(110, 186, 166, 0.28)';
            ctx.shadowBlur = 12 * S;
          }
          ctx.fillText(op.text, padX + offsetX, y);

          if (op.showCursor && !overrideColor && Math.floor(now / 450) % 2 === 0) {
            const lineW = ctx.measureText(op.text).width;
            const curW = Math.round(10 * S);
            const curH = Math.round(19 * S);
            const curX = Math.min(padX + lineW + Math.round(4 * S), padX + contentW - curW);
            ctx.fillStyle = op.isUser ? COLORS.youTag : COLORS.remoteTag;
            ctx.fillRect(curX, y + Math.round(2 * S), curW, curH);
          }
        } else if (op.type === 'ascii_box') {
          if (!overrideColor) {
            ctx.fillStyle = 'rgba(15, 20, 25, 0.72)';
            ctx.fillRect(padX + offsetX, y, contentW, op.height);
            ctx.fillStyle = op.isUser ? 'rgba(214, 166, 118, 0.62)' : 'rgba(110, 186, 166, 0.65)';
            ctx.fillRect(padX + offsetX, y, Math.round(3 * S), op.height);
          }

          ctx.font = `400 ${op.fontSize}px ${FONT_STACK}`;
          ctx.textBaseline = 'top';
          const textX = padX + Math.round(12 * S) + offsetX;

          op.rows.forEach((rowStr, rIdx) => {
            const ry = y + op.boxPadY + rIdx * op.lineH;
            if (!overrideColor && rIdx === op.activeRowIndex) {
              ctx.fillStyle = op.isUser ? 'rgba(214, 166, 118, 0.16)' : 'rgba(110, 186, 166, 0.18)';
              ctx.fillRect(padX + Math.round(4 * S), ry, contentW - Math.round(8 * S), op.lineH);
            }
            ctx.fillStyle = overrideColor || (op.isUser ? COLORS.youBody : COLORS.remoteBody);
            if (!op.isUser && !overrideColor) {
              ctx.shadowColor = 'rgba(110, 186, 166, 0.25)';
              ctx.shadowBlur = 10 * S;
            } else {
              ctx.shadowColor = 'transparent';
              ctx.shadowBlur = 0;
            }
            ctx.fillText(rowStr, textX, ry);
          });
        } else if (op.type === 'caption') {
          ctx.font = `400 ${op.fontSize}px ${FONT_STACK}`;
          ctx.textBaseline = 'top';
          ctx.fillStyle = overrideColor || (op.isUser ? 'rgba(234, 229, 218, 0.62)' : 'rgba(182, 224, 212, 0.66)');
          ctx.fillText(op.text, padX + offsetX, y);
        }
      }
      ctx.restore();
    };

    if (glitchOn) {
      drawPass(glitchDx - 3 * S, 'rgba(217, 107, 107, 0.55)', 0.65);
      drawPass(glitchDx + 3 * S, 'rgba(110, 186, 166, 0.65)', 0.65);
      drawPass(glitchDx, null, 1.0);
    } else {
      drawPass(0, null, 1.0);
    }

    // 4. 54px (scaled) Top Fade Dissolve
    const fadeH = Math.round(76 * S);
    const fadeGrad = ctx.createLinearGradient(0, viewTop, 0, viewTop + fadeH);
    fadeGrad.addColorStop(0, '#090B0E');
    fadeGrad.addColorStop(0.42, 'rgba(9, 11, 14, 0.84)');
    fadeGrad.addColorStop(1, 'rgba(9, 11, 14, 0)');
    ctx.fillStyle = fadeGrad;
    ctx.fillRect(0, viewTop, W, fadeH);

    ctx.restore();

    // 5. Header Bar (inset below safeTop so OS status bar / notch never overlaps)
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, viewTop);
    ctx.fillStyle = COLORS.border;
    ctx.fillRect(0, viewTop - Math.round(1.5 * S), W, Math.round(1.5 * S));

    const hdrFont = Math.round(15.5 * S);
    ctx.font = `700 ${hdrFont}px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    const hdrY = safeTop + headerH / 2;

    // Pulsing dot
    ctx.fillStyle = this.isRecording ? COLORS.recRed : COLORS.chromeAccent;
    ctx.fillText('●', padX, hdrY);

    ctx.fillStyle = COLORS.chromeAccent;
    const roman = toRoman(snap.night);
    ctx.fillText(`TTY0 // SOCKET 0x4409 [${roman}]`, padX + Math.round(18 * S), hdrY);

    const rightText = this.isRecording ? `REC ${this.getElapsedLabel()}` : 'OPEN // +393Y';
    ctx.font = `600 ${Math.round(15 * S)}px ${FONT_STACK}`;
    ctx.fillStyle = this.isRecording ? COLORS.recRed : COLORS.chromeMuted;
    const rightW = ctx.measureText(rightText).width;
    ctx.fillText(rightText, W - padX - rightW, hdrY);

    // 6. Footer Bar (inset above safeBottom so bottom chrome / home bar clears it)
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, viewBottom, W, H - viewBottom);
    ctx.fillStyle = COLORS.border;
    ctx.fillRect(0, viewBottom, W, Math.round(1.5 * S));

    const ftrFont = Math.round(14.5 * S);
    ctx.font = `400 ${ftrFont}px ${FONT_STACK}`;
    ctx.fillStyle = COLORS.chromeMuted;
    ctx.textBaseline = 'middle';
    const ftrY = viewBottom + footerH / 2;
    ctx.fillText('RAW TEXT', padX, ftrY);

    const ftrRight = `UTF-8 // NIGHT ${snap.night}`;
    const ftrRightW = ctx.measureText(ftrRight).width;
    ctx.fillText(ftrRight, W - padX - ftrRightW, ftrY);

    // 7. CRT Scanlines (every 4px scaled)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    const step = Math.max(3, Math.round(4 * S));
    const lineThick = Math.max(1, Math.round(1.2 * S));
    for (let sy = 0; sy < H; sy += step) {
      ctx.fillRect(0, sy, W, lineThick);
    }

    // 8. Subtle Radial Vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.34, W / 2, H / 2, H * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  _wrapText(ctx, text, maxW) {
    const words = String(text).split(' ');
    const lines = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxW) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Hard-break overly long unbroken tokens
        if (ctx.measureText(word).width > maxW) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxW && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current || lines.length === 0) lines.push(current);
    return lines;
  }
}
