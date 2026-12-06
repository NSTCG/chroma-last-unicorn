import { audio } from '../audio/synth.js';
import { T, Grp, Msh, BMat, PGeo } from './three.js';

export function createVRHUD(scene, camera) {
  const canvas = document.createElement('canvas');
  canvas.width = 960; canvas.height = 1620;
  const ctx = canvas.getContext('2d');
  const tex = new T.CanvasTexture(canvas);
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;

  // The HUD is no longer a floating panel — this canvas IS the screen texture
  // of the physical phone the player holds (wired via office.setPhoneScreenTexture).
  const phoneGroup = Grp(); // kept for API compatibility (never rendered)

  let title = 'CHROMA', sub = '', act = '', collectedMask = 0;
  const shardColors = ['#f24', '#f70', '#fc0', '#1c4', '#0af', '#53e', '#c2e'];

  let callState = 'idle', callTimer = 0, talkStep = 0, onCallComplete = null, lastAction = 0;
  const dial = [
    'Still stuck at work? Remember: no IT talk once we hit the highway! I bought peach gummies.',
    'I packed my vintage 35mm camera for the cliff overlook. The sunset will be pure gold.',
    'I love you so much. Do not drive too fast tonight. See you at home, my love.'
  ];

  const rr = (x, y, w, h, r = 20) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  const wrapText = (text, x, y, maxW, lineH) => {
    if (!text) return y;
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const test = line + word + ' ';
        if (ctx.measureText(test).width > maxW && line.length) {
          ctx.fillText(line, x, y);
          line = word + ' ';
          y += lineH;
        } else line = test;
      }
      ctx.fillText(line, x, y);
      y += lineH;
    }
    return y;
  };

  // Wrap text into an array of lines (used for the auto-sizing pills)
  const wrapLines = (text, maxW, font) => {
    ctx.font = font;
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = word; }
        else line = test;
      }
      out.push(line);
    }
    return out;
  };

  // Inverted B&W pill that grows with its content — never overflows the screen
  const drawActPill = (text, y) => {
    const font = 'bold 12px system-ui, -apple-system, sans-serif';
    const lines = wrapLines(text, 244, font);
    const ph = 20 + lines.length * 15;
    const py = Math.max(96, Math.min(y, 510 - ph));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(26, py, 268, ph, 12);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.font = font;
    ctx.textAlign = 'center';
    lines.forEach((l, i) => ctx.fillText(l, 160, py + 22 + i * 15));
    ctx.textAlign = 'left';
  };

  const f0 = 'bold 11px system-ui, -apple-system, sans-serif';
  const f1 = 'bold 13px system-ui, -apple-system, sans-serif';
  const f2 = 'bold 19px system-ui, -apple-system, sans-serif';

  function redraw() {
    ctx.setTransform(3, 0, 0, 3, 0, 0);
    // ── fullscreen monochrome UI (no rounded frame, no blue/purple) ──
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, 320, 540);

    // header
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = f0;
    ctx.fillText('◈ CHROMA', 20, 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('100%', 300, 34);
    ctx.textAlign = 'left';

    // memory dots — keep the original shard colours (collected) / faint grey
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(52 + i * 22, 58, 5.5, 0, 6.28);
      ctx.fillStyle = (collectedMask & (1 << i)) ? shardColors[i] : 'rgba(255,255,255,0.14)';
      ctx.fill();
    }

    // divider
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(20, 76); ctx.lineTo(300, 76); ctx.stroke();

    // ── content card (fills the phone space) ──
    ctx.fillStyle = '#0e0e14';
    ctx.beginPath();
    ctx.roundRect(12, 86, 296, 434, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (callState === 'credits') {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = f0;
      ctx.fillText('JOURNEY COMPLETED', 160, 110);

      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('CHROMA', 160, 148);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = f0;
      ctx.fillText('THE LAST UNICORN', 160, 168);

      for (let i = 0; i < 7; i++) {
        ctx.beginPath(); ctx.arc(95 + i * 21, 196, 4.5, 0, 6.28);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.moveTo(40, 224); ctx.lineTo(280, 224); ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'italic 12px system-ui, -apple-system, sans-serif';
      wrapText('“Chase fireflies. Find me in the rainbow.\nLive with color again, my love...”', 160, 262, 240, 20);

      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = f0;
      ctx.fillText('CREATED & DEVELOPED BY', 160, 336);

      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('NSTCG STUDIOS', 160, 366);

      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = f0;
      ctx.fillText('A WebXR & Atmospheric Dream Experience', 160, 390);
      ctx.fillText('© 2026 NSTCG STUDIOS', 160, 410);

      // inverted button
      ctx.fillStyle = '#ffffff';
      rr(60, 440, 200, 42, 21);
      ctx.fillStyle = '#000000'; ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText('PLAY AGAIN', 160, 467);

      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = f0;
      ctx.fillText('[Trigger / Click]', 160, 506);
      ctx.textAlign = 'left';

      tex.needsUpdate = true;
      return;
    }

    if (callState !== 'idle') {
      const end = callState === 'ending', live = callState === 'talking' || end;
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = f0;
      ctx.fillText(end ? 'MAYA NOTE' : (live ? 'CALL ACTIVE' : 'INCOMING'), 28, 116);

      // avatar ring
      ctx.beginPath(); ctx.arc(160, 182, 34, 0, 6.28);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌸', 160, 192);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#ffffff'; ctx.font = f2; ctx.textAlign = 'center';
      ctx.fillText('Maya', 160, 240);

      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = f1;
      ctx.fillText(end ? 'Mind Palace' : (live ? 'Connected' : (callState === 'ringing' ? 'Ringing…' : 'Signal active')), 160, 260);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(30, 280); ctx.lineTo(290, 280); ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = f1;
      const msgEnd = wrapText(sub || title, 28, 310, 264, 22);

      // auto-sizing inverted action pill near the bottom of the card
      drawActPill(act || 'RESTORED', Math.max(msgEnd + 14, 430));
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = f0;
      ctx.fillText('NARRATIVE DISPATCH', 28, 116);

      ctx.fillStyle = '#ffffff'; ctx.font = f2;
      ctx.textAlign = 'left';
      let curY = wrapText(title, 28, 154, 264, 26);

      if (sub) {
        ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.font = f1;
        curY = wrapText(sub, 28, curY + 12, 264, 22);
      }

      if (act) drawActPill(act, curY + 16);
    }

    tex.needsUpdate = true;
  }

  redraw();

  let pulseHaptics = null;
  let canAdvance = false;
  let audioSafetyTimer = null;

  function playVoicemailSegment(step) {
    canAdvance = false;
    if (audioSafetyTimer) clearTimeout(audioSafetyTimer);
    audio.stopVoice?.();
    const voiceKey = step === 0 ? 'shard2_yellow_1' : (step === 1 ? 'shard2_yellow_2' : 'shard2_yellow_3');
    hud.show('📞 MAYA VOICEMAIL', dial[step], 'Listening to Maya... 🌸');

    const onDone = () => {
      if (callState !== 'talking' || talkStep !== step) return;
      canAdvance = true;
      hud.show('📞 MAYA VOICEMAIL', dial[step], step === 2 ? 'Press [X] to Shatter Guilt' : 'Press [X] to Continue');
    };

    audio.playVoice(voiceKey, onDone);
    audioSafetyTimer = setTimeout(onDone, 14000);
  }

  const hud = {
    phoneGroup,
    get callState() { return callState; },
    get isCalling() { return callState !== 'idle' && callState !== 'done'; },
    setHaptics: (fn) => { pulseHaptics = fn; },
    setShardCollected: (i) => {
      collectedMask |= (1 << i);
      if (pulseHaptics) pulseHaptics('right', 0.65, 140);
      redraw();
    },
    show: (t, s = '', a = '') => {
      title = t; sub = s; act = a;
      redraw();
      if (pulseHaptics) pulseHaptics('right', 0.45, 80);
    },
    showEndingNote: (msg) => {
      callState = 'ending';
      title = '🌸 Maya';
      sub = msg;
      act = '💖 PROMISE KEPT';
      redraw();
      if (pulseHaptics) pulseHaptics('both', 0.9, 300);
    },
    showCredits: () => {
      callState = 'credits';
      redraw();
      if (pulseHaptics) pulseHaptics('both', 0.9, 350);
    },
    startCallTask: (shard, onComplete) => {
      if (callState !== 'idle' && callState !== 'done') return;
      callState = 'offer';
      onCallComplete = onComplete;
      hud.show('📞 SAVED VOICEMAIL', 'Maya • Audio Archive', 'Press [X] to Listen');
    },
    triggerCallAction: () => {
      const now = performance.now();
      if (now - lastAction < 600) return;
      lastAction = now;
      if (pulseHaptics) pulseHaptics('right', 0.6, 90);

      if (callState === 'credits') {
        window.location.reload();
        return;
      }

      if (callState === 'offer') {
        callState = 'accepted';
        hud.show('📞 PLAYING VOICEMAIL', 'Connecting memory...', 'Press [X] to Play');
      } else if (callState === 'accepted') {
        callState = 'ringing';
        callTimer = 0;
        audio.playRingtone();
        hud.show('BUFFERING AUDIO...', 'Connecting memory...', 'Connecting...');
      } else if (callState === 'ringing') {
        callState = 'talking';
        talkStep = 0;
        audio.playPeacefulChords();
        playVoicemailSegment(0);
      } else if (callState === 'talking') {
        if (!canAdvance) return;
        talkStep++;
        if (talkStep < 3) {
          playVoicemailSegment(talkStep);
        } else {
          callState = 'idle';
          audio.stopVoice?.();
          if (audioSafetyTimer) clearTimeout(audioSafetyTimer);
          if (pulseHaptics) pulseHaptics('both', 0.9, 250);
          audio.playPluck(880, 0.6, 0.3);
          if (onCallComplete) onCallComplete();
          hud.show('✨ GUILT SHATTERED!', 'Her voice breaks the silence.', 'Punch / Click crystal!');
        }
      }
    },
    resetCall: (force = false) => {
      if (force && callState !== 'idle') {
        callState = 'idle';
        canAdvance = false;
        if (audioSafetyTimer) clearTimeout(audioSafetyTimer);
        audio.stopVoice?.();
        redraw();
      }
    },
    update: (delta) => {
      if (callState === 'ringing') {
        callTimer += delta;
        if (callTimer > 2.4) {
          callState = 'talking';
          talkStep = 0;
          audio.playPeacefulChords();
          playVoicemailSegment(0);
        }
      }
    },
    // The physical phone's screen samples this texture
    screenTexture: () => tex
  };

  return hud;
}
