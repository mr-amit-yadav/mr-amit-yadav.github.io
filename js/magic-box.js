(function () {
  'use strict';

  const root = document.getElementById('magicBox');
  if (!root) return;

  const card = document.getElementById('mbCard');
  const dragHandle = document.getElementById('mbDragHandle');
  const resetPosBtn = document.getElementById('mbResetPos');
  const pillEl = document.getElementById('mbPill');
  const toggleBtn = document.getElementById('mbToggle');
  const closeBtn = document.getElementById('mbClose');
  const quickPlayBtn = document.getElementById('mbQuickPlay');
  const pillLabel = document.getElementById('mbPillLabel');
  const affirmationEl = document.getElementById('mbAffirmation');
  const moodBtns = Array.from(document.querySelectorAll('.mb-mood'));
  const playBtn = document.getElementById('mbPlayBtn');
  const prevBtn = document.getElementById('mbPrev');
  const nextBtn = document.getElementById('mbNext');
  const muteBtn = document.getElementById('mbMuteBtn');
  const volumeSlider = document.getElementById('mbVolume');

  const breathToggle = document.getElementById('mbBreathToggle');
  const breathBody = document.getElementById('mbBreathBody');
  const breathAction = document.getElementById('mbBreathAction');
  const breathHalo = document.getElementById('mbBreathHalo');
  const breathPhaseEl = document.getElementById('mbBreathPhase');
  const breathCountEl = document.getElementById('mbBreathCount');
  const breathHintEl = document.getElementById('mbBreathHint');

  const MOODS = [
    {
      id: 'quiet-pages',
      name: 'Coffee & Pages',
      affirmation: '"Pour a quiet moment. Let the pages turn at their own pace."'
    },
    {
      id: 'chess-midnight',
      name: '64 Squares',
      affirmation: '"Five moves ahead or just one breath — steady minds find clarity."'
    },
    {
      id: 'prana-bansuri',
      name: 'Prana & Bansuri',
      affirmation: '"Keep the goodness inside you — breathe out the noise of the day."'
    },
    {
      id: 'quiet-waters',
      name: 'Quiet Waters',
      affirmation: '"Still waters, open trails, and room to simply be."'
    }
  ];

  const STORAGE_KEY_MOOD = 'mb_mood';
  const STORAGE_KEY_VOL = 'mb_volume';
  const STORAGE_KEY_POS = 'mb_pos';

  let currentMoodId = readStorage(STORAGE_KEY_MOOD) || 'quiet-pages';
  if (!MOODS.some(m => m.id === currentMoodId)) currentMoodId = 'quiet-pages';

  let savedVol = parseInt(readStorage(STORAGE_KEY_VOL) || '65', 10);
  if (Number.isNaN(savedVol) || savedVol <= 5 || savedVol > 100) savedVol = 65;
  if (volumeSlider) volumeSlider.value = String(savedVol);

  let isPlaying = false;
  let isMuted = false;
  let isOpen = false;
  let customTracks = {};
  let manifestLoaded = false;

  // Web Audio & HTMLAudio state
  let audioCtx = null;
  let masterGain = null;
  let synthBus = null;
  let echoBus = null;
  let activeStopFn = null;
  let stopTimeoutId = null;
  let htmlAudio = null;
  let htmlFadeRaf = null;
  let playToken = 0;

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function currentMood() {
    return MOODS.find(m => m.id === currentMoodId) || MOODS[0];
  }

  function targetGainValue() {
    if (isMuted) return 0;
    const v = volumeSlider ? Number(volumeSlider.value) / 100 : 0.65;
    return Math.pow(Math.max(0, Math.min(1, v)), 1.25) * 0.85;
  }

  function loadCustomManifest() {
    if (manifestLoaded) return Promise.resolve(customTracks);
    manifestLoaded = true;
    if (window.location.protocol === 'file:') {
      return Promise.resolve(customTracks);
    }
    return fetch('./assets/audio/tracks.json', { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : {}))
      .then(data => {
        if (data && typeof data === 'object') customTracks = data;
        return customTracks;
      })
      .catch(() => customTracks);
  }

  // Must be called synchronously inside a user click gesture so browsers unlock audio immediately.
  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0, audioCtx.currentTime);

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, audioCtx.currentTime);
      compressor.knee.setValueAtTime(16, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(2.5, audioCtx.currentTime);

      const warmFilter = audioCtx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(2800, audioCtx.currentTime);
      warmFilter.Q.setValueAtTime(0.35, audioCtx.currentTime);

      synthBus = audioCtx.createGain();
      synthBus.gain.setValueAtTime(1, audioCtx.currentTime);

      // Warm stereo-ish ambient echo
      const delayL = audioCtx.createDelay(2.0);
      delayL.delayTime.setValueAtTime(0.34, audioCtx.currentTime);
      const delayR = audioCtx.createDelay(2.0);
      delayR.delayTime.setValueAtTime(0.51, audioCtx.currentTime);
      const fb = audioCtx.createGain();
      fb.gain.setValueAtTime(0.34, audioCtx.currentTime);
      const echoLP = audioCtx.createBiquadFilter();
      echoLP.type = 'lowpass';
      echoLP.frequency.setValueAtTime(1350, audioCtx.currentTime);

      echoBus = audioCtx.createGain();
      echoBus.gain.setValueAtTime(0.42, audioCtx.currentTime);

      echoBus.connect(delayL);
      delayL.connect(echoLP);
      echoLP.connect(delayR);
      delayR.connect(fb);
      fb.connect(delayL);

      echoLP.connect(warmFilter);
      delayR.connect(warmFilter);
      synthBus.connect(warmFilter);

      warmFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function rampMasterVolume(toVal, timeConstantSec) {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.setTargetAtTime(Math.max(0, toVal), now, timeConstantSec || 0.22);
  }

  function rampHtmlAudio(audioEl, toVol, durationMs, onDone) {
    if (htmlFadeRaf) cancelAnimationFrame(htmlFadeRaf);
    const startVol = audioEl.volume;
    const startTime = performance.now();
    function step(now) {
      const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      audioEl.volume = Math.max(0, Math.min(1, startVol + (toVol - startVol) * eased));
      if (t < 1) {
        htmlFadeRaf = requestAnimationFrame(step);
      } else {
        htmlFadeRaf = null;
        if (onDone) onDone();
      }
    }
    htmlFadeRaf = requestAnimationFrame(step);
  }

  function stopCurrentAudio(immediate) {
    if (stopTimeoutId) {
      clearTimeout(stopTimeoutId);
      stopTimeoutId = null;
    }
    if (htmlAudio) {
      const oldAudio = htmlAudio;
      htmlAudio = null;
      if (immediate) {
        oldAudio.pause();
        oldAudio.src = '';
      } else {
        rampHtmlAudio(oldAudio, 0, 380, () => {
          oldAudio.pause();
          oldAudio.src = '';
        });
      }
    }
    if (activeStopFn) {
      const stopFn = activeStopFn;
      activeStopFn = null;
      if (immediate) {
        stopFn();
      } else {
        if (audioCtx && masterGain) rampMasterVolume(0, 0.14);
        stopTimeoutId = setTimeout(() => {
          stopTimeoutId = null;
          stopFn();
        }, 420);
      }
    }
  }

  /* ── Shared Musical Voice Helpers ── */
  function createPinkNoiseBuffer(ctx, seconds) {
    const bufferSize = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function playFeltNote(ctx, freq, duration, peakGain, attackSec, brightnessHz) {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const hGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    hGain.gain.setValueAtTime(0.22, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(brightnessHz || Math.min(2000, freq * 3.8), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), now + duration * 0.85);

    const atk = attackSec || 0.035;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(hGain);
    hGain.connect(filter);
    filter.connect(env);
    env.connect(synthBus);
    if (echoBus) env.connect(echoBus);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.08);
    osc2.stop(now + duration + 0.08);
  }

  function playPadChord(ctx, freqs, duration, peakGain) {
    const now = ctx.currentTime;
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 4, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);

      const startAt = now + idx * 0.06;
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(peakGain, startAt + 0.85);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

      osc.connect(filter);
      filter.connect(env);
      env.connect(synthBus);
      if (echoBus) env.connect(echoBus);

      osc.start(startAt);
      osc.stop(startAt + duration + 0.1);
    });
  }

  /* ── 1. Coffee & Pages (Books & Warmth — F Major Felt Piano) ── */
  function startCoffeeAndPages(ctx) {
    const progression = [
      { chord: [174.61, 220.00, 261.63, 329.63], melody: [523.25, 440.00, 587.33, 523.25] }, // Fmaj7
      { chord: [146.83, 220.00, 261.63, 349.23], melody: [440.00, 392.00, 349.23, 440.00] }, // Dm7
      { chord: [116.54, 174.61, 220.00, 293.66], melody: [349.23, 440.00, 523.25, 440.00] }, // Bbmaj7
      { chord: [130.81, 196.00, 220.00, 293.66], melody: [392.00, 349.23, 329.63, 293.66] }  // C6/9
    ];

    let bar = 0;
    let beat = 0;
    let alive = true;

    function tick() {
      if (!alive) return;
      const barData = progression[bar % progression.length];
      if (beat === 0) {
        playPadChord(ctx, barData.chord, 4.6, 0.12);
      }
      const melFreq = barData.melody[beat % 4];
      playFeltNote(ctx, melFreq, 2.5, 0.22, 0.04, 1800);

      beat += 1;
      if (beat >= 4) {
        beat = 0;
        bar += 1;
      }
    }

    tick();
    const timer = setInterval(tick, 1100);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }

  /* ── 2. 64 Squares (Chess — D Dorian Contemplative Arpeggio) ── */
  function startChessMidnight(ctx) {
    const patterns = [
      { bass: [146.83, 220.00], arp: [293.66, 349.23, 440.00, 523.25, 440.00, 349.23] }, // Dm7
      { bass: [130.81, 196.00], arp: [261.63, 329.63, 392.00, 493.88, 392.00, 329.63] }, // Cmaj7
      { bass: [116.54, 174.61], arp: [233.08, 293.66, 349.23, 440.00, 349.23, 293.66] }, // Bbmaj7
      { bass: [110.00, 164.81], arp: [220.00, 293.66, 329.63, 440.00, 392.00, 329.63] }  // Asus4 -> Am
    ];

    let bar = 0;
    let step = 0;
    let alive = true;

    function tick() {
      if (!alive) return;
      const p = patterns[bar % patterns.length];
      if (step === 0) {
        playPadChord(ctx, p.bass, 4.4, 0.14);
      }
      const note = p.arp[step % p.arp.length];
      const accent = step === 0 || step === 3 ? 0.22 : 0.16;
      playFeltNote(ctx, note, 1.9, accent, 0.02, 1650);

      step += 1;
      if (step >= p.arp.length) {
        step = 0;
        bar += 1;
      }
    }

    tick();
    const timer = setInterval(tick, 680);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }

  /* ── 3. Prana & Bansuri (Yoga, TIFR Seafront & Krishna Flute — Raag Bhopali) ── */
  function startPranaBansuri(ctx) {
    // Grounding Tanpura drone (C3 + G3 + C4)
    const now = ctx.currentTime;
    const droneFreqs = [130.81, 196.00, 261.63];
    const droneOscs = [];
    const droneMaster = ctx.createGain();
    droneMaster.gain.setValueAtTime(0.11, now);

    const droneLfo = ctx.createOscillator();
    const droneLfoGain = ctx.createGain();
    droneLfo.frequency.setValueAtTime(0.12, now);
    droneLfoGain.gain.setValueAtTime(0.03, now);
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneMaster.gain);
    droneLfo.start(now);

    droneFreqs.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(idx === 0 ? 0.85 : 0.45, now);
      o.connect(g);
      g.connect(droneMaster);
      o.start(now);
      droneOscs.push(o);
    });
    droneMaster.connect(synthBus);

    // Airy breath buffer for bansuri warmth
    const breathBuf = createPinkNoiseBuffer(ctx, 2);

    function playBansuriNote(freq, dur) {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const env = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.985, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.14);

      vib.frequency.setValueAtTime(4.6, t);
      vibGain.gain.setValueAtTime(freq * 0.006, t);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.35);
      env.gain.setValueAtTime(0.22, t + Math.max(0.4, dur - 0.5));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      // Subtle bamboo air breath
      const air = ctx.createBufferSource();
      air.buffer = breathBuf;
      air.loop = true;
      const airBP = ctx.createBiquadFilter();
      airBP.type = 'bandpass';
      airBP.frequency.setValueAtTime(freq * 1.5, t);
      airBP.Q.setValueAtTime(2.5, t);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, t);
      airGain.gain.linearRampToValueAtTime(0.06, t + 0.25);
      airGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(synthBus);
      if (echoBus) env.connect(echoBus);

      air.connect(airBP);
      airBP.connect(airGain);
      airGain.connect(synthBus);

      osc.start(t);
      vib.start(t);
      air.start(t);
      osc.stop(t + dur + 0.08);
      vib.stop(t + dur + 0.08);
      air.stop(t + dur + 0.08);
    }

    // Raag Bhopali (C D E G A) meditative flute phrases
    const phrase = [
      { f: 523.25, d: 2.0 }, // C5 (Sa)
      { f: 587.33, d: 1.5 }, // D5 (Re)
      { f: 659.25, d: 2.2 }, // E5 (Ga)
      { f: 783.99, d: 2.4 }, // G5 (Pa)
      { f: 880.00, d: 1.8 }, // A5 (Dha)
      { f: 783.99, d: 2.0 }, // G5 (Pa)
      { f: 659.25, d: 1.8 }, // E5 (Ga)
      { f: 587.33, d: 1.6 }, // D5 (Re)
      { f: 523.25, d: 3.0 }  // C5 (Sa)
    ];

    let idx = 0;
    let alive = true;
    let nextTimer = null;

    function nextNote() {
      if (!alive) return;
      const n = phrase[idx % phrase.length];
      idx += 1;
      playBansuriNote(n.f, n.d);
      const pauseGap = idx % phrase.length === 0 ? 1100 : 120;
      nextTimer = setTimeout(nextNote, n.d * 1000 + pauseGap);
    }

    nextNote();

    return () => {
      alive = false;
      clearTimeout(nextTimer);
      try {
        droneLfo.stop();
        droneOscs.forEach(o => o.stop());
      } catch (e) {}
    };
  }

  /* ── 4. Quiet Waters (Travel & Monsoon — Gentle Rain + G-Major Chimes) ── */
  function startQuietWaters(ctx) {
    const rainBuf = createPinkNoiseBuffer(ctx, 4);
    const rain = ctx.createBufferSource();
    rain.buffer = rainBuf;
    rain.loop = true;

    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass';
    rainBP.frequency.setValueAtTime(760, ctx.currentTime);
    rainBP.Q.setValueAtTime(0.45, ctx.currentTime);

    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.setValueAtTime(1750, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.42, ctx.currentTime);

    const swell = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swell.frequency.setValueAtTime(0.1, ctx.currentTime);
    swellGain.gain.setValueAtTime(0.12, ctx.currentTime);
    swell.connect(swellGain);
    swellGain.connect(rainGain.gain);

    rain.connect(rainBP);
    rainBP.connect(rainLP);
    rainLP.connect(rainGain);
    rainGain.connect(synthBus);

    rain.start();
    swell.start();

    // Soft G-major pentatonic water chimes + warm Gmaj7 / Em9 wash
    const chords = [
      [196.00, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 246.94, 293.66, 369.99]  // Em9
    ];
    const chimes = [392.00, 440.00, 493.88, 587.33, 659.25, 783.99];

    let bar = 0;
    let alive = true;
    let chimeTimer = null;

    function triggerPad() {
      if (!alive) return;
      playPadChord(ctx, chords[bar % chords.length], 6.4, 0.1);
      bar += 1;
    }

    function triggerChime() {
      if (!alive) return;
      const f = chimes[Math.floor(Math.random() * chimes.length)];
      playFeltNote(ctx, f, 2.8, 0.18, 0.015, 2200);
      chimeTimer = setTimeout(triggerChime, 950 + Math.random() * 1150);
    }

    triggerPad();
    const padTimer = setInterval(triggerPad, 6000);
    triggerChime();

    return () => {
      alive = false;
      clearInterval(padTimer);
      clearTimeout(chimeTimer);
      try { rain.stop(); swell.stop(); } catch (e) {}
    };
  }

  function startSynthMood(moodId) {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (moodId === 'chess-midnight') activeStopFn = startChessMidnight(ctx);
    else if (moodId === 'prana-bansuri') activeStopFn = startPranaBansuri(ctx);
    else if (moodId === 'quiet-waters') activeStopFn = startQuietWaters(ctx);
    else activeStopFn = startCoffeeAndPages(ctx);
    rampMasterVolume(targetGainValue(), 0.25);
  }

  function startCustomFileOrFallback(moodId, token) {
    const fileName = customTracks[moodId];
    if (!fileName) {
      startSynthMood(moodId);
      return;
    }

    const src = fileName.startsWith('http') || fileName.startsWith('./')
      ? fileName
      : `./assets/audio/${fileName}`;

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;

    let settled = false;
    function fallback() {
      if (settled) return;
      settled = true;
      audio.src = '';
      if (token === playToken && isPlaying) startSynthMood(moodId);
    }

    audio.addEventListener('error', fallback, { once: true });
    audio.addEventListener('canplaythrough', () => {
      if (settled) return;
      settled = true;
      if (token !== playToken || !isPlaying) return;
      htmlAudio = audio;
      audio.play().then(() => {
        const destVol = isMuted ? 0 : (volumeSlider ? Number(volumeSlider.value) / 100 : 0.65) * 0.85;
        rampHtmlAudio(audio, destVol, 900);
      }).catch(fallback);
    }, { once: true });

    audio.src = src;
    audio.load();
  }

  function playCurrent() {
    // Unlock Web Audio synchronously within the user click gesture
    ensureAudioContext();

    if (isMuted || (volumeSlider && Number(volumeSlider.value) <= 5)) {
      isMuted = false;
      if (volumeSlider && Number(volumeSlider.value) <= 5) {
        volumeSlider.value = '65';
        writeStorage(STORAGE_KEY_VOL, '65');
      }
    }

    const token = ++playToken;
    stopCurrentAudio(true);
    isPlaying = true;
    updateUI();

    if (manifestLoaded && !customTracks[currentMoodId]) {
      startSynthMood(currentMoodId);
      return;
    }

    loadCustomManifest().then(() => {
      if (token !== playToken || !isPlaying) return;
      startCustomFileOrFallback(currentMoodId, token);
    });
  }

  function pauseCurrent() {
    playToken += 1;
    isPlaying = false;
    stopCurrentAudio(false);
    updateUI();
  }

  function togglePlay() {
    if (isPlaying) pauseCurrent();
    else playCurrent();
  }

  function selectMood(moodId, autoStartIfPlaying) {
    if (!MOODS.some(m => m.id === moodId)) return;
    currentMoodId = moodId;
    writeStorage(STORAGE_KEY_MOOD, moodId);
    updateUI();
    if (isPlaying || autoStartIfPlaying) {
      playCurrent();
    }
  }

  function stepMood(delta) {
    const idx = MOODS.findIndex(m => m.id === currentMoodId);
    const nextIdx = (idx + delta + MOODS.length) % MOODS.length;
    selectMood(MOODS[nextIdx].id, false);
  }

  function updateVolume() {
    if (volumeSlider) writeStorage(STORAGE_KEY_VOL, volumeSlider.value);
    if (audioCtx && masterGain && isPlaying) {
      rampMasterVolume(targetGainValue(), 0.08);
    }
    if (htmlAudio && isPlaying) {
      const destVol = isMuted ? 0 : (volumeSlider ? Number(volumeSlider.value) / 100 : 0.65) * 0.85;
      htmlAudio.volume = destVol;
    }
    updateUI();
  }

  function setCardOpen(open) {
    isOpen = open;
    root.classList.toggle('is-open', open);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggleBtn.setAttribute('aria-label', open ? 'Close Magic Box soothing sound player' : 'Open Magic Box soothing sound player');
    }
    if (open) {
      card.removeAttribute('hidden');
      if (hasCustomPos) {
        requestAnimationFrame(() => clampCustomPosition(false));
      }
    } else {
      if (breathRunning) stopBreath(true);
      setTimeout(() => {
        if (!isOpen) card.setAttribute('hidden', '');
      }, 280);
    }
  }

  function updateUI() {
    const mood = currentMood();
    root.classList.toggle('is-playing', isPlaying);

    if (pillLabel) {
      pillLabel.textContent = isPlaying ? mood.name : 'Magic Box';
    }
    if (quickPlayBtn) {
      if (isPlaying) quickPlayBtn.removeAttribute('hidden');
      else quickPlayBtn.setAttribute('hidden', '');
      quickPlayBtn.setAttribute('aria-label', isPlaying ? 'Pause soothing sound' : 'Resume soothing sound');
    }
    if (playBtn) {
      playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      playBtn.setAttribute('aria-label', isPlaying ? 'Pause soothing sound' : 'Play soothing sound');
    }
    if (affirmationEl) {
      affirmationEl.textContent = mood.affirmation;
    }
    moodBtns.forEach(btn => {
      const active = btn.dataset.mood === currentMoodId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    if (muteBtn) {
      const effectivelyMuted = isMuted || (volumeSlider && Number(volumeSlider.value) === 0);
      muteBtn.classList.toggle('is-muted', effectivelyMuted);
      muteBtn.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
    }
  }

  /* ── 1-Minute Breath Halo (Inhale 4s · Hold 2s · Exhale 6s) ── */
  const BREATH_PHASES = [
    { name: 'Inhale', cls: 'phase-inhale', secs: 4 },
    { name: 'Hold', cls: 'phase-hold', secs: 2 },
    { name: 'Exhale', cls: 'phase-exhale', secs: 6 }
  ];
  let breathRunning = false;
  let breathTickTimer = null;
  let breathCyclesLeft = 5;
  let breathPhaseIdx = 0;
  let breathSecLeft = 4;

  function resetBreathVisual() {
    if (breathHalo) breathHalo.classList.remove('phase-inhale', 'phase-hold', 'phase-exhale');
    if (breathPhaseEl) breathPhaseEl.textContent = 'Ready';
    if (breathCountEl) breathCountEl.textContent = '4 · 2 · 6';
    if (breathHintEl) breathHintEl.textContent = 'Inhale 4s · Hold 2s · Exhale 6s';
    if (breathAction) breathAction.textContent = 'Start';
    if (breathToggle) breathToggle.setAttribute('aria-expanded', 'false');
  }

  function stopBreath(collapseBody) {
    breathRunning = false;
    clearInterval(breathTickTimer);
    breathTickTimer = null;
    resetBreathVisual();
    if (collapseBody && breathBody) breathBody.setAttribute('hidden', '');
  }

  function applyBreathStep() {
    const p = BREATH_PHASES[breathPhaseIdx];
    if (breathHalo) {
      breathHalo.classList.remove('phase-inhale', 'phase-hold', 'phase-exhale');
      void breathHalo.offsetWidth;
      breathHalo.classList.add(p.cls);
    }
    if (breathPhaseEl) breathPhaseEl.textContent = p.name;
    if (breathCountEl) breathCountEl.textContent = `${breathSecLeft}s`;
    if (breathHintEl) breathHintEl.textContent = `Cycle ${6 - breathCyclesLeft} of 5 · ${p.name.toLowerCase()} gently`;
  }

  function startBreath() {
    if (breathBody) breathBody.removeAttribute('hidden');
    if (breathToggle) breathToggle.setAttribute('aria-expanded', 'true');
    if (breathAction) breathAction.textContent = 'Stop';
    breathRunning = true;
    breathCyclesLeft = 5;
    breathPhaseIdx = 0;
    breathSecLeft = BREATH_PHASES[0].secs;
    applyBreathStep();

    breathTickTimer = setInterval(() => {
      if (!breathRunning) return;
      breathSecLeft -= 1;
      if (breathSecLeft <= 0) {
        breathPhaseIdx += 1;
        if (breathPhaseIdx >= BREATH_PHASES.length) {
          breathCyclesLeft -= 1;
          if (breathCyclesLeft <= 0) {
            clearInterval(breathTickTimer);
            breathTickTimer = null;
            breathRunning = false;
            if (breathHalo) breathHalo.classList.remove('phase-inhale', 'phase-hold', 'phase-exhale');
            if (breathPhaseEl) breathPhaseEl.textContent = 'Peace';
            if (breathCountEl) breathCountEl.textContent = '1 min';
            if (breathHintEl) breathHintEl.textContent = 'One quiet minute complete.';
            if (breathAction) breathAction.textContent = 'Again';
            return;
          }
          breathPhaseIdx = 0;
        }
        breathSecLeft = BREATH_PHASES[breathPhaseIdx].secs;
        applyBreathStep();
      } else if (breathCountEl) {
        breathCountEl.textContent = `${breathSecLeft}s`;
      }
    }, 1000);
  }

  /* ── Draggable Positioning (Viewport-Clamped) ── */
  let hasCustomPos = false;
  let customPos = { left: 24, bottom: 24 };
  let suppressToggleClick = false;

  function applyBoxPosition(left, bottom, save) {
    const rect = root.getBoundingClientRect();
    const w = rect.width || 160;
    const h = rect.height || 44;
    const maxLeft = Math.max(12, window.innerWidth - w - 12);
    const topClearance = Math.min(80, Math.max(12, window.innerHeight - h - 12));
    const maxBottom = Math.max(12, window.innerHeight - h - topClearance);
    const clampedLeft = Math.round(Math.max(12, Math.min(maxLeft, left)));
    const clampedBottom = Math.round(Math.max(12, Math.min(maxBottom, bottom)));

    hasCustomPos = true;
    customPos = { left: clampedLeft, bottom: clampedBottom };
    root.style.left = `${clampedLeft}px`;
    root.style.bottom = `${clampedBottom}px`;
    root.style.right = 'auto';
    if (resetPosBtn) resetPosBtn.removeAttribute('hidden');
    if (save) writeStorage(STORAGE_KEY_POS, JSON.stringify(customPos));
  }

  function clampCustomPosition(save) {
    if (!hasCustomPos) return;
    applyBoxPosition(customPos.left, customPos.bottom, save);
  }

  function resetBoxPosition() {
    hasCustomPos = false;
    root.style.left = '';
    root.style.bottom = '';
    root.style.right = '';
    if (resetPosBtn) resetPosBtn.setAttribute('hidden', '');
    try { localStorage.removeItem(STORAGE_KEY_POS); } catch (e) {}
  }

  function loadSavedPosition() {
    const raw = readStorage(STORAGE_KEY_POS);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.left === 'number' && typeof parsed.bottom === 'number') {
        applyBoxPosition(parsed.left, parsed.bottom, false);
      }
    } catch (e) {}
  }

  function makeDraggable(el, allowButtons) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!allowButtons && e.target.closest('button, input, a')) return;
      if (allowButtons && e.target.closest('#mbQuickPlay')) return;

      const rect = root.getBoundingClientRect();
      const startLeft = rect.left;
      const startBottom = window.innerHeight - rect.bottom;
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;

      function onMove(ev) {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) < 6) return;
        if (!dragging) {
          dragging = true;
          root.classList.add('is-dragging');
        }
        applyBoxPosition(startLeft + dx, startBottom - dy, false);
      }

      function onUp() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (dragging) {
          root.classList.remove('is-dragging');
          applyBoxPosition(customPos.left, customPos.bottom, true);
          suppressToggleClick = true;
          setTimeout(() => { suppressToggleClick = false; }, 60);
        }
      }

      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
    });
  }

  makeDraggable(dragHandle, false);
  makeDraggable(pillEl, true);
  if (dragHandle) {
    dragHandle.addEventListener('dblclick', (e) => {
      if (!e.target.closest('button')) resetBoxPosition();
    });
  }
  if (resetPosBtn) {
    resetPosBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetBoxPosition();
    });
  }
  window.addEventListener('resize', () => clampCustomPosition(false), { passive: true });

  /* ── Event Bindings ── */
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      if (suppressToggleClick) return;
      setCardOpen(!isOpen);
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', () => setCardOpen(false));
  }
  if (quickPlayBtn) {
    quickPlayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlay();
    });
  }
  if (playBtn) playBtn.addEventListener('click', togglePlay);
  if (prevBtn) prevBtn.addEventListener('click', () => stepMood(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => stepMood(1));

  moodBtns.forEach(btn => {
    btn.addEventListener('click', () => selectMood(btn.dataset.mood, true));
  });

  if (volumeSlider) {
    volumeSlider.addEventListener('input', () => {
      if (isMuted && Number(volumeSlider.value) > 0) isMuted = false;
      updateVolume();
    });
  }
  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      isMuted = !isMuted;
      updateVolume();
    });
  }
  if (breathToggle) {
    breathToggle.addEventListener('click', () => {
      if (breathRunning) stopBreath(true);
      else startBreath();
    });
  }

  // Initial sync + warm-load manifest quietly
  updateUI();
  loadSavedPosition();
  loadCustomManifest();
})();
