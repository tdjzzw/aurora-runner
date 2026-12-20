// All-synthesised WebAudio: radial-engine hum, slipstream wind, ring chimes, landing and crash.
export function createAudio() {
  let AC = null;
  let master, eng1, eng2, engFilter, engGain, windSrc, windFilter, windGain;
  let muted = false;

  function init() {
    if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(AC.destination);

      eng1 = AC.createOscillator(); eng1.type = 'sawtooth'; eng1.frequency.value = 68;
      eng2 = AC.createOscillator(); eng2.type = 'triangle'; eng2.frequency.value = 34;
      engFilter = AC.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 380; engFilter.Q.value = 0.7;
      engGain = AC.createGain(); engGain.gain.value = 0.0;
      const eng2Gain = AC.createGain(); eng2Gain.gain.value = 0.55;
      eng1.connect(engFilter);
      eng2.connect(eng2Gain).connect(engFilter);
      engFilter.connect(engGain).connect(master);
      eng1.start(); eng2.start();

      // Brown-ish noise buffer for wind.
      const len = AC.sampleRate * 2;
      const buf = AC.createBuffer(1, len, AC.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      windSrc = AC.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
      windFilter = AC.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 620; windFilter.Q.value = 0.6;
      windGain = AC.createGain(); windGain.gain.value = 0.0;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
    } catch (e) {
      AC = null;
    }
  }

  function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    if (!AC || muted) return;
    const t = AC.currentTime + delay;
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noiseBurst(dur, vol, cutoff) {
    if (!AC || muted) return;
    const len = Math.floor(AC.sampleRate * dur);
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = AC.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start();
  }

  return {
    init,
    chime(f0 = 880, f1 = 1320, dur = 0.4, vol = 0.14) {
      tone(f0, f1, dur, vol, 'sine');
      tone(f0 * 1.5, f1 * 1.5, dur * 0.8, vol * 0.35, 'triangle', 0.04);
    },
    landChime() {
      tone(660, 660, 0.5, 0.14, 'sine');
      tone(880, 880, 0.6, 0.13, 'sine', 0.18);
      tone(1320, 1320, 0.8, 0.11, 'sine', 0.36);
    },
    crash() {
      noiseBurst(0.9, 0.35, 420);
      tone(150, 42, 0.8, 0.22, 'sawtooth');
    },
    touch() {
      tone(240, 120, 0.18, 0.12, 'triangle');
      noiseBurst(0.18, 0.1, 900);
    },
    setMuted(m) {
      muted = m;
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, AC.currentTime, 0.04);
    },
    update({ mode, throttle, speed, boost, paused }) {
      if (!AC) return;
      const t = AC.currentTime;
      const active = mode === 'fly' && !paused;
      const freq = 44 + throttle * 64 + (boost ? 16 : 0) + Math.min(20, speed * 0.08);
      eng1.frequency.setTargetAtTime(freq, t, 0.08);
      eng2.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
      engFilter.frequency.setTargetAtTime(260 + throttle * 520 + (boost ? 180 : 0), t, 0.1);
      engGain.gain.setTargetAtTime(active ? 0.045 + throttle * 0.035 : 0.006, t, 0.12);
      windGain.gain.setTargetAtTime(active ? 0.02 + Math.min(0.05, speed * 0.0005) + (boost ? 0.02 : 0) : 0.004, t, 0.18);
      windFilter.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
    },
  };
}
