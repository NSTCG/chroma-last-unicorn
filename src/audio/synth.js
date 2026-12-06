let ctx = null, masterGain, droneFilter, windFilter, awakenedLevel = 0, step = 0;
const scale = [262, 294, 330, 392, 440, 523, 587, 659];

function tone(type, freq, dur, gainLevel, slideTo = 0) {
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  const osc = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gainLevel, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(masterGain);
  osc.start(); osc.stop(t + dur);
}

const rustle = () => tone('triangle', 320 + Math.random() * 80, 0.04, 0.08);

let currentVoice = null;
let currentBGM = null;
let targetBgmVol = 0.58;

let bgmFadeOutInterval = null;
let bgmFadeInInterval = null;

export const audio = {
  init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.65;
    masterGain.connect(ctx.destination);

    // Global listener to ensure AudioContext resumes on any interaction
    if (typeof window !== 'undefined') {
      ['click', 'pointerdown', 'keydown', 'touchstart'].forEach(evt => {
        window.addEventListener(evt, () => {
          if (ctx && ctx.state === 'suspended') ctx.resume();
        }, { passive: true });
      });
    }

    const osc = ctx.createOscillator(), flt = ctx.createBiquadFilter(), gn = ctx.createGain();
    osc.frequency.value = 65.4; flt.frequency.value = 160; gn.gain.value = 0.10;
    osc.connect(flt); flt.connect(gn); gn.connect(masterGain);
    osc.start();
    droneFilter = flt;

    // Gentle, soothing procedural grass sway (low-mid bandpass, non-piercing)
    try {
      const b = ctx.createBuffer(1, 4096, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < 4096; i++) d[i] = Math.random() * 2 - 1;
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = b; nSrc.loop = true;
      const wFlt = ctx.createBiquadFilter(), wGn = ctx.createGain();
      wFlt.type = 'bandpass'; wFlt.frequency.value = 320; wFlt.Q.value = 1.4;
      wGn.gain.value = 0.06;
      nSrc.connect(wFlt); wFlt.connect(wGn); wGn.connect(masterGain);
      nSrc.start();
      windFilter = wFlt;
    } catch (_) {}

    setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      step = (step + 1) % 16;
      if (windFilter) windFilter.frequency.value = 310 + Math.sin(performance.now() * 0.0006) * 90;
      if (awakenedLevel > 0.15 && step % 2 === 0) tone('triangle', scale[(step >> 1) % 8] * (step % 4 === 0 ? 2 : 1), 0.25, 0.16);
      if (awakenedLevel > 0.45 && step % 2 === 1) tone('triangle', scale[(step * 3) % 8] * 2, 0.15, 0.12);
    }, 280);
  },
  tone,

  playBGM(trackKey) {
    const levelNames = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
    let filename = trackKey;
    if (typeof trackKey === 'number') {
      filename = `bgm_level${trackKey}_${levelNames[trackKey] || 'red'}`;
    } else if (trackKey === 'intro') {
      filename = 'bgm_intro';
    } else if (trackKey === 'finale') {
      filename = 'bgm_finale';
    }

    if (currentBGM && currentBGM.dataset?.track === filename) return;

    if (bgmFadeOutInterval) { clearInterval(bgmFadeOutInterval); bgmFadeOutInterval = null; }
    if (bgmFadeInInterval) { clearInterval(bgmFadeInInterval); bgmFadeInInterval = null; }

    if (currentBGM) {
      const oldBgm = currentBGM;
      bgmFadeOutInterval = setInterval(() => {
        if (oldBgm.volume > 0.04) oldBgm.volume -= 0.04;
        else {
          clearInterval(bgmFadeOutInterval);
          bgmFadeOutInterval = null;
          try { oldBgm.pause(); oldBgm.currentTime = 0; } catch (_) {}
        }
      }, 50);
    }

    const paths = [`./audio/music/${filename}.mp3`, `./public/audio/music/${filename}.mp3`];
    let idx = 0;
    const newBgm = new Audio(paths[0]);
    newBgm.dataset.track = filename;
    newBgm.loop = true;
    newBgm.volume = 0.04;
    newBgm.addEventListener('error', () => {
      idx++;
      if (idx < paths.length) {
        newBgm.src = paths[idx];
        newBgm.play().catch(() => {});
      }
    });
    newBgm.play().then(() => {
      bgmFadeInInterval = setInterval(() => {
        if (newBgm.volume < targetBgmVol - 0.03) newBgm.volume += 0.03;
        else {
          newBgm.volume = targetBgmVol;
          clearInterval(bgmFadeInInterval);
          bgmFadeInInterval = null;
        }
      }, 50);
    }).catch(() => {});
    currentBGM = newBgm;
  },

  playVoice(filename, onEnded) {
    if (currentVoice) {
      try { currentVoice.pause(); currentVoice.currentTime = 0; } catch (_) {}
    }
    const paths = [`./audio/maya/${filename}.mp3`, `./public/audio/maya/${filename}.mp3`];
    let pathIdx = 0;
    const audioEl = new Audio(paths[0]);
    audioEl.volume = 0.88;

    // Smoothly duck BGM while Maya speaks
    if (currentBGM) currentBGM.volume = targetBgmVol * 0.35;
    if (ctx && masterGain) {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.25);
    }

    const restore = () => {
      if (currentBGM) currentBGM.volume = targetBgmVol;
      if (ctx && masterGain) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.65, ctx.currentTime + 0.4);
      }
      if (currentVoice === audioEl) currentVoice = null;
      if (onEnded) onEnded();
    };

    audioEl.addEventListener('ended', restore);
    audioEl.addEventListener('error', () => {
      pathIdx++;
      if (pathIdx < paths.length) {
        audioEl.src = paths[pathIdx];
        audioEl.play().catch(restore);
      } else {
        restore();
      }
    });
    audioEl.play().catch(restore);
    currentVoice = audioEl;
    return audioEl;
  },

  stopVoice() {
    if (currentVoice) {
      try { currentVoice.pause(); currentVoice.currentTime = 0; } catch (_) {}
      currentVoice = null;
      if (currentBGM) currentBGM.volume = targetBgmVol;
      if (ctx && masterGain) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.65, ctx.currentTime + 0.3);
      }
    }
  },

  playFootstep(surface = 'grass') {
    if (surface === 'rock') {
      tone('triangle', 180 + Math.random() * 25, 0.04, 0.15, 75);
    } else {
      tone('triangle', 95 + Math.random() * 20, 0.06, 0.14, 45);
      rustle();
    }
  },

  playHoofbeat() {
    tone('triangle', 130 + Math.random() * 20, 0.07, 0.22, 60);
    rustle();
    setTimeout(() => tone('triangle', 155 + Math.random() * 20, 0.06, 0.16, 70), 75);
  },

  playChime(shardIndex = 0) {
    const bf = scale[shardIndex % 8] * 2;
    [1, 1.5, 2].forEach((m, i) => tone('sine', bf * m, 1.6, 0.26 / (i + 1)));
  },
  playResonate() { tone('triangle', 115, 0.35, 0.32, 135); },
  playRingtone() { [0, 900].forEach(d => setTimeout(() => tone('sine', 440, 0.7, 0.2), d)); },
  playPeacefulChords() { [330, 392, 494, 587].forEach((f, i) => setTimeout(() => tone('sine', f, 2.5, 0.08), i * 150)); },
  playPluck(freq, dur, gain) { tone('triangle', freq, dur, gain, freq * 0.5); },
  playAscent() { scale.forEach((n, i) => setTimeout(() => tone('triangle', n, 1.6, 0.22), i * 150)); },
  playThunder() {
    tone('sawtooth', 68, 2.4, 0.32, 24);
    setTimeout(() => tone('triangle', 48, 2.0, 0.38, 18), 110);
    setTimeout(() => tone('sawtooth', 85, 1.6, 0.18, 30), 240);
  },
  playRainDrop() {
    tone('sine', 1500 + Math.random() * 500, 0.035, 0.02, 500);
  },
  playHowlingWind() {
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator(), g = ctx.createGain(), flt = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      const t = ctx.currentTime;
      osc.frequency.setValueAtTime(80 + Math.random() * 35, t);
      osc.frequency.exponentialRampToValueAtTime(170 + Math.random() * 50, t + 1.1);
      osc.frequency.exponentialRampToValueAtTime(65, t + 2.7);
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(260, t);
      flt.frequency.linearRampToValueAtTime(430, t + 1.1);
      flt.frequency.linearRampToValueAtTime(180, t + 2.7);
      flt.Q.value = 2.8;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
      osc.connect(flt); flt.connect(g); g.connect(masterGain);
      osc.start(); osc.stop(t + 2.7);
    } catch (_) {}
  },
  playFeelGoodEnding() {
    [262, 330, 392, 523, 349, 440, 523, 698, 392, 494, 587, 784, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone('sine', f, 1.8, 0.16 / ((i % 4) + 1)), (i >> 2) * 750 + (i % 4) * 120));
  },
  setAwakened(val) {
    awakenedLevel = val;
    if (droneFilter) droneFilter.frequency.value = 160 + val * 640;
  }
};
