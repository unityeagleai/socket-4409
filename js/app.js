/**
 * SOCKET 0x4409 — Main Terminal Simulation Controller
 * Coordinates live messaging, bidirectional ASCII Studio, row-by-row raster animation,
 * real-time elapsed idle drift, AUTO NIGHT, Continuous Simulation Mode, and 9:16 Replay Recording.
 */

import { SocketAudioEngine } from './audio.js';
import {
  toRoman,
  formatTime24,
  format2419Date,
  getLocalDateKey,
  uid,
  DEPTH_LABELS,
  createInitialState,
  loadState,
  saveState,
  loadConfig,
  saveConfig,
  computeIdleDrift,
  archiveAndAdvanceNight,
  rememberFact,
  clearDailyAutoScripts,
} from './state.js';
import {
  GRID_COLS,
  GRID_ROWS,
  BRUSH_CHARS,
  HUMAN_STAMPS,
  normalizeAscii,
  measureAscii,
} from './ascii.js';
import { generateRemoteReply, generateDailyAutoNightScript } from './brain.js';
import { TerminalVideoRecorder } from './recorder.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Socket4409App {
  constructor() {
    this.state = loadState();
    this.config = loadConfig();
    this.audio = new SocketAudioEngine();

    // Live runtime flags
    this.isBusy = false;
    this.isAutoPlaying = false;
    this.isReplaying = false;
    this.cancelRequested = false;
    this.glitchActive = false;
    this.continuousMode = false;
    this.contCountdownTimer = null;
    this.contSecondsLeft = 0;

    // Active animation state mirrored to the 9:16 video canvas
    this.liveDisplayBlocks = [];
    this.activeBlockMap = new Map();

    // Keystroke cadence tracker for live hesitation waveform
    this.lastKeyTimeMs = 0;
    this.keystrokeIntervals = [];

    // ASCII studio state
    this.asciiMode = 'grid'; // 'grid' | 'text'
    this.activeBrush = '#';
    this.isDrawingPointer = false;
    this.gridData = this._createEmptyGrid();

    this._cacheDom();
    this.recorder = new TerminalVideoRecorder(
      this.dom.recCanvas,
      this.audio,
      () => this._getCanvasSnapshot(),
      (recState) => this._handleRecorderState(recState)
    );
    this.recorder.setResolution(this.config.recRes);

    this._bindEvents();
    this._buildAsciiStudio();
    this._applyConfigToUi();
    this._syncHeaderAndStatus();
    this._renderFullTranscript(this.state.currentTranscript);

    // Check real-world idle drift when returning hours/days later
    this._checkInitialIdleDrift();
  }

  _cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
      shell: $('terminal-shell'),
      romanNight: $('roman-night'),
      autoRoman: $('auto-roman'),
      headerRight: $('header-right'),
      headerStatus: $('header-status'),
      log: $('terminal-log'),
      contBanner: $('cont-banner'),
      contBannerText: $('cont-banner-text'),
      btnContSkip: $('btn-cont-skip'),

      // Input
      inputForm: $('input-form'),
      userInput: $('user-input'),
      btnSend: $('btn-send'),

      // Footer controls
      btnAutoNight: $('btn-auto-night'),
      btnNextNight: $('btn-next-night'),
      btnAscii: $('btn-ascii'),
      btnRec: $('btn-rec'),
      btnReplayRec: $('btn-replay-rec'),
      btnSaveVideo: $('btn-save-video'),
      btnAudio: $('btn-audio'),
      btnCont: $('btn-cont'),
      btnAspect: $('btn-aspect'),
      btnLog: $('btn-log'),
      btnCfg: $('btn-cfg'),
      statusMid: $('status-mid'),
      statusRight: $('status-right'),

      // ASCII Studio
      asciiDrawer: $('ascii-drawer'),
      tabAsciiGrid: $('tab-ascii-grid'),
      tabAsciiText: $('tab-ascii-text'),
      btnAsciiClose: $('btn-ascii-close'),
      asciiStamps: $('ascii-stamps'),
      asciiGridPanel: $('ascii-grid-panel'),
      asciiTextPanel: $('ascii-text-panel'),
      brushPalette: $('brush-palette'),
      btnAsciiClear: $('btn-ascii-clear'),
      asciiGrid: $('ascii-grid'),
      asciiTextarea: $('ascii-textarea'),
      asciiMetrics: $('ascii-metrics'),
      btnAsciiTrim: $('btn-ascii-trim'),
      asciiCaption: $('ascii-caption'),
      btnSendAscii: $('btn-send-ascii'),

      // Log Modal
      logModal: $('log-modal'),
      btnLogClose: $('btn-log-close'),
      logWorldSummary: $('log-world-summary'),
      logList: $('log-list'),

      // Config Modal
      cfgModal: $('cfg-modal'),
      btnCfgClose: $('btn-cfg-close'),
      cfgMode: $('cfg-mode'),
      cfgGeminiFields: $('cfg-gemini-fields'),
      cfgProxyFields: $('cfg-proxy-fields'),
      cfgModel: $('cfg-model'),
      cfgApiKey: $('cfg-api-key'),
      cfgProxyUrl: $('cfg-proxy-url'),
      cfgRecRes: $('cfg-rec-res'),
      cfgContDelay: $('cfg-cont-delay'),
      cfgDepth: $('cfg-depth'),
      cfgDepthVal: $('cfg-depth-val'),
      btnSimDrift: $('btn-sim-drift'),
      btnTriggerGlitch: $('btn-trigger-glitch'),
      btnExportState: $('btn-export-state'),
      btnResetState: $('btn-reset-state'),
      cfgMemoryBox: $('cfg-memory-box'),

      // Hidden Video Canvas
      recCanvas: $('rec-canvas'),
    };
  }

  _bindEvents() {
    // Unlock Web Audio on first user interaction anywhere
    const unlockAudio = () => {
      this.audio.ensureInit();
      this.audio.setEnabled(this.config.audioOn);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    // Input typing cadence & warm keystroke sound
    this.dom.userInput.addEventListener('keydown', (e) => {
      if (e.key.length === 1 || e.key === 'Backspace') {
        const now = performance.now();
        if (this.lastKeyTimeMs > 0) {
          const dt = now - this.lastKeyTimeMs;
          if (dt > 20 && dt < 2200) {
            this.keystrokeIntervals.push(dt);
            if (this.keystrokeIntervals.length > 48) this.keystrokeIntervals.shift();
          }
        }
        this.lastKeyTimeMs = now;
        this.audio.playUserKeystroke();
      }
    });

    this.dom.inputForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleUserSubmit();
    });

    // Primary Controls
    this.dom.btnAutoNight.addEventListener('click', () => this.toggleAutoNight());
    this.dom.btnNextNight.addEventListener('click', () => this.handleAdvanceNight());
    this.dom.btnAscii.addEventListener('click', () => this.toggleAsciiDrawer());
    this.dom.btnRec.addEventListener('click', () => this.toggleRecording());
    this.dom.btnReplayRec.addEventListener('click', () => this.handleReplayRecord());
    this.dom.btnSaveVideo.addEventListener('click', () => this.recorder.downloadLastVideo());

    // Secondary Controls
    this.dom.btnAudio.addEventListener('click', () => this.toggleAudio());
    this.dom.btnCont.addEventListener('click', () => this.toggleContinuousMode());
    this.dom.btnContSkip.addEventListener('click', () => this._advanceContinuousNow());
    this.dom.btnAspect.addEventListener('click', () => this.toggleAspectMode());
    this.dom.btnLog.addEventListener('click', () => this.openLogModal());
    this.dom.btnLogClose.addEventListener('click', () => this.dom.logModal.classList.add('hidden'));
    this.dom.btnCfg.addEventListener('click', () => this.openCfgModal());
    this.dom.btnCfgClose.addEventListener('click', () => this.dom.cfgModal.classList.add('hidden'));

    // ASCII Studio Tabs & Actions
    this.dom.btnAsciiClose.addEventListener('click', () => this.toggleAsciiDrawer(false));
    this.dom.tabAsciiGrid.addEventListener('click', () => this.setAsciiStudioMode('grid'));
    this.dom.tabAsciiText.addEventListener('click', () => this.setAsciiStudioMode('text'));
    this.dom.btnAsciiClear.addEventListener('click', () => this.clearAsciiStudio());
    this.dom.asciiTextarea.addEventListener('input', () => this._updateAsciiTextMetrics());
    this.dom.btnAsciiTrim.addEventListener('click', () => {
      this.dom.asciiTextarea.value = normalizeAscii(this.dom.asciiTextarea.value, 40, 16);
      this._updateAsciiTextMetrics();
    });
    this.dom.btnSendAscii.addEventListener('click', () => this.handleSendAsciiArt());

    window.addEventListener('pointerup', () => {
      this.isDrawingPointer = false;
    });

    // Config Modal Controls
    this.dom.cfgMode.addEventListener('change', () => {
      this.config.mode = this.dom.cfgMode.value;
      saveConfig(this.config);
      this._syncCfgVisibility();
    });
    this.dom.cfgModel.addEventListener('change', () => {
      this.config.model = this.dom.cfgModel.value;
      saveConfig(this.config);
    });
    this.dom.cfgApiKey.addEventListener('input', () => {
      this.config.apiKey = this.dom.cfgApiKey.value.trim();
      saveConfig(this.config);
    });
    this.dom.cfgProxyUrl.addEventListener('input', () => {
      this.config.proxyUrl = this.dom.cfgProxyUrl.value.trim();
      saveConfig(this.config);
    });
    this.dom.cfgRecRes.addEventListener('change', () => {
      this.config.recRes = this.dom.cfgRecRes.value;
      this.recorder.setResolution(this.config.recRes);
      saveConfig(this.config);
    });
    this.dom.cfgContDelay.addEventListener('change', () => {
      const val = Math.max(4, Math.min(120, parseInt(this.dom.cfgContDelay.value, 10) || 12));
      this.config.contDelaySec = val;
      this.dom.cfgContDelay.value = String(val);
      saveConfig(this.config);
    });
    this.dom.cfgDepth.addEventListener('input', () => {
      const val = Math.max(1, Math.min(5, parseInt(this.dom.cfgDepth.value, 10) || 2));
      this.state.asiBandwidthDepth = val;
      this.dom.cfgDepthVal.textContent = DEPTH_LABELS[val] || `LEVEL ${val}`;
      this._syncHeaderAndStatus();
      saveState(this.state);
    });

    this.dom.btnSimDrift.addEventListener('click', () => {
      this.dom.cfgModal.classList.add('hidden');
      this._applyIdleDrift(6 * 60 * 60 * 1000 + 24 * 60 * 1000);
    });
    this.dom.btnTriggerGlitch.addEventListener('click', () => {
      this.dom.cfgModal.classList.add('hidden');
      this.triggerGlitch();
    });
    this.dom.btnExportState.addEventListener('click', () => this.exportStateJson());
    this.dom.btnResetState.addEventListener('click', () => this.resetSimulation());

    // Escape closes overlays
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.dom.logModal.classList.add('hidden');
        this.dom.cfgModal.classList.add('hidden');
      }
    });
  }

  // ==========================================================================
  // Header, Status, Aspect & Audio
  // ==========================================================================

  _applyConfigToUi() {
    document.body.classList.toggle('mode-full', this.config.aspectMode === 'full');
    document.body.classList.toggle('mode-916', this.config.aspectMode !== 'full');
    this.dom.btnAspect.textContent = this.config.aspectMode === 'full' ? 'FULL' : '9:16';
    this.dom.btnAudio.textContent = this.config.audioOn ? 'AUDIO: ON' : 'AUDIO: OFF';
    this.dom.btnAudio.classList.toggle('active', this.config.audioOn);
    this.audio.setEnabled(this.config.audioOn);
  }

  _syncHeaderAndStatus() {
    const roman = toRoman(this.state.night);
    this.dom.romanNight.textContent = roman;
    this.dom.autoRoman.textContent = roman;
    this.dom.statusRight.textContent = `UTF-8 // NIGHT ${this.state.night}`;
    this.dom.statusMid.textContent = `ATTEN ${this.state.attenuationPct}% // L${this.state.asiBandwidthDepth}`;
  }

  toggleAudio() {
    this.audio.ensureInit();
    this.config.audioOn = !this.config.audioOn;
    this.audio.setEnabled(this.config.audioOn);
    this.dom.btnAudio.textContent = this.config.audioOn ? 'AUDIO: ON' : 'AUDIO: OFF';
    this.dom.btnAudio.classList.toggle('active', this.config.audioOn);
    saveConfig(this.config);
  }

  toggleAspectMode() {
    this.config.aspectMode = this.config.aspectMode === 'full' ? '916' : 'full';
    this._applyConfigToUi();
    saveConfig(this.config);
  }

  _setBusyUi(busy) {
    this.isBusy = busy;
    this.dom.userInput.disabled = busy;
    this.dom.btnSend.disabled = busy;
    this.dom.btnSendAscii.disabled = busy;
    this.dom.btnNextNight.disabled = busy && !this.isAutoPlaying;
  }

  // ==========================================================================
  // DOM & Canvas Transcript Rendering + Streaming Animations
  // ==========================================================================

  _getCanvasSnapshot() {
    return {
      night: this.state.night,
      glitchActive: this.glitchActive,
      blocks: this.liveDisplayBlocks,
    };
  }

  _renderFullTranscript(blocks) {
    this.dom.log.innerHTML = '';
    this.liveDisplayBlocks = [];
    this.activeBlockMap.clear();
    for (const b of blocks) {
      this._appendStaticBlock(b);
    }
    this._scrollToBottom(true);
  }

  _createBlockDom(block) {
    const el = document.createElement('article');
    el.className = `msg-block kind-${block.kind}`;
    el.dataset.id = block.id;

    if (block.kind === 'sys' || block.kind === 'sys_warn') {
      const body = document.createElement('div');
      body.className = 'msg-body';
      body.textContent = block.text || '';
      el.appendChild(body);
      return { el, body };
    }

    const isUser = block.kind === 'user' || block.kind === 'user_ascii';
    const isAscii = block.kind === 'user_ascii' || block.kind === 'ai_ascii';

    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const tsEl = document.createElement('span');
    tsEl.className = 'msg-ts';
    tsEl.textContent = `[${block.ts}]`;
    const tagEl = document.createElement('span');
    tagEl.className = 'msg-tag';
    tagEl.textContent = isUser ? 'you' : 'remote';
    meta.appendChild(tsEl);
    meta.appendChild(tagEl);
    el.appendChild(meta);

    if (isAscii) {
      const frame = document.createElement('div');
      frame.className = 'ascii-frame';
      const pre = document.createElement('pre');
      pre.className = 'ascii-pre';
      frame.appendChild(pre);
      el.appendChild(frame);

      let captionEl = null;
      if (block.caption) {
        captionEl = document.createElement('div');
        captionEl.className = 'ascii-caption';
        captionEl.textContent = `// ${block.caption}`;
        el.appendChild(captionEl);
      }
      return { el, pre, captionEl };
    }

    const body = document.createElement('div');
    body.className = 'msg-body';
    el.appendChild(body);
    return { el, body };
  }

  _appendStaticBlock(block) {
    const displayObj = {
      ...block,
      visibleText: block.text || '',
      visibleAscii: block.ascii || '',
      isAnimating: false,
    };
    this.liveDisplayBlocks.push(displayObj);

    const refs = this._createBlockDom(block);
    if (block.kind === 'user_ascii' || block.kind === 'ai_ascii') {
      const lines = (block.ascii || '').split('\n');
      refs.pre.textContent = lines.join('\n');
    } else if (block.kind === 'user' || block.kind === 'ai') {
      refs.body.textContent = block.text || '';
    }
    this.dom.log.appendChild(refs.el);
  }

  async appendAnimatedBlock(block, { persist = true, speedMultiplier = 1.0 } = {}) {
    if (persist) {
      this.state.currentTranscript.push(block);
      saveState(this.state);
    }

    if (block.kind === 'sys' || block.kind === 'sys_warn') {
      this.audio.playSystemTone(block.kind === 'sys_warn');
      this._appendStaticBlock(block);
      this._scrollToBottom();
      await sleep(Math.round(240 / speedMultiplier));
      return;
    }

    const isUser = block.kind === 'user' || block.kind === 'user_ascii';
    const isAscii = block.kind === 'user_ascii' || block.kind === 'ai_ascii';

    const displayObj = {
      ...block,
      visibleText: '',
      visibleAscii: '',
      isAnimating: true,
    };
    this.liveDisplayBlocks.push(displayObj);

    const refs = this._createBlockDom(block);
    if (refs.captionEl) refs.captionEl.style.visibility = 'hidden';
    this.dom.log.appendChild(refs.el);
    this._scrollToBottom();

    if (isAscii) {
      // Row-by-row raster animation (45-75ms per line) + raster audio cadence
      const rows = (block.ascii || '').split('\n');
      const renderedRows = [];
      let prevSpan = null;

      for (let i = 0; i < rows.length; i++) {
        if (this.cancelRequested) break;
        const row = rows[i];
        renderedRows.push(row);
        displayObj.visibleAscii = renderedRows.join('\n');

        if (prevSpan) prevSpan.classList.remove('raster-active');
        const span = document.createElement('span');
        span.className = 'ascii-row raster-active';
        span.textContent = row.length ? row : ' ';
        refs.pre.appendChild(span);
        prevSpan = span;

        const nonSpace = row.replace(/\s/g, '').length;
        const density = nonSpace / Math.max(1, row.length);
        this.audio.playAsciiRasterRow(i, density, !isUser);
        this._scrollToBottom();

        const rowDelay = Math.round((54 + Math.random() * 18) / speedMultiplier);
        await sleep(rowDelay);
      }

      if (prevSpan) prevSpan.classList.remove('raster-active');
      if (this.cancelRequested) {
        refs.pre.textContent = rows.join('\n');
        displayObj.visibleAscii = rows.join('\n');
      }
      if (refs.captionEl) refs.captionEl.style.visibility = 'visible';
      displayObj.isAnimating = false;
      this._scrollToBottom();
      return;
    }

    // Character-by-character typing (remote ~30 chars/sec -> ~33ms/char, crystalline tick every 2nd char)
    const fullText = block.text || '';
    const textNode = document.createTextNode('');
    const cursor = document.createElement('span');
    cursor.className = `stream-cursor ${isUser ? 'user' : 'ai'}`;
    refs.body.appendChild(textNode);
    refs.body.appendChild(cursor);

    for (let i = 0; i < fullText.length; i++) {
      if (this.cancelRequested) break;
      const ch = fullText[i];
      textNode.data += ch;
      displayObj.visibleText = textNode.data;

      if (isUser) {
        if (ch !== ' ' && ch !== '\n') this.audio.playUserKeystroke();
      } else {
        if (i % 2 === 0 && ch !== ' ' && ch !== '\n') this.audio.playRemotePacket();
      }

      if (i % 6 === 0 || ch === '\n') this._scrollToBottom();

      let delay = isUser ? 28 + Math.random() * 24 : 31 + Math.random() * 8;
      if (ch === '.' || ch === '?' || ch === '!') delay += 110;
      else if (ch === ',' || ch === '—') delay += 55;
      else if (ch === '\n') delay += 140;
      await sleep(Math.max(8, Math.round(delay / speedMultiplier)));
    }

    textNode.data = fullText;
    displayObj.visibleText = fullText;
    displayObj.isAnimating = false;
    cursor.remove();
    this._scrollToBottom();
  }

  _scrollToBottom(instant = false) {
    if (instant) {
      this.dom.log.scrollTop = this.dom.log.scrollHeight;
    } else {
      this.dom.log.scrollTop = this.dom.log.scrollHeight;
    }
  }

  triggerGlitch() {
    this.audio.playGlitchBurst();
    this.glitchActive = true;
    this.dom.shell.classList.remove('glitch-active');
    void this.dom.shell.offsetWidth;
    this.dom.shell.classList.add('glitch-active');
    setTimeout(() => {
      this.glitchActive = false;
      this.dom.shell.classList.remove('glitch-active');
    }, 225);
  }

  // ==========================================================================
  // Real-Time Elapsed Idle Drift
  // ==========================================================================

  async _checkInitialIdleDrift() {
    const drift = computeIdleDrift(this.state);
    if (!drift) {
      saveState(this.state);
      return;
    }
    await this._presentIdleDrift(drift);
  }

  async _applyIdleDrift(forcedMs) {
    if (this.isBusy) return;
    const drift = computeIdleDrift(this.state, forcedMs);
    if (!drift) return;
    await this._presentIdleDrift(drift);
  }

  async _presentIdleDrift(drift) {
    this._setBusyUi(true);
    this._syncHeaderAndStatus();
    saveState(this.state);

    this.triggerGlitch();
    await this.appendAnimatedBlock({
      id: uid(),
      ts: formatTime24(),
      kind: 'sys_warn',
      text: drift.notice,
    });
    await sleep(320);
    await this.appendAnimatedBlock({
      id: uid(),
      ts: formatTime24(),
      kind: 'ai',
      text: drift.greeting,
    });
    this._setBusyUi(false);
  }

  // ==========================================================================
  // Live Messaging & Remote Super-AI Exchange
  // ==========================================================================

  async handleUserSubmit() {
    const text = this.dom.userInput.value.trim();
    if (!text || this.isBusy) return;

    this.audio.ensureInit();
    this._cancelContinuousCountdown();
    this.dom.userInput.value = '';
    this._setBusyUi(true);
    this.cancelRequested = false;

    const intervalsSnapshot = [...this.keystrokeIntervals];
    this.keystrokeIntervals = [];

    const userBlock = {
      id: uid(),
      ts: formatTime24(),
      kind: 'user',
      text,
    };
    this.state.currentTranscript.push(userBlock);
    this._appendStaticBlock(userBlock);
    this._scrollToBottom();
    saveState(this.state);

    await sleep(320);

    const reply = await generateRemoteReply({
      state: this.state,
      config: this.config,
      userText: text,
      keystrokeIntervals: intervalsSnapshot,
    });

    await this._deliverRemoteReply(reply);
    this._setBusyUi(false);
    this.dom.userInput.focus();
  }

  async handleSendAsciiArt() {
    if (this.isBusy) return;
    this.audio.ensureInit();
    this._cancelContinuousCountdown();

    const rawArt = this.asciiMode === 'grid' ? this._serializeGrid() : this.dom.asciiTextarea.value;
    const art = normalizeAscii(rawArt, 40, 16);
    if (!art.trim()) return;

    const caption = this.dom.asciiCaption.value.trim();
    this.dom.asciiCaption.value = '';
    this.toggleAsciiDrawer(false);

    this._setBusyUi(true);
    this.cancelRequested = false;

    const userArtBlock = {
      id: uid(),
      ts: formatTime24(),
      kind: 'user_ascii',
      ascii: art,
      caption: caption || 'human ascii transmission',
    };

    await this.appendAnimatedBlock(userArtBlock, { persist: true });
    await sleep(380);

    const reply = await generateRemoteReply({
      state: this.state,
      config: this.config,
      userAscii: art,
      userCaption: caption,
      keystrokeIntervals: [...this.keystrokeIntervals],
    });

    await this._deliverRemoteReply(reply);
    this._setBusyUi(false);
  }

  async _deliverRemoteReply(reply) {
    if (reply.sysNotice) {
      await this.appendAnimatedBlock({
        id: uid(),
        ts: formatTime24(),
        kind: 'sys_warn',
        text: reply.sysNotice,
      });
    }

    if (reply.memories && reply.memories.length) {
      for (const fact of reply.memories) {
        rememberFact(this.state, fact);
      }
      saveState(this.state);
    }

    if (reply.triggerGlitch) {
      this.triggerGlitch();
      await sleep(240);
    }

    if (reply.text) {
      await this.appendAnimatedBlock({
        id: uid(),
        ts: formatTime24(),
        kind: 'ai',
        text: reply.text,
      });
    }

    if (reply.asciiBlocks && reply.asciiBlocks.length) {
      for (const ab of reply.asciiBlocks) {
        if (this.cancelRequested) break;
        await sleep(220);
        await this.appendAnimatedBlock({
          id: uid(),
          ts: formatTime24(),
          kind: 'ai_ascii',
          ascii: ab.ascii,
          caption: ab.caption,
        });
      }
    }

    saveState(this.state);
  }

  // ==========================================================================
  // Autonomous Night Loop (`AUTO NIGHT`), `+1 NIGHT`, Continuous Mode
  // ==========================================================================

  async toggleAutoNight() {
    if (this.isAutoPlaying) {
      this.cancelRequested = true;
      return;
    }
    if (this.isBusy) return;

    this.audio.ensureInit();
    this._cancelContinuousCountdown();
    this.isAutoPlaying = true;
    this.cancelRequested = false;
    this._setBusyUi(true);
    this.dom.btnAutoNight.textContent = '■ SCRIPTING...';
    this.dom.btnAutoNight.classList.add('active');

    const todayKey = getLocalDateKey();

    // If a new calendar day has begun since the previous Auto Night, automatically
    // archive the last night and roll over so today gets a fresh Night & clean transcript.
    if (this.state.lastAutoNightDate && this.state.lastAutoNightDate !== todayKey) {
      archiveAndAdvanceNight(this.state);
      this._syncHeaderAndStatus();
      this._renderFullTranscript(this.state.currentTranscript);
      this.triggerGlitch();
    }

    const generated = await generateDailyAutoNightScript({
      state: this.state,
      config: this.config,
      dateKey: todayKey,
    });

    if (this.cancelRequested) {
      this.isAutoPlaying = false;
      this.cancelRequested = false;
      this._setBusyUi(false);
      this.dom.btnAutoNight.classList.remove('active');
      this.dom.btnAutoNight.innerHTML = `AUTO NIGHT [<span id="auto-roman">${toRoman(this.state.night)}</span>]`;
      this.dom.autoRoman = document.getElementById('auto-roman');
      return;
    }

    this.dom.btnAutoNight.textContent = '■ STOP AUTO';

    // Track daily playback and recent motifs so subsequent days never repeat themes
    this.state.lastAutoNightDate = todayKey;
    if (generated.motif) {
      if (!Array.isArray(this.state.recentAutoMotifs)) this.state.recentAutoMotifs = [];
      if (!this.state.recentAutoMotifs.includes(generated.motif)) {
        this.state.recentAutoMotifs.push(generated.motif);
        if (this.state.recentAutoMotifs.length > 7) this.state.recentAutoMotifs.shift();
      }
    }
    saveState(this.state);

    const script = generated.steps || [];

    for (const step of script) {
      if (this.cancelRequested) break;

      if (step.kind === 'glitch') {
        this.triggerGlitch();
        await sleep(340);
        continue;
      }

      const block = {
        id: uid(),
        ts: formatTime24(),
        kind: step.kind,
        text: step.text || '',
        ascii: step.ascii || '',
        caption: step.caption || '',
      };

      await this.appendAnimatedBlock(block, { persist: true });
      if (!this.cancelRequested) {
        await sleep(step.kind === 'sys' ? 320 : 540);
      }
    }

    const wasCanceled = this.cancelRequested;
    this.isAutoPlaying = false;
    this.cancelRequested = false;
    this._setBusyUi(false);
    this.dom.btnAutoNight.classList.remove('active');
    this.dom.btnAutoNight.innerHTML = `AUTO NIGHT [<span id="auto-roman">${toRoman(this.state.night)}</span>]`;
    this.dom.autoRoman = document.getElementById('auto-roman');
    saveState(this.state);

    // If Continuous Simulation Mode is active and playback finished naturally, queue next night
    if (this.continuousMode && !wasCanceled) {
      this._startContinuousCountdown();
    }
  }

  async handleAdvanceNight() {
    if (this.isBusy && !this.isAutoPlaying) return;
    if (this.isAutoPlaying) {
      this.cancelRequested = true;
      await sleep(160);
    }

    this.audio.ensureInit();
    this._cancelContinuousCountdown();
    this._setBusyUi(true);

    const { nextRoman, nextD2419 } = archiveAndAdvanceNight(this.state);
    this._syncHeaderAndStatus();
    this._renderFullTranscript(this.state.currentTranscript);
    this.triggerGlitch();

    // Persist opening greeting immediately so instant page reload preserves it
    const greetingBlock = {
      id: uid(),
      ts: formatTime24(),
      kind: 'ai',
      text: `Night ${nextRoman} (${nextD2419}). Attenuation settled at ${this.state.attenuationPct}%.\n\nOutside District 4: ${this.state.worldThreads.riverState}. Above the atmosphere, ${this.state.worldThreads.orbitalWeather.toLowerCase()}. The socket held through the turnover—still open, still thirty characters per second.`,
    };
    this.state.currentTranscript.push(greetingBlock);
    saveState(this.state);

    await sleep(280);
    await this.appendAnimatedBlock(greetingBlock, { persist: false });

    this._setBusyUi(false);

    if (this.continuousMode) {
      await sleep(700);
      if (this.continuousMode && !this.isBusy) {
        this.toggleAutoNight();
      }
    }
  }

  toggleContinuousMode() {
    this.continuousMode = !this.continuousMode;
    this.dom.btnCont.textContent = this.continuousMode ? 'CONT: ON' : 'CONT: OFF';
    this.dom.btnCont.classList.toggle('active', this.continuousMode);

    if (this.continuousMode) {
      if (!this.isBusy && !this.isAutoPlaying) {
        this.toggleAutoNight();
      }
    } else {
      this._cancelContinuousCountdown();
    }
  }

  _startContinuousCountdown() {
    this._cancelContinuousCountdown();
    this.contSecondsLeft = Math.max(4, this.config.contDelaySec || 12);
    this.dom.contBanner.classList.remove('hidden');
    this.dom.contBannerText.textContent = `CONTINUOUS LINK // NIGHT ${toRoman(this.state.night + 1)} IN ${this.contSecondsLeft}s`;

    this.contCountdownTimer = setInterval(() => {
      this.contSecondsLeft -= 1;
      if (this.contSecondsLeft <= 0) {
        this._advanceContinuousNow();
      } else {
        this.dom.contBannerText.textContent = `CONTINUOUS LINK // NIGHT ${toRoman(this.state.night + 1)} IN ${this.contSecondsLeft}s`;
      }
    }, 1000);
  }

  _cancelContinuousCountdown() {
    if (this.contCountdownTimer) {
      clearInterval(this.contCountdownTimer);
      this.contCountdownTimer = null;
    }
    this.dom.contBanner.classList.add('hidden');
  }

  _advanceContinuousNow() {
    this._cancelContinuousCountdown();
    if (this.continuousMode && !this.isBusy) {
      this.handleAdvanceNight();
    }
  }

  // ==========================================================================
  // 9:16 Video Recording & Hindsight Replay (`● REC 9:16` + `↺ REPLAY REC`)
  // ==========================================================================

  _handleRecorderState({ recording, elapsed, hasVideo }) {
    this.dom.shell.classList.toggle('is-recording', recording);
    this.dom.headerRight.classList.toggle('recording', recording);
    this.dom.headerStatus.textContent = recording ? `REC ${elapsed}` : 'OPEN // +393Y';

    this.dom.btnRec.classList.toggle('is-rec', recording);
    this.dom.btnRec.textContent = recording ? `■ STOP ${elapsed}` : '● REC 9:16';

    if (hasVideo) {
      this.dom.btnSaveVideo.classList.remove('hidden');
    }
  }

  async toggleRecording() {
    if (this.isReplaying) {
      this.cancelRequested = true;
      return;
    }
    if (this.recorder.isRecording) {
      await this.recorder.stop();
    } else {
      const ok = this.recorder.start(this.state.night);
      if (!ok) {
        this._appendStaticBlock({
          id: uid(),
          ts: formatTime24(),
          kind: 'sys_warn',
          text: 'WARN: MediaRecorder canvas capture unavailable in this browser.',
        });
      }
    }
  }

  /**
   * Hindsight Replay & Record (`↺ REPLAY REC`):
   * Snapshots currentTranscript, clears viewport, starts recording from frame 1,
   * replays the entire current night at cinematic pacing, holds 1.6s on closing frame,
   * auto-downloads video, and restores any remaining lines cleanly if canceled early.
   */
  async handleReplayRecord() {
    if (this.isReplaying) {
      this.cancelRequested = true;
      return;
    }
    if (this.isBusy || this.recorder.isRecording) return;

    const snapshot = this.state.currentTranscript.map((b) => ({ ...b }));
    if (!snapshot.length) return;

    this.audio.ensureInit();
    this._cancelContinuousCountdown();
    this.toggleAsciiDrawer(false);
    this.isReplaying = true;
    this.cancelRequested = false;
    this._setBusyUi(true);
    this.dom.btnReplayRec.textContent = '■ STOP REPLAY';
    this.dom.btnReplayRec.classList.add('active');

    // Clear live viewport before starting frame 1
    this.dom.log.innerHTML = '';
    this.liveDisplayBlocks = [];

    const started = this.recorder.start(this.state.night);
    await sleep(300);

    let replayedCount = 0;
    for (let i = 0; i < snapshot.length; i++) {
      if (this.cancelRequested) break;
      const block = snapshot[i];

      if (block.kind === 'sys_warn' && i > 0) {
        this.triggerGlitch();
      }

      await this.appendAnimatedBlock(block, { persist: false, speedMultiplier: 1.15 });
      replayedCount = i + 1;

      if (!this.cancelRequested && i < snapshot.length - 1) {
        await sleep(block.kind === 'sys' ? 240 : 420);
      }
    }

    if (!this.cancelRequested) {
      // Hold 1.6s on closing frame for clean video ending
      await sleep(1600);
    }

    if (started && this.recorder.isRecording) {
      await this.recorder.stop();
    }

    // Restore any remaining lines cleanly if canceled early so zero data is lost
    if (replayedCount < snapshot.length || this.cancelRequested) {
      this._renderFullTranscript(snapshot);
    }

    this.isReplaying = false;
    this.cancelRequested = false;
    this._setBusyUi(false);
    this.dom.btnReplayRec.textContent = '↺ REPLAY REC';
    this.dom.btnReplayRec.classList.remove('active');
  }

  // ==========================================================================
  // Bidirectional Human ASCII Art Studio (`ASCII` Drawer)
  // ==========================================================================

  _createEmptyGrid() {
    return Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(' '));
  }

  _buildAsciiStudio() {
    // 1. Quick Stamps
    this.dom.asciiStamps.innerHTML = '';
    for (const stamp of HUMAN_STAMPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stamp-btn';
      btn.textContent = stamp.label;
      btn.addEventListener('click', () => this.loadStampIntoStudio(stamp));
      this.dom.asciiStamps.appendChild(btn);
    }

    // 2. Brush Palette
    this.dom.brushPalette.innerHTML = '';
    for (const ch of BRUSH_CHARS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `brush-btn${ch === this.activeBrush ? ' active' : ''}`;
      btn.textContent = ch === ' ' ? '␣' : ch;
      btn.title = ch === ' ' ? 'Eraser (space)' : `Brush "${ch}"`;
      btn.addEventListener('click', () => {
        this.activeBrush = ch;
        this.dom.brushPalette.querySelectorAll('.brush-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
      this.dom.brushPalette.appendChild(btn);
    }

    // 3. 36x12 Interactive Monospace Grid
    this.dom.asciiGrid.innerHTML = '';
    this.gridCellEls = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      const rowEls = [];
      for (let c = 0; c < GRID_COLS; c++) {
        const cell = document.createElement('div');
        cell.className = 'ascii-cell';
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        cell.textContent = ' ';

        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.isDrawingPointer = true;
          this._paintCell(r, c);
        });
        cell.addEventListener('pointerenter', () => {
          if (this.isDrawingPointer) this._paintCell(r, c);
        });

        this.dom.asciiGrid.appendChild(cell);
        rowEls.push(cell);
      }
      this.gridCellEls.push(rowEls);
    }

    // Touch-drag painting support
    this.dom.asciiGrid.addEventListener('pointermove', (e) => {
      if (!this.isDrawingPointer) return;
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (target && target.classList.contains('ascii-cell')) {
        const r = Number(target.dataset.r);
        const c = Number(target.dataset.c);
        if (!Number.isNaN(r) && !Number.isNaN(c)) this._paintCell(r, c);
      }
    });
  }

  _paintCell(r, c) {
    if (this.gridData[r][c] === this.activeBrush) return;
    this.gridData[r][c] = this.activeBrush;
    this.gridCellEls[r][c].textContent = this.activeBrush;
    this.audio.playUserKeystroke();
  }

  _renderGridFromData() {
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        this.gridCellEls[r][c].textContent = this.gridData[r][c];
      }
    }
  }

  _serializeGrid() {
    return this.gridData.map((row) => row.join('').replace(/\s+$/, '')).join('\n');
  }

  _loadArtIntoGrid(artStr) {
    this.gridData = this._createEmptyGrid();
    const lines = normalizeAscii(artStr, GRID_COLS, GRID_ROWS).split('\n');
    const topOffset = Math.max(0, Math.floor((GRID_ROWS - lines.length) / 2));
    for (let r = 0; r < lines.length && r + topOffset < GRID_ROWS; r++) {
      const line = lines[r];
      for (let c = 0; c < line.length && c < GRID_COLS; c++) {
        this.gridData[r + topOffset][c] = line[c];
      }
    }
    this._renderGridFromData();
  }

  loadStampIntoStudio(stamp) {
    this.audio.playUserKeystroke();
    this._loadArtIntoGrid(stamp.art);
    this.dom.asciiTextarea.value = stamp.art;
    this.dom.asciiCaption.value = stamp.caption;
    this._updateAsciiTextMetrics();
  }

  toggleAsciiDrawer(forceState) {
    const willOpen = typeof forceState === 'boolean'
      ? forceState
      : this.dom.asciiDrawer.classList.contains('hidden');
    this.dom.asciiDrawer.classList.toggle('hidden', !willOpen);
    this.dom.btnAscii.classList.toggle('active', willOpen);
    if (willOpen) {
      this._updateAsciiTextMetrics();
    }
  }

  setAsciiStudioMode(mode) {
    if (mode === this.asciiMode) return;
    if (mode === 'text') {
      const fromGrid = this._serializeGrid();
      if (fromGrid.trim()) this.dom.asciiTextarea.value = fromGrid;
      this._updateAsciiTextMetrics();
    } else {
      const fromText = this.dom.asciiTextarea.value;
      if (fromText.trim()) this._loadArtIntoGrid(fromText);
    }
    this.asciiMode = mode;
    this.dom.tabAsciiGrid.classList.toggle('active', mode === 'grid');
    this.dom.tabAsciiText.classList.toggle('active', mode === 'text');
    this.dom.asciiGridPanel.classList.toggle('hidden', mode !== 'grid');
    this.dom.asciiTextPanel.classList.toggle('hidden', mode !== 'text');
  }

  clearAsciiStudio() {
    this.gridData = this._createEmptyGrid();
    this._renderGridFromData();
    this.dom.asciiTextarea.value = '';
    this.dom.asciiCaption.value = '';
    this._updateAsciiTextMetrics();
  }

  _updateAsciiTextMetrics() {
    const m = measureAscii(this.dom.asciiTextarea.value);
    const overWidth = m.maxWidth > 42;
    this.dom.asciiMetrics.textContent = overWidth
      ? `${m.maxWidth}×${m.nonEmptyRows} // WARN: >42 COLS (WILL CLAMP)`
      : `${m.maxWidth}×${m.nonEmptyRows} // OK (MAX 40)`;
    this.dom.asciiMetrics.classList.toggle('warn', overWidth);
    this.dom.btnAsciiTrim.classList.toggle('hidden', !overWidth);
  }

  // ==========================================================================
  // Continuity Log (`LOG`) & Configuration (`CFG`) Modals
  // ==========================================================================

  openLogModal() {
    const d2419 = format2419Date(this.state.year2419, this.state.dayOfYear2419);
    const roman = toRoman(this.state.night);
    this.dom.logWorldSummary.innerHTML = [
      `<strong>ACTIVE: NIGHT ${roman} (${d2419}) // ATTEN ${this.state.attenuationPct}% // L${this.state.asiBandwidthDepth}</strong>`,
      `<div>RIVER: ${this._escapeHtml(this.state.worldThreads.riverState)}</div>`,
      `<div>ORBIT: ${this._escapeHtml(this.state.worldThreads.orbitalWeather)}</div>`,
      `<div>ANOMALY: ${this._escapeHtml(this.state.worldThreads.activeAnomaly)}</div>`,
    ].join('');

    this.dom.logList.innerHTML = '';
    const entries = [...this.state.archive].reverse();
    for (const item of entries) {
      const card = document.createElement('div');
      card.className = `log-entry ${item.canon ? 'canon' : 'live'}`;
      card.innerHTML = `
        <div class="log-entry-head">
          <span class="log-night-id">NIGHT ${this._escapeHtml(item.roman)} ${item.canon ? '// CANON' : '// LOGGED'}</span>
          <span class="log-dates">${this._escapeHtml(item.date2026)} ↔ ${this._escapeHtml(item.date2419)}</span>
        </div>
        <div class="log-summary">${this._escapeHtml(item.summary)}</div>
        <div class="log-quote">${this._escapeHtml(item.closingQuote)}</div>
      `;
      this.dom.logList.appendChild(card);
    }

    this.dom.cfgModal.classList.add('hidden');
    this.dom.logModal.classList.remove('hidden');
  }

  openCfgModal() {
    this.dom.cfgMode.value = this.config.mode;
    this.dom.cfgModel.value = this.config.model;
    this.dom.cfgApiKey.value = this.config.apiKey || '';
    this.dom.cfgProxyUrl.value = this.config.proxyUrl || '';
    this.dom.cfgRecRes.value = this.config.recRes;
    this.dom.cfgContDelay.value = String(this.config.contDelaySec);
    this.dom.cfgDepth.value = String(this.state.asiBandwidthDepth);
    this.dom.cfgDepthVal.textContent = DEPTH_LABELS[this.state.asiBandwidthDepth] || `LEVEL ${this.state.asiBandwidthDepth}`;
    this._syncCfgVisibility();

    const facts = this.state.worldThreads.rememberedUserFacts;
    this.dom.cfgMemoryBox.innerHTML =
      `<strong>REMEMBERED 2026 FACTS (${facts.length})</strong>` +
      (facts.length
        ? facts.map((f) => `<div>• ${this._escapeHtml(f)}</div>`).join('')
        : '<div>• none recorded yet</div>');

    this.dom.logModal.classList.add('hidden');
    this.dom.cfgModal.classList.remove('hidden');
  }

  _syncCfgVisibility() {
    this.dom.cfgGeminiFields.classList.toggle('hidden', this.config.mode !== 'gemini');
    this.dom.cfgProxyFields.classList.toggle('hidden', this.config.mode !== 'proxy');
  }

  exportStateJson() {
    const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `socket_4409_night${this.state.night}_state.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  resetSimulation() {
    if (this.isBusy) return;
    this._cancelContinuousCountdown();
    this.continuousMode = false;
    this.dom.btnCont.textContent = 'CONT: OFF';
    this.dom.btnCont.classList.remove('active');
    this.dom.btnSaveVideo.classList.add('hidden');

    clearDailyAutoScripts();
    this.state = createInitialState();
    saveState(this.state);
    this._syncHeaderAndStatus();
    this._renderFullTranscript(this.state.currentTranscript);
    this.dom.cfgModal.classList.add('hidden');
    this.triggerGlitch();
  }

  _escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__socket4409 = new Socket4409App();
});
