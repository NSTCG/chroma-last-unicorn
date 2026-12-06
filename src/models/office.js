import { T, Grp, Msh, BMat, BGeo, PGeo, CGeo, SGeo, ConeGeo } from '../engine/three.js';

// ============================================================================
// CHROMA OFFICE — hyper-detailed procedural "white aesthetic" desk scene.
// Everything is generated in code: canvas textures, lathe/extrude/tube
// geometry, instanced keycaps & blind slats, and a 27-cubie rubik's cube.
// Public API (used by main.js / narrative.js) is unchanged:
//   { officeGroup, monitorScreen, phoneGroup, setPhoneRinging,
//     setPortalGlow, update }
// ============================================================================

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const std = (color, roughness = 0.8, metalness = 0.0, opts = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...opts });

const phys = (color, opts = {}) =>
  new T.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.0, ...opts });

function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(c);
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

// Rounded-edge slab: rounded rect (w × d) extruded to thickness h, bevelled,
// bottom face sitting at y = 0.
function slabGeo(w, h, d, r = 0.01, bevel = 0.0015) {
  const s = new T.Shape();
  const x = -w / 2, y = -d / 2;
  r = Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4);
  bevel = Math.min(bevel, h / 3);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new T.ExtrudeGeometry(s, {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 2,
    curveSegments: 5
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

// Smooth cable along a spline.
function cable(points, radius, mat, tubular = 48) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(p[0], p[1], p[2])));
  return new T.Mesh(new T.TubeGeometry(curve, tubular, radius, 7, false), mat);
}

// Soft fake contact-shadow blob (radial gradient decal).
function makeAOBlobTexture() {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(20, 20, 30, 0.85)');
    g.addColorStop(0.55, 'rgba(20, 20, 30, 0.38)');
    g.addColorStop(1, 'rgba(20, 20, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

// Procedural noise filler used by several surfaces.
function speckle(ctx, w, h, count, alpha, dark = false) {
  for (let i = 0; i < count; i++) {
    const v = dark ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * Math.random()})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
  }
}

// ---------------------------------------------------------------------------
export function createOfficeRoom(scene) {
  const officeGroup = Grp();
  officeGroup.position.set(0, 50, 0);
  scene.add(officeGroup);

  const DESK_Y = 0.7625;        // bare desk surface
  const MAT_Y = 0.767;          // desk-mat surface (mat is 4.5mm thick on the desk)

  // ==========================================================================
  // 1. SCREEN CANVASES (story content — rendering kept identical)
  // ==========================================================================

  // Monitor: grayscale valley scene screenshot
  const monitorCanvas = document.createElement('canvas');
  monitorCanvas.width = 1024;
  monitorCanvas.height = 576;
  const mctx = monitorCanvas.getContext('2d');

  function renderMonitorGrayscaleValley(glow = 0) {
    const skyGrad = mctx.createLinearGradient(0, 0, 0, 400);
    skyGrad.addColorStop(0, '#101018');
    skyGrad.addColorStop(0.5, '#1e1e28');
    skyGrad.addColorStop(1, '#343440');
    mctx.fillStyle = skyGrad;
    mctx.fillRect(0, 0, 1024, 576);

    mctx.fillStyle = '#22222c';
    mctx.beginPath();
    mctx.moveTo(0, 360);
    mctx.lineTo(120, 240);
    mctx.lineTo(260, 290);
    mctx.lineTo(440, 180);
    mctx.lineTo(580, 270);
    mctx.lineTo(720, 210);
    mctx.lineTo(880, 280);
    mctx.lineTo(1024, 230);
    mctx.lineTo(1024, 576);
    mctx.lineTo(0, 576);
    mctx.fill();

    mctx.fillStyle = '#3a3a46';
    mctx.beginPath();
    mctx.moveTo(0, 390);
    mctx.lineTo(180, 310);
    mctx.lineTo(320, 350);
    mctx.lineTo(512, 270);
    mctx.lineTo(680, 340);
    mctx.lineTo(840, 295);
    mctx.lineTo(1024, 380);
    mctx.lineTo(1024, 576);
    mctx.lineTo(0, 576);
    mctx.fill();

    const fogGrad = mctx.createLinearGradient(0, 280, 0, 440);
    fogGrad.addColorStop(0, 'rgba(200, 200, 215, 0.0)');
    fogGrad.addColorStop(0.5, 'rgba(200, 200, 215, 0.28)');
    fogGrad.addColorStop(1, 'rgba(200, 200, 215, 0.05)');
    mctx.fillStyle = fogGrad;
    mctx.fillRect(0, 280, 1024, 160);

    mctx.fillStyle = '#1c1c24';
    mctx.beginPath();
    mctx.moveTo(0, 460);
    mctx.quadraticCurveTo(240, 420, 512, 450);
    mctx.quadraticCurveTo(780, 480, 1024, 430);
    mctx.lineTo(1024, 576);
    mctx.lineTo(0, 576);
    mctx.fill();

    mctx.fillStyle = '#484856';
    mctx.beginPath();
    mctx.ellipse(512, 465, 140, 30, 0, 0, Math.PI * 2);
    mctx.fill();
    mctx.fillStyle = '#606070';
    mctx.beginPath();
    mctx.ellipse(512, 455, 75, 16, 0, 0, Math.PI * 2);
    mctx.fill();

    mctx.fillStyle = '#e4e4ee';
    mctx.beginPath();
    mctx.ellipse(512, 432, 28, 14, 0, 0, Math.PI * 2);
    mctx.fill();
    mctx.beginPath();
    mctx.moveTo(524, 432);
    mctx.lineTo(540, 406);
    mctx.lineTo(548, 412);
    mctx.lineTo(534, 436);
    mctx.closePath();
    mctx.fill();
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 2.5;
    mctx.beginPath();
    mctx.moveTo(544, 408);
    mctx.lineTo(558, 386);
    mctx.stroke();
    mctx.lineWidth = 3;
    mctx.strokeStyle = '#e4e4ee';
    mctx.beginPath();
    mctx.moveTo(496, 436); mctx.lineTo(492, 458);
    mctx.moveTo(504, 436); mctx.lineTo(502, 458);
    mctx.moveTo(522, 436); mctx.lineTo(520, 458);
    mctx.moveTo(528, 436); mctx.lineTo(530, 458);
    mctx.stroke();

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const sx = 512 + Math.cos(a) * 180;
      const sy = 410 + Math.sin(a) * 45;
      mctx.beginPath();
      mctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      mctx.fillStyle = '#ffffffbb';
      mctx.fill();
      mctx.strokeStyle = '#ffffff55';
      mctx.lineWidth = 1.5;
      mctx.stroke();
    }

    mctx.fillStyle = 'rgba(10, 10, 16, 0.65)';
    mctx.fillRect(0, 0, 1024, 38);
    mctx.fillStyle = '#ff5555';
    mctx.beginPath(); mctx.arc(28, 19, 5, 0, Math.PI * 2); mctx.fill();

    mctx.fillStyle = '#ffffff';
    mctx.font = 'bold 13px monospace';
    mctx.fillText('CHROMASYNC ARCHIVE // CAMERA 01 [OFFLINE]', 44, 23);

    mctx.fillStyle = '#9999a8';
    mctx.textAlign = 'right';
    mctx.fillText('RTX 5090 • 4K 144Hz • MONOCHROME FEED', 1000, 23);
    mctx.textAlign = 'left';

    mctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    mctx.font = '11px monospace';
    mctx.textAlign = 'center';
    mctx.fillText('[ SECTOR: THE LOST VALLEY // HUE: 0.00% // TIME: 02:43 AM ]', 512, 540);
    mctx.textAlign = 'left';

    mctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    for (let y = 0; y < 576; y += 4) {
      mctx.fillRect(0, y, 1024, 1.5);
    }

    if (glow > 0) {
      const pGrad = mctx.createRadialGradient(512, 380, 20, 512, 380, 600);
      pGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, glow * 1.5)})`);
      pGrad.addColorStop(0.4, `rgba(160, 216, 239, ${Math.min(0.8, glow * 0.9)})`);
      pGrad.addColorStop(0.7, `rgba(255, 121, 198, ${Math.min(0.6, glow * 0.7)})`);
      pGrad.addColorStop(1, `rgba(255, 215, 0, ${Math.min(0.4, glow * 0.5)})`);
      mctx.fillStyle = pGrad;
      mctx.fillRect(0, 0, 1024, 576);
    }
  }

  renderMonitorGrayscaleValley(0);
  const monitorTex = new T.CanvasTexture(monitorCanvas);
  monitorTex.minFilter = monitorTex.magFilter = T.LinearFilter;
  monitorTex.colorSpace = T.SRGBColorSpace;

  // Laptop: Legion Pro 7i diagnostics
  const laptopCanvas = document.createElement('canvas');
  laptopCanvas.width = 512;
  laptopCanvas.height = 320;
  const lctx = laptopCanvas.getContext('2d');

  function renderLaptopScreen() {
    lctx.fillStyle = '#0a0a10';
    lctx.fillRect(0, 0, 512, 320);

    lctx.fillStyle = '#1c1c28';
    lctx.fillRect(0, 0, 512, 28);
    lctx.fillStyle = '#50fa7b';
    lctx.font = 'bold 12px monospace';
    lctx.fillText('LEGION PRO 7i // GEN 10', 16, 18);
    lctx.fillStyle = '#8be9fd';
    lctx.textAlign = 'right';
    lctx.fillText('NVIDIA RTX 5090 (32GB)', 496, 18);
    lctx.textAlign = 'left';

    lctx.font = '11px monospace';
    const lines = [
      '> system_temp: 48°C // VAPOR CHAMBER COOLING',
      '> display_output: DP 2.1 -> 32" UHD EXTERNAL [SYNC]',
      '> current_project: "chroma_dream_archive.cpp"',
      '> maya_audio_stream: BUFFERED (02:43:18 AM)',
      '> warning: extreme fatigue detected. rest required.',
      '> memory_slot_0: "the_cliff_highway.raw"',
      '> [TERMINAL IDLE... SLEEP IN 3 MINUTES]'
    ];
    lines.forEach((l, idx) => {
      lctx.fillStyle = idx === 4 ? '#ffb86c' : (idx === 3 ? '#ff79c6' : '#cccccc');
      lctx.fillText(l, 18, 56 + idx * 28);
    });
  }
  renderLaptopScreen();
  const laptopTex = new T.CanvasTexture(laptopCanvas);
  laptopTex.colorSpace = T.SRGBColorSpace;

  // Phone: Maya calling / lock screen
  const phoneCanvas = document.createElement('canvas');
  phoneCanvas.width = 256;
  phoneCanvas.height = 512;
  const pctx = phoneCanvas.getContext('2d');

  function renderPhoneScreen(ringing = false) {
    pctx.fillStyle = '#06060c';
    pctx.fillRect(0, 0, 256, 512);

    if (ringing) {
      pctx.fillStyle = '#ff79c6';
      pctx.font = 'bold 13px system-ui, sans-serif';
      pctx.textAlign = 'center';
      pctx.fillText('📞 INCOMING CALL', 128, 48);

      pctx.beginPath();
      pctx.arc(128, 140, 48, 0, Math.PI * 2);
      pctx.fillStyle = '#795290';
      pctx.fill();
      pctx.strokeStyle = '#ffd700';
      pctx.lineWidth = 3;
      pctx.stroke();

      pctx.fillStyle = '#ffffff';
      pctx.font = '36px sans-serif';
      pctx.fillText('🌸', 128, 152);

      pctx.fillStyle = '#ffffff';
      pctx.font = 'bold 24px system-ui, sans-serif';
      pctx.fillText('Maya', 128, 222);

      pctx.fillStyle = '#a0d8ef';
      pctx.font = '12px system-ui, sans-serif';
      pctx.fillText('Wife • Mobile', 128, 246);

      pctx.fillStyle = '#2ecc71';
      pctx.beginPath();
      pctx.roundRect(32, 380, 192, 54, 27);
      pctx.fill();
      pctx.fillStyle = '#ffffff';
      pctx.font = 'bold 16px system-ui, sans-serif';
      pctx.fillText('📞 ACCEPT', 128, 414);

      pctx.fillStyle = '#ffffff88';
      pctx.font = '11px system-ui, sans-serif';
      pctx.fillText('[Click / Pull Trigger]', 128, 464);
    } else {
      pctx.fillStyle = '#ffffffaa';
      pctx.font = 'bold 36px system-ui, sans-serif';
      pctx.textAlign = 'center';
      pctx.fillText('2:43', 128, 120);
      pctx.font = '13px system-ui, sans-serif';
      pctx.fillText('AM', 128, 142);
      pctx.fillStyle = '#ffffff55';
      pctx.fillText('Late Night Work Mode', 128, 172);
    }
    pctx.textAlign = 'left';
  }
  renderPhoneScreen(false);
  // Dark "off" screen — the desk phone shows NO UI until it's picked up
  function renderPhoneScreenOff() {
    pctx.fillStyle = '#06060c';
    pctx.fillRect(0, 0, 256, 512);
    const g = pctx.createLinearGradient(0, 0, 256, 512);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.015)');
    g.addColorStop(1, 'rgba(255,255,255,0.03)');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, 256, 512);
  }
  // Bloom overlay for the "fall into the screen" moment
  function renderPhonePortal(glow) {
    renderPhoneScreen(true);
    const g = pctx.createRadialGradient(128, 256, 8, 128, 256, 300);
    g.addColorStop(0, `rgba(255,255,255,${Math.min(1, glow * 1.6)})`);
    g.addColorStop(0.45, `rgba(180,220,255,${Math.min(0.8, glow)})`);
    g.addColorStop(0.75, `rgba(255,170,220,${Math.min(0.5, glow * 0.7)})`);
    g.addColorStop(1, `rgba(255,220,140,${Math.min(0.35, glow * 0.5)})`);
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, 256, 512);
  }
  renderPhoneScreenOff();
  const phoneTex = new T.CanvasTexture(phoneCanvas);
  phoneTex.colorSpace = T.SRGBColorSpace;

  // ==========================================================================
  // 2. PROCEDURAL SURFACE TEXTURES (white aesthetic palette)
  // ==========================================================================

  const floorTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#e6e6ec';
    ctx.fillRect(0, 0, w, h);
    // 2×2 large tiles per repeat → 1 m tiles on an 8 m floor (repeat 4)
    ctx.strokeStyle = 'rgba(160, 160, 175, 0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * w / 2, 0); ctx.lineTo(i * w / 2, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * h / 2); ctx.lineTo(w, i * h / 2); ctx.stroke();
    }
    speckle(ctx, w, h, 2600, 0.05, true);
    speckle(ctx, w, h, 1400, 0.05, false);
  }, { repeat: [4, 4] });

  const wallTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f1f1f6';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 1500, 0.035, true);
    speckle(ctx, w, h, 900, 0.05, false);
  }, { repeat: [3, 2] });

  const ceilingTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f6f6fa';
    ctx.fillRect(0, 0, w, h);
    // drop-ceiling grid
    ctx.strokeStyle = 'rgba(175, 175, 190, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * w / 2, 0); ctx.lineTo(i * w / 2, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * h / 2); ctx.lineTo(w, i * h / 2); ctx.stroke();
    }
    speckle(ctx, w, h, 700, 0.03, true);
  }, { repeat: [6, 6] });

  const fabricTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e9e9f0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(190, 190, 205, 0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 3) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    speckle(ctx, w, h, 500, 0.05, true);
  }, { repeat: [3, 3] });

  const meshTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dcdce4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120, 120, 140, 0.5)';
    for (let y = 2; y < h; y += 6) {
      for (let x = 2 + ((y / 6) % 2) * 3; x < w; x += 6) {
        ctx.fillRect(x, y, 2.4, 2.4);
      }
    }
  }, { repeat: [4, 5] });

  const feltTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d6d6e0';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 1100, 0.04, true);
    speckle(ctx, w, h, 600, 0.03, false);
  }, { repeat: [5, 3] });

  const grilleTex = canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#26262e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0c0c10';
    for (let y = 4; y < h; y += 8) {
      for (let x = 4; x < w; x += 8) {
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, { repeat: [6, 1] });

  const aluminumTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d9d9e0';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = `rgba(${180 + Math.random() * 40 | 0},${180 + Math.random() * 40 | 0},${190 + Math.random() * 40 | 0},0.25)`;
      ctx.fillRect(0, y, w, 1);
    }
  }, { repeat: [2, 2] });

  const pagesTex = canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4f8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(185, 185, 200, 0.7)';
    ctx.lineWidth = 1;
    for (let y = 1; y < h; y += 3) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, { repeat: [1, 4] });

  const nightTex = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0c16');
    g.addColorStop(0.65, '#141827');
    g.addColorStop(1, '#1c2133');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // moon glow
    const moon = ctx.createRadialGradient(196, 52, 4, 196, 52, 46);
    moon.addColorStop(0, 'rgba(235, 240, 255, 0.9)');
    moon.addColorStop(0.25, 'rgba(200, 210, 240, 0.35)');
    moon.addColorStop(1, 'rgba(200, 210, 240, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(140, 0, 116, 110);
    // scattered city lights near the horizon
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w;
      const y = h * 0.72 + Math.random() * h * 0.26;
      const warm = Math.random() > 0.4;
      ctx.fillStyle = warm
        ? `rgba(255, ${200 + Math.random() * 40 | 0}, 150, ${0.25 + Math.random() * 0.6})`
        : `rgba(170, 200, 255, ${0.2 + Math.random() * 0.5})`;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    // faint distant ridge silhouette
    ctx.fillStyle = 'rgba(8, 10, 18, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.8);
    ctx.lineTo(w * 0.2, h * 0.72);
    ctx.lineTo(w * 0.42, h * 0.82);
    ctx.lineTo(w * 0.62, h * 0.7);
    ctx.lineTo(w * 0.85, h * 0.8);
    ctx.lineTo(w, h * 0.74);
    ctx.lineTo(w, h);
    ctx.fill();
  });

  const clockTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fbfbfe';
    ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9c9d4';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(128, 128, 122, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const major = i % 5 === 0;
      const r0 = major ? 100 : 110, r1 = 118;
      ctx.strokeStyle = major ? '#5a5a68' : '#b4b4c0';
      ctx.lineWidth = major ? 5 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0);
      ctx.lineTo(128 + Math.sin(a) * r1, 128 - Math.cos(a) * r1);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a8a98';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', 128, 34);
    ctx.fillText('3', 222, 128);
    ctx.fillText('6', 128, 222);
    ctx.fillText('9', 34, 128);
  });

  const boardTex = canvasTex(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#fcfcfe';
    ctx.fillRect(0, 0, w, h);
    // faint ghosting of old marker
    ctx.fillStyle = 'rgba(150, 150, 165, 0.12)';
    ctx.fillRect(30, 40, 200, 90);
    ctx.strokeStyle = 'rgba(90, 90, 110, 0.75)';
    ctx.lineWidth = 3;
    ctx.font = 'italic 26px "Segoe Print", "Comic Sans MS", cursive';
    ctx.fillStyle = 'rgba(70, 70, 95, 0.8)';
    ctx.fillText('chroma_dream_archive', 40, 60);
    ctx.font = '18px "Segoe Print", "Comic Sans MS", cursive';
    ctx.fillStyle = 'rgba(90, 90, 115, 0.7)';
    ctx.fillText('hue restore → 02:43 ??', 40, 96);
    // seven little memory circles
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(60 + i * 56, 170, 17, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(100, 100, 125, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillText('R  O  Y  G  B  I  V', 52, 216);
    // little unicorn horn doodle
    ctx.strokeStyle = 'rgba(110, 110, 135, 0.6)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(400, 250); ctx.lineTo(430, 190); ctx.lineTo(452, 252);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(380, 258); ctx.quadraticCurveTo(426, 236, 470, 258);
    ctx.stroke();
    // arrow
    ctx.beginPath();
    ctx.moveTo(240, 130); ctx.quadraticCurveTo(320, 110, 388, 160);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(388, 160); ctx.lineTo(372, 152); ctx.moveTo(388, 160); ctx.lineTo(380, 143);
    ctx.stroke();
  });

  const photoTex = canvasTex(192, 240, (ctx, w, h) => {
    ctx.fillStyle = '#f7f7fa';
    ctx.fillRect(0, 0, w, h);
    // grayscale "photo": valley + tiny unicorn sketch, soft vignette
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dcdce4');
    g.addColorStop(0.6, '#ececf2');
    g.addColorStop(1, '#c9c9d4');
    ctx.fillStyle = g;
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = 'rgba(90, 90, 110, 0.8)';
    ctx.lineWidth = 2;
    // hills
    ctx.beginPath();
    ctx.moveTo(14, h - 60);
    ctx.quadraticCurveTo(w * 0.3, h - 96, w * 0.55, h - 64);
    ctx.quadraticCurveTo(w * 0.8, h - 40, w - 14, h - 70);
    ctx.stroke();
    // tiny unicorn
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h - 84, 16, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 10, h - 88);
    ctx.lineTo(w * 0.5 + 20, h - 104);
    ctx.lineTo(w * 0.5 + 25, h - 100);
    ctx.lineTo(w * 0.5 + 16, h - 86);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 21, h - 103);
    ctx.lineTo(w * 0.5 + 28, h - 114);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 10, h - 78); ctx.lineTo(w * 0.5 - 12, h - 62);
    ctx.moveTo(w * 0.5 + 8, h - 78); ctx.lineTo(w * 0.5 + 10, h - 62);
    ctx.stroke();
    // handwritten caption
    ctx.fillStyle = 'rgba(80, 80, 105, 0.75)';
    ctx.font = 'italic 15px "Segoe Print", "Comic Sans MS", cursive';
    ctx.textAlign = 'center';
    ctx.fillText('our valley ♡', w / 2, h - 26);
    ctx.textAlign = 'left';
  });

  const logoTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // abstract prism emblem (white aesthetic → engraved gray)
    ctx.strokeStyle = 'rgba(120, 120, 140, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(64, 22); ctx.lineTo(106, 98); ctx.lineTo(22, 98); ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 22); ctx.lineTo(64, 98);
    ctx.moveTo(43, 60); ctx.lineTo(85, 60);
    ctx.stroke();
  });

  const brandTex = canvasTex(512, 48, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(150, 150, 165, 0.95)';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHROMAVISION  •  32" UHD  •  144Hz', w / 2, h / 2);
  });

  const aoTex = makeAOBlobTexture();

  // ==========================================================================
  // 3. SHARED MATERIALS
  // ==========================================================================

  const matFloor = std(0xffffff, 0.42, 0.04, { map: floorTex });
  const matWall = std(0xf3f3f8, 0.92, 0.0, { map: wallTex });
  const matCeiling = std(0xf7f7fb, 0.95, 0.0, { map: ceilingTex });
  const matTrim = std(0xf6f6fa, 0.5, 0.02);
  const matDoor = std(0xf2f2f7, 0.55, 0.02);
  const matDeskTop = phys(0xf4f4f9, { roughness: 0.32, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const matDeskBody = std(0xe4e4ec, 0.6, 0.05);
  const matDeskMetal = std(0xc6c6d0, 0.35, 0.75);
  const matMat = std(0xffffff, 0.95, 0.0, { map: feltTex });
  const matChairFabric = std(0xffffff, 0.9, 0.0, { map: fabricTex });
  const matChairMesh = std(0xffffff, 0.85, 0.05, { map: meshTex, side: T.DoubleSide });
  const matChairFrame = std(0xd2d2dc, 0.45, 0.3);
  const matChrome = std(0xd8d8e2, 0.18, 0.92);
  const matDarkPlastic = std(0x2a2a33, 0.55, 0.1);
  const matAluminum = std(0xffffff, 0.38, 0.62, { map: aluminumTex });
  const matCeramic = phys(0xf8f8fc, { roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.1 });
  const matGlassDark = phys(0x14141c, { roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  const matCable = std(0x33333c, 0.62, 0.05);
  const matCableLight = std(0x8a8a96, 0.6, 0.05);
  const matCubePlastic = phys(0xf5f5fa, { roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const matAO = new T.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: 0.3, depthWrite: false });

  // ==========================================================================
  // 4. ROOM SHELL — floor, walls, ceiling, trim, fixtures
  // ==========================================================================

  const floor = Msh(BGeo(8, 0.1, 8), matFloor);
  floor.position.set(0, -0.05, 0);
  floor.receiveShadow = false;

  const ceiling = Msh(BGeo(8, 0.1, 8), matCeiling);
  ceiling.position.set(0, 3.2, 0);

  const wallFront = Msh(BGeo(8, 3.2, 0.1), matWall);
  wallFront.position.set(0, 1.6, -3.8);
  const wallBack = Msh(BGeo(8, 3.2, 0.1), matWall);
  wallBack.position.set(0, 1.6, 3.8);
  const wallLeft = Msh(BGeo(0.1, 3.2, 8), matWall);
  wallLeft.position.set(-3.8, 1.6, 0);
  const wallRight = Msh(BGeo(0.1, 3.2, 8), matWall);
  wallRight.position.set(3.8, 1.6, 0);

  officeGroup.add(floor, ceiling, wallFront, wallBack, wallLeft, wallRight);

  // Baseboards around the room (back wall split around the door opening)
  const baseGeoFront = BGeo(7.9, 0.12, 0.025);
  const baseGeoBackL = BGeo(2.0, 0.12, 0.025);
  const baseGeoBackR = BGeo(4.8, 0.12, 0.025);
  const baseGeoSide = BGeo(0.025, 0.12, 7.9);
  [[0, 0.06, -3.737, baseGeoFront], [-2.95, 0.06, 3.737, baseGeoBackL],
   [1.55, 0.06, 3.737, baseGeoBackR],
   [-3.737, 0.06, 0, baseGeoSide], [3.737, 0.06, 0, baseGeoSide]].forEach(([x, y, z, g]) => {
    const b = Msh(g, matTrim);
    b.position.set(x, y, z);
    officeGroup.add(b);
  });

  // Recessed linear ceiling fixtures: trim + emissive diffuser + AREA-LIGHT
  // approximation (rows of point lights along each panel) + volumetric
  // god-ray shafts with drifting dust motes.
  const diffuserMat = std(0xffffff, 0.4, 0.0, { emissive: 0xf4f6ff, emissiveIntensity: 1.7 });
  const fixtureLights = [];

  // soft vertical falloff texture for the light shafts (bright at the top)
  const rayTex = canvasTex(64, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      const vert = Math.pow(1 - v, 1.7) * Math.min(1, v / 0.03);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const horiz = Math.pow(Math.sin(Math.PI * u), 1.6);
        const a = Math.max(0, Math.min(1, vert * horiz)) * 255;
        const i = (y * w + x) * 4;
        img.data[i] = 255;
        img.data[i + 1] = 253;
        img.data[i + 2] = 248;
        img.data[i + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  const rayMat = new T.MeshBasicMaterial({
    map: rayTex,
    transparent: true,
    opacity: 0.15,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    color: 0xffffff
  });

  // tiny soft dot sprite for the floating dust
  const moteTex = canvasTex(16, 16, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const godRayParticles = [];
  [-1.2, 1.2].forEach((x) => {
    const trim = Msh(BGeo(0.42, 0.03, 3.68), matTrim);
    trim.position.set(x, 3.14, 0);
    const diffuser = Msh(BGeo(0.36, 0.012, 3.6), diffuserMat);
    diffuser.position.set(x, 3.126, 0);
    officeGroup.add(trim, diffuser);

    // Rectangular-light look: two WIDE, very soft DOWNWARD spotlights per
    // panel (spotlight cones don't light the ceiling above, so no 3-blob
    // hotspots) — their cones overlap into one even linear pool.
    [-0.95, 0.95].forEach((z) => {
      const sl = new T.SpotLight(0xf2f5ff, 11, 9, 1.0, 0.95, 2);
      sl.position.set(x, 3.02, z);
      sl.target.position.set(x, 0.55, z);
      officeGroup.add(sl, sl.target);
      fixtureLights.push(sl);
    });

    // two crossed soft shafts (3.5 long × 2.4 tall), brightest at the panel
    [0, 0.13].forEach((tilt) => {
      const shaft = Msh(PGeo(3.5, 2.4), rayMat);
      shaft.rotation.y = Math.PI / 2 + tilt;
      shaft.position.set(x, 3.13 - 1.2, 0);
      shaft.renderOrder = 5;
      officeGroup.add(shaft);
    });

    // faint dust motes suspended in the shaft — tiny, dim, barely drifting
    const moteCount = 40;
    const pos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      pos[i * 3] = x + (Math.random() - 0.5) * 0.5;
      pos[i * 3 + 1] = 1.2 + Math.random() * 1.7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 3.4;
    }
    const moteGeo = new T.BufferGeometry();
    moteGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const moteMat = new T.PointsMaterial({
      map: moteTex,
      size: 0.012,
      transparent: true,
      opacity: 0.3,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: 0xf2f5ff
    });
    const motes = new T.Points(moteGeo, moteMat);
    motes.renderOrder = 6;
    officeGroup.add(motes);
    godRayParticles.push({ geo: moteGeo, arr: pos });
  });

  // Smoke detector
  const smokeBody = Msh(CGeo(0.07, 0.075, 0.028, 20), matTrim);
  smokeBody.position.set(2.4, 3.14, 2.4);
  const smokeLed = Msh(SGeo(0.006, 8, 8), std(0xffffff, 0.4, 0, { emissive: 0xcfe0ff, emissiveIntensity: 2.2 }));
  smokeLed.position.set(2.4, 3.124, 2.44);
  officeGroup.add(smokeBody, smokeLed);

  // Ceiling vent grille (hangs below the ceiling slab bottom at y=3.15)
  const ventPlate = Msh(BGeo(0.5, 0.02, 0.3), matTrim);
  ventPlate.position.set(-2.4, 3.14, -2.4);
  const ventSlots = Msh(PGeo(0.44, 0.24), std(0xffffff, 0.7, 0.1, { map: grilleTex }));
  ventSlots.rotation.x = Math.PI / 2;
  ventSlots.position.set(-2.4, 3.128, -2.4);
  officeGroup.add(ventPlate, ventSlots);

  // --- Door on the back wall (behind the seated player) ---
  const doorGroup = Grp();
  doorGroup.position.set(-1.4, 0, 3.74);
  const frameL = Msh(BGeo(0.06, 2.16, 0.1), matTrim); frameL.position.set(-0.48, 1.08, 0);
  const frameR = Msh(BGeo(0.06, 2.16, 0.1), matTrim); frameR.position.set(0.48, 1.08, 0);
  const frameT = Msh(BGeo(1.02, 0.06, 0.1), matTrim); frameT.position.set(0, 2.13, 0);
  const doorSlab = Msh(BGeo(0.9, 2.1, 0.045), matDoor); doorSlab.position.set(0, 1.05, 0.01);
  // recessed panels
  const panelMat = std(0xeaeaf1, 0.6, 0.02);
  const panelT = Msh(BGeo(0.66, 0.78, 0.012), panelMat); panelT.position.set(0, 1.55, -0.017);
  const panelB = Msh(BGeo(0.66, 0.98, 0.012), panelMat); panelB.position.set(0, 0.62, -0.017);
  // lever handle
  const handleRose = Msh(CGeo(0.035, 0.035, 0.014, 16), matChrome);
  handleRose.rotation.x = Math.PI / 2;
  handleRose.position.set(0.34, 1.02, -0.02);
  const handleLever = Msh(CGeo(0.011, 0.011, 0.11, 10), matChrome);
  handleLever.rotation.z = Math.PI / 2;
  handleLever.position.set(0.29, 1.02, -0.035);
  doorGroup.add(frameL, frameR, frameT, doorSlab, panelT, panelB, handleRose, handleLever);
  officeGroup.add(doorGroup);

  // Light switch plate beside the door (flush against the wall face at z=3.75)
  const switchPlate = Msh(BGeo(0.09, 0.13, 0.012), matTrim);
  switchPlate.position.set(-0.72, 1.25, 3.744);
  const switchRocker = Msh(BGeo(0.05, 0.075, 0.014), std(0xececf2, 0.4));
  switchRocker.position.set(-0.72, 1.25, 3.736);
  officeGroup.add(switchPlate, switchRocker);

  // --- Window with venetian blinds on the left wall (2:43 AM night) ---
  const winGroup = Grp();
  winGroup.position.set(-3.74, 0, 0.6);
  winGroup.rotation.y = Math.PI / 2; // face into the room (+x)
  const winW = 1.5, winH = 1.35, winY = 1.75;
  // night glass
  const nightGlass = Msh(PGeo(winW - 0.1, winH - 0.1), std(0xffffff, 0.25, 0.1, { map: nightTex, emissive: 0xffffff, emissiveIntensity: 0.18, emissiveMap: nightTex }));
  nightGlass.position.set(0, winY, -0.02);
  // frame
  const wfT = Msh(BGeo(winW + 0.12, 0.07, 0.09), matTrim); wfT.position.set(0, winY + winH / 2 + 0.03, 0);
  const wfB = Msh(BGeo(winW + 0.12, 0.07, 0.09), matTrim); wfB.position.set(0, winY - winH / 2 - 0.03, 0);
  const wfL = Msh(BGeo(0.07, winH + 0.13, 0.09), matTrim); wfL.position.set(-winW / 2 - 0.03, winY, 0);
  const wfR = Msh(BGeo(0.07, winH + 0.13, 0.09), matTrim); wfR.position.set(winW / 2 + 0.03, winY, 0);
  const sill = Msh(BGeo(winW + 0.24, 0.035, 0.16), matTrim); sill.position.set(0, winY - winH / 2 - 0.075, 0.04);
  winGroup.add(nightGlass, wfT, wfB, wfL, wfR, sill);
  // headrail + instanced slats (mostly closed, bottom gap shows the night)
  const headrail = Msh(BGeo(winW - 0.04, 0.05, 0.06), std(0xe8e8ee, 0.55));
  headrail.position.set(0, winY + winH / 2 - 0.06, 0.045);
  winGroup.add(headrail);
  const slatCount = 16;
  const slatGeo = BGeo(winW - 0.08, 0.008, 0.045);
  const slats = new T.InstancedMesh(slatGeo, std(0xf0f0f5, 0.6, 0.05), slatCount);
  const dummy = new T.Object3D();
  for (let i = 0; i < slatCount; i++) {
    const y = winY + winH / 2 - 0.11 - i * 0.072;
    dummy.position.set(0, y, 0.045);
    dummy.rotation.set(0.5, 0, 0); // tilted slats
    dummy.updateMatrix();
    slats.setMatrixAt(i, dummy.matrix);
  }
  slats.instanceMatrix.needsUpdate = true;
  winGroup.add(slats);
  // ladder cords
  [-0.45, 0.45].forEach((x) => {
    const cord = Msh(CGeo(0.004, 0.004, winH - 0.12, 6), std(0xd8d8e0, 0.7));
    cord.position.set(x, winY - 0.02, 0.06);
    winGroup.add(cord);
  });
  // wand
  const wand = Msh(CGeo(0.008, 0.008, 0.5, 8), std(0xe0e0e8, 0.5));
  wand.position.set(winW / 2 - 0.1, winY - 0.35, 0.07);
  winGroup.add(wand);
  officeGroup.add(winGroup);

  // --- Wall clock frozen at 2:43 AM (front wall, left of monitor) ---
  const clockGroup = Grp();
  clockGroup.position.set(-1.9, 2.3, -3.73);
  const clockRim = Msh(new T.TorusGeometry(0.155, 0.016, 12, 40), std(0xd4d4de, 0.3, 0.6));
  const clockFace = Msh(new T.CircleGeometry(0.15, 40), std(0xffffff, 0.5, 0, { map: clockTex }));
  clockFace.position.z = 0.006;
  const clockBack = Msh(CGeo(0.155, 0.155, 0.03, 32), std(0xe4e4ec, 0.6));
  clockBack.rotation.x = Math.PI / 2;
  clockBack.position.z = -0.012;
  // hands at 2:43 — hour ≈ 81.5°, minute ≈ 258°
  const hourHand = Msh(BGeo(0.012, 0.085, 0.004), std(0x3a3a46, 0.4));
  hourHand.geometry.translate(0, 0.036, 0);
  hourHand.rotation.z = -(2 + 43 / 60) / 12 * Math.PI * 2;
  hourHand.position.z = 0.012;
  const minHand = Msh(BGeo(0.009, 0.125, 0.004), std(0x3a3a46, 0.4));
  minHand.geometry.translate(0, 0.055, 0);
  minHand.rotation.z = -(43 / 60) * Math.PI * 2;
  minHand.position.z = 0.016;
  const secHand = Msh(BGeo(0.0035, 0.135, 0.003), std(0x9a9aa8, 0.4));
  secHand.geometry.translate(0, 0.055, 0);
  secHand.position.z = 0.02;
  const clockPin = Msh(CGeo(0.008, 0.008, 0.024, 10), matChrome);
  clockPin.rotation.x = Math.PI / 2;
  clockPin.position.z = 0.012;
  clockGroup.add(clockRim, clockFace, clockBack, hourHand, minHand, secHand, clockPin);
  officeGroup.add(clockGroup);

  // --- Whiteboard with faint marker notes (right wall) ---
  const boardGroup = Grp();
  boardGroup.position.set(3.735, 1.7, -0.8);
  boardGroup.rotation.y = -Math.PI / 2;
  const boardSurface = Msh(PGeo(1.7, 1.05), std(0xffffff, 0.25, 0.05, { map: boardTex }));
  boardSurface.position.z = 0.012;
  const boardFrameMat = std(0xc8c8d2, 0.35, 0.7);
  const bfT = Msh(BGeo(1.78, 0.04, 0.03), boardFrameMat); bfT.position.set(0, 0.545, 0);
  const bfB = Msh(BGeo(1.78, 0.04, 0.03), boardFrameMat); bfB.position.set(0, -0.545, 0);
  const bfL = Msh(BGeo(0.04, 1.13, 0.03), boardFrameMat); bfL.position.set(-0.87, 0, 0);
  const bfR = Msh(BGeo(0.04, 1.13, 0.03), boardFrameMat); bfR.position.set(0.87, 0, 0);
  const tray = Msh(BGeo(0.9, 0.025, 0.07), boardFrameMat); tray.position.set(0, -0.58, 0.045);
  const marker1 = Msh(CGeo(0.008, 0.008, 0.13, 8), std(0x6a6a78, 0.5));
  marker1.rotation.z = Math.PI / 2;
  marker1.position.set(-0.2, -0.558, 0.05);
  const marker2 = Msh(CGeo(0.008, 0.008, 0.13, 8), std(0xa8a8b4, 0.5));
  marker2.rotation.z = Math.PI / 2;
  marker2.position.set(0.05, -0.558, 0.05);
  const eraser = Msh(BGeo(0.09, 0.03, 0.05), std(0x55555f, 0.8));
  eraser.position.set(0.3, -0.553, 0.05);
  boardGroup.add(boardSurface, bfT, bfB, bfL, bfR, tray, marker1, marker2, eraser);
  officeGroup.add(boardGroup);

  // --- Framed grayscale unicorn print (front wall, right side) ---
  const printGroup = Grp();
  printGroup.position.set(1.9, 1.9, -3.735);
  const printFrame = Msh(BGeo(0.56, 0.72, 0.03), std(0xe8e8ee, 0.45, 0.1));
  const printMat = Msh(PGeo(0.48, 0.64), std(0xffffff, 0.7, 0, { map: photoTex }));
  printMat.position.z = 0.017;
  printGroup.add(printFrame, printMat);
  officeGroup.add(printGroup);

  // Wall outlet on the front wall (for the power strip cord) — flush to wall face
  const outletPlate = Msh(BGeo(0.09, 0.14, 0.012), matTrim);
  outletPlate.position.set(-0.5, 0.3, -3.744);
  const outletFace = Msh(BGeo(0.07, 0.11, 0.006), std(0xececf2, 0.4));
  outletFace.position.set(-0.5, 0.3, -3.735);
  officeGroup.add(outletPlate, outletFace);

  // ==========================================================================
  // 5. DESK — rounded laminate top, T-legs, feet, tray, mat, grommet
  // ==========================================================================

  const deskGroup = Grp();

  const deskTop = Msh(slabGeo(1.8, 0.05, 0.95, 0.025), matDeskTop);
  deskTop.position.set(0, DESK_Y - 0.05, -0.65);
  // edge banding reveal
  const deskBand = Msh(slabGeo(1.804, 0.014, 0.954, 0.026), std(0xdadae3, 0.5, 0.05));
  deskBand.position.set(0, DESK_Y - 0.052, -0.65);
  deskGroup.add(deskTop, deskBand); // the actual tabletop — everything rests on this

  // T-legs: panel leg + foot bar + levelers + crossbar
  [-0.72, 0.72].forEach((x) => {
    const legPanel = Msh(slabGeo(0.055, 0.66, 0.62, 0.012), matDeskBody);
    legPanel.position.set(x, 0.05, -0.65);
    const footBar = Msh(slabGeo(0.09, 0.035, 0.74, 0.014), matDeskMetal);
    footBar.position.set(x, 0.022, -0.65);
    deskGroup.add(legPanel, footBar);
    [-0.3, 0.3].forEach((dz) => {
      const leveler = Msh(CGeo(0.018, 0.022, 0.022, 10), matDarkPlastic);
      leveler.position.set(x, 0.011, -0.65 + dz);
      deskGroup.add(leveler);
    });
    // leg-to-top mounting plate
    const mount = Msh(BGeo(0.09, 0.012, 0.5), matDeskMetal);
    mount.position.set(x, DESK_Y - 0.056, -0.65);
    deskGroup.add(mount);
  });
  const crossBar = Msh(slabGeo(1.42, 0.05, 0.05, 0.012), matDeskMetal);
  crossBar.position.set(0, 0.16, -0.92);
  deskGroup.add(crossBar);

  // Cable tray under the rear edge
  const trayFloor = Msh(BGeo(1.1, 0.012, 0.14), matDarkPlastic);
  trayFloor.position.set(0, 0.62, -0.95);
  const trayLipF = Msh(BGeo(1.1, 0.06, 0.012), matDarkPlastic);
  trayLipF.position.set(0, 0.65, -0.885);
  const trayLipB = Msh(BGeo(1.1, 0.06, 0.012), matDarkPlastic);
  trayLipB.position.set(0, 0.65, -1.015);
  deskGroup.add(trayFloor, trayLipF, trayLipB);

  // Grommet hole (rear-right of top) where the monitor power passes through
  const grommetRing = Msh(new T.TorusGeometry(0.03, 0.006, 8, 20), matDarkPlastic);
  grommetRing.rotation.x = Math.PI / 2;
  grommetRing.position.set(0.42, DESK_Y + 0.001, -1.0);
  const grommetHole = Msh(new T.CircleGeometry(0.028, 16), matDarkPlastic);
  grommetHole.rotation.x = -Math.PI / 2;
  grommetHole.position.set(0.42, DESK_Y + 0.0005, -1.0);
  deskGroup.add(grommetRing, grommetHole);

  // Extended desk mat with stitched-look border, seated flat on the tabletop.
  // (inner panel 0.5mm proud of the border to avoid coplanar z-fighting)
  const matBase = Msh(slabGeo(1.15, 0.004, 0.55, 0.02, 0.001), matMat);
  matBase.position.set(0, DESK_Y, -0.58);
  const matInner = Msh(slabGeo(1.11, 0.0045, 0.51, 0.018, 0.001), std(0xd0d0da, 0.95, 0, { map: feltTex }));
  matInner.position.set(0, DESK_Y, -0.58);
  deskGroup.add(matBase, matInner);

  officeGroup.add(deskGroup);

  // Contact shadow under the desk
  const deskAO = Msh(PGeo(2.3, 1.4), matAO.clone());
  deskAO.material.opacity = 0.26;
  deskAO.rotation.x = -Math.PI / 2;
  deskAO.position.set(0, 0.004, -0.62);
  officeGroup.add(deskAO);

  // ==========================================================================
  // 6. ERGONOMIC CHAIR (player is seated in it)
  // ==========================================================================

  const chairGroup = Grp();
  chairGroup.position.set(0, 0, -0.05);

  // 5-star base with casters
  const hub = Msh(CGeo(0.05, 0.06, 0.06, 16), matChairFrame);
  hub.position.y = 0.09;
  chairGroup.add(hub);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const armGroup = Grp();
    armGroup.rotation.y = a;
    const arm = Msh(slabGeo(0.05, 0.045, 0.3, 0.016), matChairFrame);
    arm.position.set(0, 0.055, 0.16);
    arm.rotation.x = -0.12;
    const fork = Msh(BGeo(0.03, 0.05, 0.02), matDarkPlastic);
    fork.position.set(0, 0.045, 0.3);
    const wheelL = Msh(CGeo(0.028, 0.028, 0.014, 14), matDarkPlastic);
    wheelL.rotation.z = Math.PI / 2;
    wheelL.position.set(-0.017, 0.028, 0.3);
    const wheelR = Msh(CGeo(0.028, 0.028, 0.014, 14), matDarkPlastic);
    wheelR.rotation.z = Math.PI / 2;
    wheelR.position.set(0.017, 0.028, 0.3);
    const hubCap = Msh(CGeo(0.012, 0.012, 0.04, 10), matChrome);
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.set(0, 0.028, 0.3);
    armGroup.add(arm, fork, wheelL, wheelR, hubCap);
    chairGroup.add(armGroup);
  }

  // Gas lift: outer cylinder + chrome piston + collar
  const liftOuter = Msh(CGeo(0.032, 0.038, 0.16, 14), matDarkPlastic);
  liftOuter.position.y = 0.18;
  const liftPiston = Msh(CGeo(0.024, 0.024, 0.16, 14), matChrome);
  liftPiston.position.y = 0.3;
  const liftCollar = Msh(ConeGeo(0.05, 0.05, 0.035, 14), matChairFrame);
  liftCollar.position.y = 0.385;
  chairGroup.add(liftOuter, liftPiston, liftCollar);

  // Seat mechanism + tilt knob + lever
  const mech = Msh(BGeo(0.2, 0.05, 0.24), matDarkPlastic);
  mech.position.set(0, 0.42, 0.02);
  const tensionKnob = Msh(CGeo(0.03, 0.03, 0.035, 12), matDarkPlastic);
  tensionKnob.position.set(0, 0.385, 0.02);
  const leverArm = Msh(CGeo(0.007, 0.007, 0.1, 8), matChrome);
  leverArm.rotation.z = Math.PI / 2;
  leverArm.position.set(0.13, 0.415, 0.08);
  const leverBall = Msh(SGeo(0.014, 10, 10), matDarkPlastic);
  leverBall.position.set(0.185, 0.415, 0.08);
  chairGroup.add(mech, tensionKnob, leverArm, leverBall);

  // Seat cushion (rounded slab + waterfall front lip)
  const seatCushion = Msh(slabGeo(0.5, 0.085, 0.47, 0.05, 0.02), matChairFabric);
  seatCushion.position.set(0, 0.445, 0);
  const seatLip = Msh(slabGeo(0.46, 0.03, 0.09, 0.03, 0.01), matChairFabric);
  seatLip.position.set(0, 0.455, -0.245);
  seatLip.rotation.x = 0.35;
  chairGroup.add(seatCushion, seatLip);

  // Backrest: curved mesh shell rooted into the seat, side frame posts,
  // lumbar roll, headrest. (No free-standing spine — it read as a stray bar
  // in front of the mesh; the side posts carry the frame instead.)
  // NOTE: slabGeo bottoms sit at y=0 (bottom-anchored), not centered.

  // Curved mesh panel: vertical cylinder axis placed IN FRONT of the sitter so
  // the arc surface lands behind the seat (z≈0.20-0.25), concave toward them.
  // Taller (0.62) so its bottom (y=0.48) plugs into the seat cushion (top 0.53).
  const backShell = Msh(
    new T.CylinderGeometry(0.62, 0.62, 0.62, 24, 1, true, -0.42, 0.84),
    matChairMesh
  );
  backShell.position.set(0, 0.79, -0.37);
  chairGroup.add(backShell);

  // Side frame posts: seat cushion (y 0.445-0.53) up to the mesh top (1.10),
  // sitting exactly on the mesh edges (x=±0.253, z≈0.20)
  [-0.25, 0.25].forEach((x) => {
    const post = Msh(slabGeo(0.03, 0.6, 0.04, 0.008), matChairFrame);
    post.position.set(x, 0.5, 0.2);
    chairGroup.add(post);
  });

  const lumbar = Msh(new T.CapsuleGeometry(0.045, 0.3, 6, 12), matChairFabric);
  lumbar.rotation.z = Math.PI / 2;
  lumbar.position.set(0, 0.72, 0.22);
  chairGroup.add(lumbar);

  // Headrest: posts embedded in the mesh top edge (mesh surface z≈0.243 at
  // x=±0.09), pad seated on the post tops (y=1.24)
  [-0.09, 0.09].forEach((x) => {
    const hp = Msh(CGeo(0.008, 0.008, 0.16, 8), matChairFrame);
    hp.position.set(x, 1.16, 0.24);
    chairGroup.add(hp);
  });
  const headrest = Msh(slabGeo(0.3, 0.06, 0.12, 0.035, 0.015), matChairFabric);
  headrest.position.set(0, 1.24, 0.23);
  headrest.rotation.x = -0.2;
  chairGroup.add(headrest);

  // Armrests: bracket from the seat side + post + pad. Light pads (dark pads
  // read as floating black slabs against the white room) and a thicker,
  // darker support column so the connection is visible at any distance.
  const matArmPost = std(0xb0b0bc, 0.5, 0.25);
  const matArmPad = std(0xdcdce4, 0.7, 0.05);
  [-0.27, 0.27].forEach((x) => {
    const bracket = Msh(BGeo(0.08, 0.028, 0.07), matChairFrame);
    bracket.position.set(x - Math.sign(x) * 0.015, 0.478, 0.02);
    const armPost = Msh(slabGeo(0.045, 0.17, 0.055, 0.012), matArmPost);
    armPost.position.set(x, 0.47, 0.02);
    const armPad = Msh(slabGeo(0.07, 0.03, 0.24, 0.025, 0.008), matArmPad);
    armPad.position.set(x, 0.635, 0.0); // overlaps the post top (0.64) → connected
    chairGroup.add(bracket, armPost, armPad);
  });

  officeGroup.add(chairGroup);

  const chairAO = Msh(new T.CircleGeometry(0.42, 24), matAO.clone());
  chairAO.material.opacity = 0.22;
  chairAO.rotation.x = -Math.PI / 2;
  chairAO.position.set(0, 0.005, -0.05);
  officeGroup.add(chairAO);

  // ==========================================================================
  // 7. LEGION-STYLE GAMING LAPTOP (individual keycaps via InstancedMesh)
  // ==========================================================================

  const legionGroup = Grp();
  legionGroup.position.set(-0.28, MAT_Y + 0.001, -0.54);
  legionGroup.rotation.y = 0.08;

  // Base chassis with rounded edges + rubber feet
  const chassis = Msh(slabGeo(0.365, 0.016, 0.26, 0.012, 0.003), matAluminum);
  chassis.position.y = 0.004;
  legionGroup.add(chassis);
  const bottomPlate = Msh(slabGeo(0.34, 0.006, 0.24, 0.01), std(0xb8b8c2, 0.5, 0.4));
  bottomPlate.position.y = 0.0;
  legionGroup.add(bottomPlate);
  [[-0.15, -0.1], [0.15, -0.1], [-0.15, 0.1], [0.15, 0.1]].forEach(([x, z]) => {
    const foot = Msh(CGeo(0.009, 0.009, 0.004, 10), matDarkPlastic);
    foot.position.set(x, 0.002, z);
    legionGroup.add(foot);
  });

  // Keyboard well + instanced keycaps (well flush with the deck top = 0.020)
  const kbWell = Msh(slabGeo(0.325, 0.004, 0.145, 0.006, 0.001), matDarkPlastic);
  kbWell.position.set(0, 0.017, -0.035);
  legionGroup.add(kbWell);

  const keyGeo = slabGeo(0.0195, 0.0055, 0.0165, 0.003, 0.0012);
  const keyMat = std(0xdcdce4, 0.55, 0.05);
  const keySlots = [];
  const ROWS = 6, COLS = 14;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // leave gaps for spacebar row layout
      if (r === ROWS - 1 && c > 3 && c < 10) continue;
      keySlots.push({
        x: (c - (COLS - 1) / 2) * 0.0225,
        z: -0.093 + r * 0.0235,
        sx: r === 0 ? 0.86 : 1,           // function row slightly smaller
        sz: r === 0 ? 0.8 : 1
      });
    }
  }
  // spacebar + modifier row extras
  keySlots.push({ x: -0.011, z: -0.093 + 5 * 0.0235, sx: 4.9, sz: 1 }); // spacebar
  const keys = new T.InstancedMesh(keyGeo, keyMat, keySlots.length);
  const kd = new T.Object3D();
  keySlots.forEach((k, i) => {
    kd.position.set(k.x, 0.021, k.z); // key bases rest on the well top
    kd.scale.set(k.sx, 1, k.sz);
    kd.updateMatrix();
    keys.setMatrixAt(i, kd.matrix);
  });
  keys.instanceMatrix.needsUpdate = true;
  legionGroup.add(keys);

  // Speaker grilles flanking the keyboard
  [-0.163, 0.163].forEach((x) => {
    const grille = Msh(PGeo(0.022, 0.13), std(0xffffff, 0.7, 0.1, { map: grilleTex }));
    grille.rotation.x = -Math.PI / 2;
    grille.position.set(x, 0.0202, -0.035);
    legionGroup.add(grille);
  });

  // Trackpad: seam + glass-like pad (flush with the deck)
  const padSeam = Msh(slabGeo(0.135, 0.002, 0.088, 0.006, 0.0005), matDarkPlastic);
  padSeam.position.set(0, 0.0185, 0.075);
  const pad = Msh(slabGeo(0.128, 0.0025, 0.082, 0.005, 0.0008),
    phys(0xe6e6ee, { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06, metalness: 0.05 }));
  pad.position.set(0, 0.0188, 0.075);
  legionGroup.add(padSeam, pad);

  // Power button + LED on the hinge deck beside the keyboard well
  const powerBtn = Msh(CGeo(0.006, 0.006, 0.003, 12), std(0xcfcfd8, 0.35, 0.5));
  powerBtn.position.set(0.148, 0.0205, -0.114);
  const powerLed = Msh(CGeo(0.0025, 0.0025, 0.0035, 8), std(0xffffff, 0.3, 0, { emissive: 0xeef2ff, emissiveIntensity: 1.8 }));
  powerLed.position.set(0.148, 0.021, -0.114);
  legionGroup.add(powerBtn, powerLed);

  // Hinges + rear shelf with exhaust vents
  [-0.12, 0.12].forEach((x) => {
    const hinge = Msh(CGeo(0.007, 0.007, 0.05, 10), matDarkPlastic);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(x, 0.018, -0.122);
    legionGroup.add(hinge);
  });
  const rearShelf = Msh(slabGeo(0.36, 0.015, 0.042, 0.006, 0.002), std(0x3a3a44, 0.5, 0.2));
  rearShelf.position.set(0, 0.012, -0.14);
  const shelfVents = Msh(PGeo(0.3, 0.03), std(0xffffff, 0.6, 0.1, { map: grilleTex }));
  shelfVents.position.set(0, 0.012, -0.1615);
  shelfVents.rotation.y = Math.PI; // face outward (rear)
  legionGroup.add(rearShelf, shelfVents);
  // exhaust grilles on the shelf TOP (shelf top = 0.012 + 0.015 = 0.027)
  [-0.09, 0.09].forEach((x) => {
    const ex = Msh(PGeo(0.1, 0.028), std(0xffffff, 0.6, 0.1, { map: grilleTex }));
    ex.rotation.x = -Math.PI / 2;
    ex.position.set(x, 0.0272, -0.14);
    legionGroup.add(ex);
  });

  // Side ports (left: 2× USB-C, jack; right: USB-A, vent slots, security)
  const portMat = matDarkPlastic;
  [[-0.183, -0.06, 0.011, 0.004], [-0.183, -0.03, 0.011, 0.004], [-0.183, 0.0, 0.008, 0.008]].forEach(([x, z, w, h]) => {
    const p = Msh(BGeo(0.004, h, w), portMat);
    p.position.set(x, 0.012, z);
    legionGroup.add(p);
  });
  const usbA = Msh(BGeo(0.004, 0.006, 0.014), portMat);
  usbA.position.set(0.183, 0.012, -0.05);
  const secSlot = Msh(BGeo(0.004, 0.003, 0.009), portMat);
  secSlot.position.set(0.183, 0.012, 0.02);
  legionGroup.add(usbA, secSlot);
  for (let i = 0; i < 5; i++) {
    const sv = Msh(BGeo(0.004, 0.008, 0.0035), portMat);
    sv.position.set(0.183, 0.012, -0.115 + i * 0.012);
    legionGroup.add(sv);
  }

  // Lid: hinge group, aluminum shell, bezel, screen, webcam, emblem
  const lidGroup = Grp();
  lidGroup.position.set(0, 0.018, -0.122);
  lidGroup.rotation.x = -0.34;

  const lidShell = Msh(slabGeo(0.362, 0.009, 0.235, 0.01, 0.002), matAluminum);
  lidShell.rotation.x = Math.PI / 2;
  lidShell.position.set(0, 0.117, -0.006);
  const lidEmblem = Msh(PGeo(0.045, 0.045), std(0xffffff, 0.4, 0.3, { map: logoTex, transparent: true }));
  lidEmblem.position.set(0, 0.117, -0.0115);
  lidEmblem.rotation.y = Math.PI;

  const bezel = Msh(slabGeo(0.352, 0.004, 0.225, 0.008, 0.001), std(0x1c1c24, 0.45, 0.1));
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.117, 0.0035);

  const lidScreen = Msh(PGeo(0.335, 0.208), phys(0xffffff, {
    map: laptopTex, emissive: 0xffffff, emissiveMap: laptopTex, emissiveIntensity: 0.6,
    roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05
  }));
  lidScreen.position.set(0, 0.117, 0.0086); // in front of the bezel (0.0035..0.0075)

  const webcam = Msh(CGeo(0.0035, 0.0035, 0.002, 10), matDarkPlastic);
  webcam.rotation.x = Math.PI / 2;
  webcam.position.set(0, 0.2265, 0.0088);
  const webLed = Msh(SGeo(0.0012, 6, 6), std(0xffffff, 0.3, 0, { emissive: 0xdfffe8, emissiveIntensity: 2 }));
  webLed.position.set(0.012, 0.2265, 0.0088);

  lidGroup.add(lidShell, lidEmblem, bezel, lidScreen, webcam, webLed);
  legionGroup.add(lidGroup);

  officeGroup.add(legionGroup);

  // Laptop screen glow (kept gentle)
  const laptopGlow = new T.PointLight(0xdde6ff, 0.09, 1.1, 2);
  laptopGlow.position.set(-0.28, 0.95, -0.44);
  officeGroup.add(laptopGlow);

  // ==========================================================================
  // 8. EXTERNAL MONITOR — articulating arm, thin bezels, glowing panel
  // ==========================================================================

  const monitorGroup = Grp();
  monitorGroup.position.set(0.18, DESK_Y, -0.66);
  monitorGroup.rotation.y = -0.08;

  // Weighted base stand (sits on the desk behind the mat)
  const basePlate = Msh(slabGeo(0.24, 0.018, 0.17, 0.03, 0.004), matDeskMetal);
  basePlate.position.set(0, 0.001, -0.3);
  const basePad = Msh(slabGeo(0.2, 0.004, 0.13, 0.025, 0.001), matDarkPlastic);
  basePad.position.set(0, 0.0, -0.3);
  monitorGroup.add(basePlate, basePad);

  // Pole → lower arm → elbow → upper arm → VESA (mid-gray so the arm reads as
  // a solid mount against the white room instead of the monitor floating)
  const matMonArm = std(0x9c9ca8, 0.42, 0.5);
  const pole = Msh(CGeo(0.017, 0.02, 0.3, 14), matMonArm);
  pole.position.set(0, 0.16, -0.3);
  const elbowLow = Msh(SGeo(0.024, 12, 12), matMonArm);
  elbowLow.position.set(0, 0.31, -0.3);
  const lowerArm = Msh(CGeo(0.014, 0.014, 0.21, 12), matMonArm);
  lowerArm.rotation.x = Math.PI / 2 - 0.25;
  lowerArm.position.set(0, 0.335, -0.2);
  const elbowUp = Msh(SGeo(0.021, 12, 12), matMonArm);
  elbowUp.position.set(0, 0.36, -0.1);
  const upperArm = Msh(CGeo(0.013, 0.013, 0.1, 12), matMonArm);
  upperArm.rotation.x = Math.PI / 2;
  upperArm.position.set(0, 0.355, -0.06);
  const vesa = Msh(slabGeo(0.1, 0.022, 0.1, 0.008, 0.003), matMonArm);
  vesa.rotation.x = Math.PI / 2;
  vesa.position.set(0, 0.34, -0.03); // behind the monitor shell back (-0.016)
  // cable clips along the arm
  const clip1 = Msh(BGeo(0.02, 0.012, 0.03), matDarkPlastic);
  clip1.position.set(0, 0.325, -0.22);
  monitorGroup.add(pole, elbowLow, lowerArm, elbowUp, upperArm, vesa, clip1);

  // Monitor head: back shell, bezel frame, chin with brand, screen, LEDs, ports
  const monHead = Grp();
  monHead.position.set(0, 0.32, 0.012);

  const monBack = Msh(slabGeo(0.73, 0.035, 0.43, 0.014, 0.004), std(0xe6e6ee, 0.42, 0.25));
  monBack.rotation.x = Math.PI / 2;
  monBack.position.set(0, 0, -0.028); // shell back face clears the display plane (z=0.0125)
  const backVents = Msh(PGeo(0.5, 0.05), std(0xffffff, 0.6, 0.15, { map: grilleTex }));
  backVents.position.set(0, 0.14, -0.039);
  backVents.rotation.y = Math.PI;
  // port recesses + plugged heads (DP + power)
  const portRecess = Msh(BGeo(0.16, 0.035, 0.012), matDarkPlastic);
  portRecess.position.set(0.12, -0.16, -0.036);
  const dpHead = Msh(BGeo(0.022, 0.012, 0.03), std(0x4a4a55, 0.5, 0.3));
  dpHead.position.set(0.09, -0.16, -0.05);
  const pwrHead = Msh(BGeo(0.018, 0.012, 0.03), std(0x4a4a55, 0.5, 0.3));
  pwrHead.position.set(0.15, -0.16, -0.05);
  monHead.add(monBack, backVents, portRecess, dpHead, pwrHead);

  // Bezel frame (thin, dark) + thicker chin
  const bezelMat = std(0x26262e, 0.38, 0.15);
  const bzT = Msh(BGeo(0.73, 0.014, 0.024), bezelMat); bzT.position.set(0, 0.208, 0.006);
  const bzB = Msh(BGeo(0.73, 0.032, 0.024), bezelMat); bzB.position.set(0, -0.207, 0.006);
  const bzL = Msh(BGeo(0.014, 0.43, 0.024), bezelMat); bzL.position.set(-0.358, 0, 0.006);
  const bzR = Msh(BGeo(0.014, 0.43, 0.024), bezelMat); bzR.position.set(0.358, 0, 0.006);
  const chinBrand = Msh(PGeo(0.3, 0.026), std(0xffffff, 0.5, 0, { map: brandTex, transparent: true }));
  chinBrand.position.set(0, -0.207, 0.019);
  const powerLedMon = Msh(SGeo(0.0035, 8, 8), std(0xffffff, 0.3, 0, { emissive: 0xf4f7ff, emissiveIntensity: 2.4 }));
  powerLedMon.position.set(0.33, -0.207, 0.019);
  monHead.add(bzT, bzB, bzL, bzR, chinBrand, powerLedMon);

  // The display surface (story portal — keeps its userData flag)
  const monitorScreen = Msh(PGeo(0.7, 0.395), phys(0xffffff, {
    map: monitorTex,
    emissive: 0xffffff,
    emissiveMap: monitorTex,
    emissiveIntensity: 0.55,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.04
  }));
  monitorScreen.position.set(0, 0.005, 0.0125);
  monitorScreen.userData.isMonitorPortal = true;
  monHead.add(monitorScreen);

  monitorGroup.add(monHead);
  officeGroup.add(monitorGroup);

  // Monitor glow spilling onto the desk
  const monitorGlow = new T.PointLight(0xcdd8ff, 0.18, 1.6, 2);
  monitorGlow.position.set(0.18, 1.1, -0.42);
  officeGroup.add(monitorGlow);

  // ==========================================================================
  // 9. CABLES — smooth tubes with connector heads
  // ==========================================================================

  const connectorMat = std(0x3c3c46, 0.45, 0.35);

  // Laptop → monitor (DP, across the rear of the desk, ends at the monitor's
  // real DP port: monitorGroup(0.18,·,-0.66) + monHead + portRecess)
  const dpCable = cable([
    [-0.10, 0.778, -0.58], [-0.02, 0.772, -0.72], [0.08, 0.775, -0.80],
    [0.18, 0.80, -0.82], [0.26, 0.86, -0.76], [0.3015, 0.9225, -0.6743]
  ], 0.0045, matCable, 56);
  const dpHeadL = Msh(BGeo(0.016, 0.008, 0.03), connectorMat);
  dpHeadL.position.set(-0.10, 0.778, -0.575);
  const dpHeadR = Msh(BGeo(0.016, 0.008, 0.03), connectorMat);
  dpHeadR.position.set(0.3015, 0.9225, -0.6743);
  dpHeadR.rotation.set(0.4, 0.3, 0);
  officeGroup.add(dpCable, dpHeadL, dpHeadR);

  // Monitor power → grommet → under desk → power strip
  const monPower = cable([
    [0.3325, 0.9225, -0.6859], [0.40, 0.88, -0.80], [0.42, 0.82, -0.92],
    [0.42, 0.77, -1.00], [0.40, 0.55, -1.02], [0.30, 0.20, -1.00], [0.10, 0.05, -0.95]
  ], 0.005, matCableLight, 56);
  officeGroup.add(monPower);

  // Laptop charger brick + cables (moved to mid-desk so it no longer sits
  // inside the waste bin at x≈-0.55, and its cable doesn't cross the bin)
  const brick = Msh(slabGeo(0.095, 0.032, 0.095, 0.012, 0.004), std(0x4a4a54, 0.55, 0.2));
  brick.position.set(-0.24, 0.0, -0.92); // rests on the floor
  const brickLed = Msh(SGeo(0.003, 6, 6), std(0xffffff, 0.3, 0, { emissive: 0xe8f0ff, emissiveIntensity: 1.6 }));
  brickLed.position.set(-0.20, 0.034, -0.90);
  const brickToLaptop = cable([
    [-0.24, 0.03, -0.90], [-0.28, 0.25, -0.86], [-0.34, 0.55, -0.74], [-0.42, 0.75, -0.62], [-0.4648, 0.777, -0.556]
  ], 0.004, matCable, 40);
  const brickHead = Msh(BGeo(0.012, 0.006, 0.018), connectorMat);
  brickHead.position.set(-0.4648, 0.777, -0.556);
  const brickToStrip = cable([
    [-0.24, 0.02, -0.94], [-0.20, 0.015, -0.97], [-0.16, 0.02, -0.97], [-0.12, 0.035, -0.96]
  ], 0.004, matCable, 24);
  officeGroup.add(brick, brickLed, brickToLaptop, brickHead, brickToStrip);

  // Wireless charging disc under the phone (flat pad + LED ring + trailing cable)
  const chargerDisc = Msh(CGeo(0.055, 0.058, 0.006, 28), std(0x24242c, 0.6, 0.15));
  chargerDisc.position.set(0.44, MAT_Y + 0.003, -0.42);
  const chargerRing = Msh(new T.TorusGeometry(0.048, 0.0022, 8, 36),
    std(0xffffff, 0.4, 0.1, { emissive: 0xdfe8ff, emissiveIntensity: 1.2 }));
  chargerRing.rotation.x = Math.PI / 2;
  chargerRing.position.set(0.44, MAT_Y + 0.0062, -0.42);
  const chargerCable = cable([
    [0.49, MAT_Y + 0.0035, -0.46], [0.55, MAT_Y + 0.0025, -0.56],
    [0.60, MAT_Y + 0.002, -0.70], [0.64, DESK_Y + 0.002, -0.82]
  ], 0.0022, matCableLight, 24);
  officeGroup.add(chargerDisc, chargerRing, chargerCable);

  // Power strip on the floor + cord to the wall outlet
  const strip = Msh(slabGeo(0.26, 0.035, 0.065, 0.01, 0.003), std(0xf0f0f5, 0.5, 0.05));
  strip.position.set(0.0, 0.0005, -0.95); // sits ON the floor (slabGeo is bottom-anchored)
  const stripSwitch = Msh(BGeo(0.03, 0.006, 0.02), std(0xd8d8e0, 0.4));
  stripSwitch.position.set(-0.1, 0.0355, -0.95);
  const stripLed = Msh(SGeo(0.0035, 6, 6), std(0xffffff, 0.3, 0, { emissive: 0xfff0d8, emissiveIntensity: 1.8 }));
  stripLed.position.set(-0.1, 0.0395, -0.95);
  [-0.03, 0.04, 0.1].forEach((x) => {
    const socket = Msh(BGeo(0.028, 0.004, 0.03), matDarkPlastic);
    socket.position.set(x, 0.034, -0.95);
    officeGroup.add(socket);
  });
  // two adapters plugged in (resting on the strip top = 0.0355)
  const ad1 = Msh(slabGeo(0.045, 0.03, 0.05, 0.008, 0.003), std(0x55555f, 0.6, 0.15));
  ad1.position.set(0.04, 0.0355, -0.95);
  const ad2 = Msh(slabGeo(0.04, 0.028, 0.048, 0.008, 0.003), std(0x55555f, 0.6, 0.15));
  ad2.position.set(0.1, 0.0345, -0.95);
  officeGroup.add(strip, stripSwitch, stripLed, ad1, ad2);

  const stripCord = cable([
    [-0.12, 0.02, -0.95], [-0.3, 0.015, -1.3], [-0.45, 0.012, -2.2],
    [-0.5, 0.05, -3.2], [-0.5, 0.22, -3.68], [-0.5, 0.3, -3.735]
  ], 0.0045, matCableLight, 64);
  officeGroup.add(stripCord);

  const stripAO = Msh(new T.CircleGeometry(0.2, 18), matAO.clone());
  stripAO.material.opacity = 0.2;
  stripAO.rotation.x = -Math.PI / 2;
  stripAO.position.set(0, 0.004, -0.95);
  officeGroup.add(stripAO);

  // ==========================================================================
  // 10. RUBIK'S CUBE — 27 cubies, classic colored stickers, one clean 90° turn
  // ==========================================================================

  const cubeGroup = Grp();
  cubeGroup.position.set(-0.52, MAT_Y + 0.0313, -0.42);
  cubeGroup.rotation.y = 0.44;

  const cubieSize = 0.0196, cubieGap = 0.0014;
  const pitch = cubieSize + cubieGap;
  const cubieGeo = new T.BoxGeometry(cubieSize, cubieSize, cubieSize);
  const matCubieBody = std(0x17171d, 0.45, 0.1); // dark plastic body
  const stickerMat = (c) => std(c, 0.3, 0.02);
  // BoxGeometry material order: +x, -x, +y, -y, +z, -z
  const matSticker = {
    px: stickerMat(0xcf3a30), // right  — red
    nx: stickerMat(0xe8821e), // left   — orange
    py: stickerMat(0xf4f4ee), // up     — white
    ny: stickerMat(0xf5cf1d), // down   — yellow
    pz: stickerMat(0x2fa04c), // front  — green
    nz: stickerMat(0x2b5fc7)  // back   — blue
  };
  // solid dark core so the seams read as thin plastic lines, never see-through
  const cubeCore = Msh(BGeo(pitch * 3 - 0.005, pitch * 3 - 0.005, pitch * 3 - 0.005), matCubieBody);
  cubeGroup.add(cubeCore);

  const layerGroups = [Grp(), Grp(), Grp()]; // bottom / middle / top
  layerGroups.forEach((g) => cubeGroup.add(g));
  for (let ix = 0; ix < 3; ix++) {
    for (let iy = 0; iy < 3; iy++) {
      for (let iz = 0; iz < 3; iz++) {
        const mats = [
          ix === 2 ? matSticker.px : matCubieBody,
          ix === 0 ? matSticker.nx : matCubieBody,
          iy === 2 ? matSticker.py : matCubieBody,
          iy === 0 ? matSticker.ny : matCubieBody,
          iz === 2 ? matSticker.pz : matCubieBody,
          iz === 0 ? matSticker.nz : matCubieBody
        ];
        const cubie = Msh(cubieGeo, mats);
        cubie.position.set((ix - 1) * pitch, (iy - 1) * pitch, (iz - 1) * pitch);
        layerGroups[iy].add(cubie);
      }
    }
  }
  // one clean 90° turn — reads as "mid-solve", not broken
  layerGroups[2].rotation.y = Math.PI / 2;
  let cubeTwistTarget = Math.PI / 2;
  officeGroup.add(cubeGroup);

  const cubeAO = Msh(new T.CircleGeometry(0.052, 18), matAO.clone());
  cubeAO.material.opacity = 0.26;
  cubeAO.rotation.x = -Math.PI / 2;
  cubeAO.position.set(-0.52, MAT_Y + 0.0012, -0.42);
  officeGroup.add(cubeAO);

  // ==========================================================================
  // 11. SMARTPHONE — charging on the desk, Maya about to call
  // ==========================================================================

  const phoneGroup = Grp();
  phoneGroup.position.set(0.44, MAT_Y + 0.0062, -0.42); // resting on the wireless pad
  phoneGroup.rotation.y = -0.15;
  const phoneHomePos = phoneGroup.position.clone();
  const phoneHomeQuat = phoneGroup.quaternion.clone();

  const phoneBody = Msh(slabGeo(0.074, 0.0085, 0.152, 0.011, 0.002),
    std(0xd6d6de, 0.3, 0.65)); // aluminum frame
  phoneBody.position.y = 0.001;
  const phoneBackGlass = Msh(slabGeo(0.07, 0.002, 0.148, 0.01, 0.0006), phys(0xe8e8f0, { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 }));
  phoneBackGlass.position.y = 0.0005;
  // face-up: dark bezel slab + screen on top
  const phoneBezel = Msh(slabGeo(0.071, 0.0015, 0.149, 0.01, 0.0005), std(0x101016, 0.4, 0.1));
  phoneBezel.position.y = 0.0088;
  const phoneScreen = Msh(PGeo(0.0695, 0.1173), phys(0xffffff, {
    map: phoneTex, emissive: 0xffffff, emissiveMap: phoneTex, emissiveIntensity: 0.7,
    roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04
  }));
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.0106; // above the bezel top (0.0103)
  // punch-hole camera — tucked inside the bezel (hidden, no circle on the UI)
  const punchCam = Msh(CGeo(0.0035, 0.0035, 0.001, 10), matGlassDark);
  punchCam.position.set(0, 0.009, -0.062);

  // side buttons (right edge: power; left edge: volume rocker)
  const powerSide = Msh(BGeo(0.002, 0.004, 0.022), std(0xc4c4cc, 0.35, 0.6));
  powerSide.position.set(0.0375, 0.005, -0.02);
  const volRock = Msh(BGeo(0.002, 0.004, 0.034), std(0xc4c4cc, 0.35, 0.6));
  volRock.position.set(-0.0375, 0.005, -0.02);
  // bottom edge: USB-C + speaker/mic holes
  const usbc = Msh(BGeo(0.009, 0.003, 0.004), matDarkPlastic);
  usbc.position.set(0, 0.005, 0.0755);
  for (let i = 0; i < 3; i++) {
    const spk = Msh(CGeo(0.0012, 0.0012, 0.003, 6), matDarkPlastic);
    spk.rotation.x = Math.PI / 2;
    spk.position.set(0.014 + i * 0.006, 0.005, 0.0755);
    phoneGroup.add(spk);
  }
  const micHole = Msh(CGeo(0.0012, 0.0012, 0.003, 6), matDarkPlastic);
  micHole.rotation.x = Math.PI / 2;
  micHole.position.set(-0.018, 0.005, 0.0755);
  // top edge: secondary mic
  const topMic = Msh(CGeo(0.0012, 0.0012, 0.003, 6), matDarkPlastic);
  topMic.rotation.x = Math.PI / 2;
  topMic.position.set(0, 0.005, -0.0755);

  phoneGroup.add(phoneBody, phoneBackGlass, phoneBezel, phoneScreen, punchCam,
    powerSide, volRock, usbc, micHole, topMic);

  // Pulsing ring indicator — lives on the DESK around the wireless charger so
  // it never travels with the phone (no circle behind it in hand)
  const phoneRing = Msh(new T.RingGeometry(0.075, 0.09, 40), BMat({
    color: 0xff79c6,
    transparent: true,
    opacity: 0,
    side: T.DoubleSide
  }));
  phoneRing.rotation.x = -Math.PI / 2;
  phoneRing.position.set(0.44, MAT_Y + 0.0065, -0.42);
  officeGroup.add(phoneRing);
  phoneGroup.userData.isDeskPhone = true;
  phoneGroup.userData.isPhone = true; // the carried phone drives the call UI
  phoneBody.userData.isDeskPhone = phoneScreen.userData.isDeskPhone = true;
  officeGroup.add(phoneGroup);

  // ==========================================================================
  // 12. DESK PROPS — mug, headphones, mouse, pens, books, glasses, plant,
  //     photo frame, trash bin (all procedural, white palette)
  // ==========================================================================

  // --- Ceramic mug with coffee + felt coaster ---
  const mugGroup = Grp();
  mugGroup.position.set(-0.62, DESK_Y, -0.75);
  const coaster = Msh(CGeo(0.055, 0.055, 0.004, 24), std(0xc8c8d2, 0.95));
  coaster.position.y = 0.002;
  const mugProfile = [
    new T.Vector2(0.001, 0.004), new T.Vector2(0.036, 0.004), new T.Vector2(0.040, 0.008),
    new T.Vector2(0.041, 0.045), new T.Vector2(0.0435, 0.088), new T.Vector2(0.0425, 0.092),
    new T.Vector2(0.0395, 0.092), new T.Vector2(0.0385, 0.086), new T.Vector2(0.037, 0.045),
    new T.Vector2(0.036, 0.012), new T.Vector2(0.030, 0.008), new T.Vector2(0.001, 0.008)
  ];
  const mugBody = Msh(new T.LatheGeometry(mugProfile, 28), matCeramic);
  mugBody.position.y = 0.0; // base sits exactly on the coaster top (0.004)
  const coffee = Msh(new T.CircleGeometry(0.0375, 24), std(0x2e2620, 0.25, 0.1));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.082;
  const mugHandle = Msh(new T.TorusGeometry(0.026, 0.0062, 10, 22, Math.PI * 1.25), matCeramic);
  mugHandle.position.set(0.052, 0.052, 0);
  mugHandle.rotation.z = -Math.PI * 0.62; // C opening faces the mug wall (XY plane)
  mugGroup.add(coaster, mugBody, coffee, mugHandle);
  officeGroup.add(mugGroup);

  // --- Headphone stand + headphones ---
  const hpGroup = Grp();
  hpGroup.position.set(0.62, DESK_Y, -0.82);
  hpGroup.rotation.y = -0.5;
  const hpBase = Msh(CGeo(0.055, 0.062, 0.014, 24), std(0xd0d0da, 0.5, 0.2));
  hpBase.position.y = 0.007;
  const hpBaseFelt = Msh(CGeo(0.05, 0.05, 0.004, 24), std(0xb8b8c4, 0.95));
  hpBaseFelt.position.y = 0.016;
  const neckCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.014, 0), new T.Vector3(0, 0.09, -0.012),
    new T.Vector3(0, 0.16, -0.006), new T.Vector3(0, 0.2, 0.012)
  ]);
  const hpNeck = Msh(new T.TubeGeometry(neckCurve, 20, 0.009, 10, false), std(0xd8d8e2, 0.4, 0.3));
  const hpSaddle = Msh(new T.TorusGeometry(0.028, 0.011, 10, 18, Math.PI), std(0xe4e4ec, 0.7));
  hpSaddle.position.set(0, 0.202, 0.012);
  hpSaddle.rotation.set(Math.PI / 2, 0, Math.PI);
  hpGroup.add(hpBase, hpBaseFelt, hpNeck, hpSaddle);

  // headphones draped on the stand (arch opening DOWN so it rests on the saddle)
  const bandOuter = Msh(new T.TorusGeometry(0.072, 0.008, 10, 26, Math.PI * 1.05), std(0xe8e8f0, 0.55));
  bandOuter.position.set(0, 0.149, 0.012);
  bandOuter.rotation.z = -Math.PI * 0.025;
  const bandPad = Msh(new T.TorusGeometry(0.062, 0.007, 10, 22, Math.PI * 0.7), std(0xc8c8d4, 0.9));
  bandPad.position.set(0, 0.149, 0.012);
  bandPad.rotation.z = Math.PI * 0.15;
  hpGroup.add(bandOuter, bandPad);
  [-1, 1].forEach((s) => {
    const yoke = Msh(new T.TorusGeometry(0.02, 0.0035, 8, 14, Math.PI), std(0xd0d0da, 0.45, 0.3));
    yoke.position.set(s * 0.0718, 0.135, 0.012); // bridges band end (0.143) to cup top (0.114)
    yoke.rotation.set(0, Math.PI / 2, s * 0.2);
    const cup = Msh(CGeo(0.032, 0.034, 0.022, 20), std(0xe0e0e8, 0.4, 0.15));
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.082, 0.082, 0.012);
    const cupRing = Msh(new T.TorusGeometry(0.03, 0.004, 8, 20), std(0xb4b4c0, 0.5, 0.3));
    cupRing.rotation.y = Math.PI / 2;
    cupRing.position.set(s * 0.093, 0.082, 0.012);
    const pad = Msh(new T.TorusGeometry(0.026, 0.008, 10, 20), std(0x9a9aa6, 0.95));
    pad.rotation.y = Math.PI / 2;
    pad.position.set(s * 0.069, 0.082, 0.012);
    const cupMesh = Msh(new T.CircleGeometry(0.024, 18), std(0xffffff, 0.7, 0.1, { map: grilleTex }));
    cupMesh.rotation.y = s * Math.PI / 2;
    cupMesh.position.set(s * 0.0685, 0.082, 0.012);
    hpGroup.add(yoke, cup, cupRing, pad, cupMesh);
  });
  officeGroup.add(hpGroup);

  // --- Wireless mouse on the mat ---
  const mouseGroup = Grp();
  mouseGroup.position.set(0.1, MAT_Y, -0.45);
  mouseGroup.rotation.y = 0.35;
  const mouseShell = Msh(SGeo(0.03, 20, 14), phys(0xf0f0f6, { roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.1 }));
  mouseShell.scale.set(0.62, 0.5, 1.05);
  mouseShell.position.y = 0.012;
  const mouseBottom = Msh(SGeo(0.03, 16, 10), std(0x3a3a44, 0.6));
  mouseBottom.scale.set(0.6, 0.18, 1.02);
  mouseBottom.position.y = 0.006;
  const scrollWheel = Msh(CGeo(0.005, 0.005, 0.004, 10), matDarkPlastic);
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.024, -0.012);
  const mouseSeam = Msh(new T.TorusGeometry(0.0295, 0.0006, 6, 24, Math.PI), std(0xc4c4ce, 0.5));
  mouseSeam.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  mouseSeam.scale.set(1, 1.6, 1);
  mouseSeam.position.y = 0.013;
  mouseGroup.add(mouseShell, mouseBottom, scrollWheel, mouseSeam);
  officeGroup.add(mouseGroup);

  // --- Pen cup with pens ---
  const penGroup = Grp();
  penGroup.position.set(-0.72, DESK_Y - 0.002, -0.62); // cup base flush with the desk
  const penCupProfile = [
    new T.Vector2(0.001, 0.002), new T.Vector2(0.032, 0.002), new T.Vector2(0.034, 0.006),
    new T.Vector2(0.035, 0.085), new T.Vector2(0.033, 0.088), new T.Vector2(0.030, 0.085),
    new T.Vector2(0.029, 0.008), new T.Vector2(0.001, 0.006)
  ];
  const penCup = Msh(new T.LatheGeometry(penCupProfile, 22), matCeramic);
  penGroup.add(penCup);
  const penDefs = [
    { x: -0.008, z: 0.006, tilt: 0.16, rot: 0.4, len: 0.13, color: 0xf2f2f7, tip: 0x8a8a96 },
    { x: 0.008, z: -0.004, tilt: -0.12, rot: 2.2, len: 0.14, color: 0xd8d8e2, tip: 0x6a6a76 },
    { x: 0.0, z: 0.01, tilt: 0.22, rot: 4.4, len: 0.12, color: 0xe8e8f0, tip: 0x9a9aa6 },
    { x: -0.004, z: -0.01, tilt: -0.2, rot: 1.2, len: 0.135, color: 0x55555f, tip: 0xc8c8d2 }
  ];
  penDefs.forEach((p) => {
    const pen = Grp();
    pen.position.set(p.x, 0.016 + p.len / 2, p.z); // base rests inside the cup, never pokes through
    pen.rotation.set(p.tilt, p.rot, p.tilt * 0.6);
    const body = Msh(CGeo(0.0035, 0.0035, p.len, 8), std(p.color, 0.4, 0.1));
    const tip = Msh(ConeGeo(0.0035, 0.012, 8), std(p.tip, 0.4, 0.3));
    tip.position.y = p.len / 2 + 0.006;
    const clip = Msh(BGeo(0.0015, 0.03, 0.004), std(p.tip, 0.4, 0.4));
    clip.position.set(0.004, p.len / 2 - 0.02, 0);
    pen.add(body, tip, clip);
    penGroup.add(pen);
  });
  officeGroup.add(penGroup);

  // --- Notebook stack with page edges + reading glasses on top ---
  const bookGroup = Grp();
  bookGroup.position.set(-0.68, DESK_Y, -0.34);
  const bookDefs = [
    { w: 0.155, h: 0.014, d: 0.215, rot: 0.06, cover: 0xf0f0f5 },
    { w: 0.148, h: 0.012, d: 0.205, rot: -0.1, cover: 0xe2e2ea },
    { w: 0.14, h: 0.01, d: 0.198, rot: 0.16, cover: 0xd4d4de }
  ];
  let stackY = 0;
  bookDefs.forEach((b) => {
    const bk = Grp();
    bk.position.y = stackY;
    bk.rotation.y = b.rot;
    const pages = Msh(slabGeo(b.w - 0.008, b.h - 0.004, b.d - 0.006, 0.003, 0.001),
      std(0xffffff, 0.85, 0, { map: pagesTex }));
    pages.position.y = 0.002;
    const coverTop = Msh(slabGeo(b.w, 0.0025, b.d, 0.004, 0.0008), std(b.cover, 0.55, 0.03));
    coverTop.position.y = b.h - 0.0025;
    const coverBot = Msh(slabGeo(b.w, 0.0025, b.d, 0.004, 0.0008), std(b.cover, 0.55, 0.03));
    const spine = Msh(slabGeo(0.006, b.h, b.d, 0.002, 0.001), std(b.cover, 0.5, 0.05));
    spine.position.set(-b.w / 2 + 0.003, 0, 0);
    // elastic strap across the top notebook's cover
    if (b === bookDefs[0]) {
      const elastic = Msh(BGeo(0.008, 0.0016, b.d - 0.01), std(0x8a8a96, 0.8));
      elastic.position.set(b.w / 2 - 0.03, b.h, 0);
      bk.add(elastic);
    }
    bk.add(pages, coverTop, coverBot, spine);
    bookGroup.add(bk);
    stackY += b.h;
  });
  // reading glasses folded on top
  const glassesGroup = Grp();
  glassesGroup.position.set(0.01, stackY + 0.0025, 0.01);
  glassesGroup.rotation.y = 0.5;
  const rimMat = std(0x6a6a78, 0.35, 0.4);
  [-0.021, 0.021].forEach((x) => {
    const rim = Msh(new T.TorusGeometry(0.017, 0.0016, 8, 22), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0, 0);
    const lens = Msh(new T.CircleGeometry(0.016, 18), phys(0xffffff, {
      roughness: 0.05, transparent: true, opacity: 0.25, clearcoat: 1
    }));
    lens.rotation.x = -Math.PI / 2;
    lens.position.set(x, 0.001, 0);
    glassesGroup.add(rim, lens);
  });
  const bridge = Msh(CGeo(0.0015, 0.0015, 0.012, 6), rimMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0, -0.014);
  glassesGroup.add(bridge);
  [-1, 1].forEach((s) => {
    const temple = Msh(CGeo(0.0013, 0.0013, 0.062, 6), rimMat);
    temple.rotation.x = Math.PI / 2;
    temple.rotation.z = s * 0.12;
    temple.position.set(s * 0.036, 0.002, 0.03);
    glassesGroup.add(temple);
  });
  bookGroup.add(glassesGroup);
  officeGroup.add(bookGroup);

  // --- Small pale plant in a white pot ---
  const plantGroup = Grp();
  plantGroup.position.set(0.72, DESK_Y, -0.95);
  const potProfile = [
    new T.Vector2(0.001, 0.002), new T.Vector2(0.042, 0.002), new T.Vector2(0.045, 0.008),
    new T.Vector2(0.052, 0.075), new T.Vector2(0.055, 0.082), new T.Vector2(0.05, 0.084),
    new T.Vector2(0.047, 0.078), new T.Vector2(0.041, 0.01), new T.Vector2(0.001, 0.008)
  ];
  const pot = Msh(new T.LatheGeometry(potProfile, 24), matCeramic);
  const soil = Msh(new T.CircleGeometry(0.045, 20), std(0x4a4438, 0.95));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.072;
  plantGroup.add(pot, soil);
  // pale desaturated leaves (white-aesthetic friendly)
  const leafMat = std(0xbcc8bc, 0.75, 0.0, { side: T.DoubleSide });
  const stemMat = std(0xa8b4a8, 0.8);
  const leafDefs = [
    { a: 0.3, tilt: 0.5, h: 0.13, s: 1.0 }, { a: 1.4, tilt: 0.65, h: 0.1, s: 0.85 },
    { a: 2.4, tilt: 0.45, h: 0.15, s: 1.1 }, { a: 3.5, tilt: 0.6, h: 0.11, s: 0.9 },
    { a: 4.4, tilt: 0.5, h: 0.14, s: 1.0 }, { a: 5.5, tilt: 0.7, h: 0.09, s: 0.8 },
    { a: 0.9, tilt: 0.35, h: 0.17, s: 1.15 }
  ];
  leafDefs.forEach((l) => {
    const stemG = Grp();
    stemG.rotation.y = l.a;
    const stem = Msh(CGeo(0.0018, 0.0026, l.h, 6), stemMat);
    stem.position.y = l.h / 2;
    stem.rotation.z = l.tilt * 0.4;
    stem.position.x = Math.sin(l.tilt * 0.4) * l.h * 0.2;
    const leaf = Msh(SGeo(0.02, 10, 8), leafMat);
    leaf.scale.set(0.55 * l.s, 0.12 * l.s, 1.5 * l.s);
    leaf.position.set(Math.sin(l.tilt * 0.4) * l.h * 0.42, l.h, 0);
    leaf.rotation.z = -l.tilt;
    stemG.add(stem, leaf);
    plantGroup.add(stemG);
  });
  officeGroup.add(plantGroup);

  // --- Small framed unicorn photo propped near the laptop ---
  const frameGroup = Grp();
  frameGroup.position.set(-0.42, DESK_Y, -0.86);
  frameGroup.rotation.y = 0.42;
  const frT = Msh(BGeo(0.1, 0.012, 0.012), std(0xdcdce4, 0.4, 0.2)); frT.position.set(0, 0.126, 0);
  const frB = Msh(BGeo(0.1, 0.012, 0.012), std(0xdcdce4, 0.4, 0.2)); frB.position.set(0, 0.006, 0);
  const frL = Msh(BGeo(0.012, 0.132, 0.012), std(0xdcdce4, 0.4, 0.2)); frL.position.set(-0.044, 0.066, 0);
  const frR = Msh(BGeo(0.012, 0.132, 0.012), std(0xdcdce4, 0.4, 0.2)); frR.position.set(0.044, 0.066, 0);
  const frBack = Msh(BGeo(0.088, 0.12, 0.004), std(0xe8e8ee, 0.6));
  frBack.position.set(0, 0.066, -0.004);
  const frPhoto = Msh(PGeo(0.08, 0.112), std(0xffffff, 0.55, 0, { map: photoTex }));
  frPhoto.position.set(0, 0.066, 0.0035);
  const kickstand = Msh(BGeo(0.008, 0.09, 0.004), std(0xd0d0d8, 0.5, 0.2));
  kickstand.position.set(0, 0.05, -0.03);
  kickstand.rotation.x = 0.5;
  frameGroup.add(frT, frB, frL, frR, frBack, frPhoto, kickstand);
  frameGroup.rotation.x = -0.16; // leaning back on its stand
  officeGroup.add(frameGroup);

  // --- Trash bin with crumpled paper (late-night work vibes) ---
  // Moved to the front-left corner of the desk, on the floor — out from under
  // the desk where it occluded the charger cable and crossbar.
  const binGroup = Grp();
  binGroup.position.set(-0.85, -0.004, -0.12); // lathe base flush with the floor
  const binProfile = [
    new T.Vector2(0.001, 0.004), new T.Vector2(0.1, 0.004), new T.Vector2(0.105, 0.01),
    new T.Vector2(0.125, 0.28), new T.Vector2(0.128, 0.3), new T.Vector2(0.12, 0.3),
    new T.Vector2(0.115, 0.28), new T.Vector2(0.096, 0.012), new T.Vector2(0.001, 0.01)
  ];
  const bin = Msh(new T.LatheGeometry(binProfile, 22), std(0xececf2, 0.55, 0.05, { side: T.DoubleSide }));
  const binRim = Msh(new T.TorusGeometry(0.124, 0.006, 8, 26), std(0xd8d8e0, 0.5, 0.1));
  binRim.rotation.x = Math.PI / 2;
  binRim.position.y = 0.3;
  binGroup.add(bin, binRim);
  // crumpled paper balls — resting on the bin's inner floor / on each other
  const paperMat = std(0xf6f6fa, 0.9);
  [[0.03, 0.0324, 0.02, 0.028], [-0.04, 0.0292, -0.03, 0.024], [0.0, 0.078, 0.01, 0.03]].forEach(([x, y, z, r]) => {
    const ball = Msh(new T.IcosahedronGeometry(r, 0), paperMat);
    ball.position.set(x, y, z);
    ball.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    ball.scale.y = 0.8;
    binGroup.add(ball);
  });
  officeGroup.add(binGroup);

  const binAO = Msh(new T.CircleGeometry(0.16, 18), matAO.clone());
  binAO.material.opacity = 0.22;
  binAO.rotation.x = -Math.PI / 2;
  binAO.position.set(-0.85, 0.004, -0.12);
  officeGroup.add(binAO);

  // ==========================================================================
  // 12b. CONTACT SHADOWS + INTERACTION TAGS (grounds props, enables click/X)
  // ==========================================================================

  const addContactAO = (x, z, r, opacity, y = DESK_Y + 0.0012) => {
    const ao = Msh(new T.CircleGeometry(r, 18), matAO.clone());
    ao.material.opacity = opacity;
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(x, y, z);
    officeGroup.add(ao);
  };
  addContactAO(-0.62, -0.75, 0.066, 0.3);                    // mug + coaster
  addContactAO(-0.72, -0.62, 0.056, 0.28);                   // pen cup
  addContactAO(-0.68, -0.34, 0.115, 0.26);                   // book stack
  addContactAO(0.62, -0.82, 0.078, 0.26);                    // headphone stand
  addContactAO(0.72, -0.95, 0.068, 0.26);                    // plant pot
  addContactAO(-0.42, -0.86, 0.062, 0.24);                   // photo frame
  addContactAO(-0.28, -0.54, 0.22, 0.22, MAT_Y + 0.0012);    // laptop (on mat)
  addContactAO(0.10, -0.45, 0.05, 0.2, MAT_Y + 0.0012);      // mouse (on mat)

  // tag every interactable prop root
  mugGroup.userData.officeProp = 'mug';
  penGroup.userData.officeProp = 'pens';
  bookGroup.userData.officeProp = 'books';
  glassesGroup.userData.officeProp = 'glasses';
  cubeGroup.userData.officeProp = 'cube';
  hpGroup.userData.officeProp = 'headphones';
  mouseGroup.userData.officeProp = 'mouse';
  plantGroup.userData.officeProp = 'plant';
  frameGroup.userData.officeProp = 'photo';
  binGroup.userData.officeProp = 'bin';
  phoneGroup.userData.officeProp = 'phone';
  legionGroup.userData.officeProp = 'laptop';
  monitorGroup.userData.officeProp = 'monitor';
  clockGroup.userData.officeProp = 'clock';
  boardGroup.userData.officeProp = 'whiteboard';
  winGroup.userData.officeProp = 'window';
  doorGroup.userData.officeProp = 'door';

  const officeProps = [
    mugGroup, penGroup, bookGroup, cubeGroup, hpGroup, mouseGroup,
    plantGroup, frameGroup, binGroup, phoneGroup, legionGroup,
    monitorGroup, clockGroup, boardGroup, winGroup, doorGroup
  ];

  // ==========================================================================
  // 13. PUBLIC API (unchanged contract with main.js / narrative.js)
  // ==========================================================================

  let phoneHeld = false, phoneRinging = false, screenHudTex = null;

  return {
    officeGroup,
    monitorScreen,
    phoneGroup,
    getInteractiveMeshes: () => officeProps,
    twistCube: () => { cubeTwistTarget += Math.PI / 2; },
    // Bind the HUD canvas (the "mobile UI") to the physical phone's screen
    setPhoneScreenTexture: (tex) => {
      screenHudTex = tex;
      if (phoneHeld && screenHudTex) {
        phoneScreen.material.map = screenHudTex;
        phoneScreen.material.emissiveMap = screenHudTex;
        phoneScreen.material.needsUpdate = true;
      }
    },
    // The desk phone keeps its UI off until it's picked up ("in hand").
    setPhoneHeld: (held) => {
      phoneHeld = held;
      if (held && screenHudTex) {
        phoneScreen.material.map = screenHudTex;
        phoneScreen.material.emissiveMap = screenHudTex;
      } else {
        if (!held) renderPhoneScreenOff();
        else renderPhoneScreen(phoneRinging);
        phoneTex.needsUpdate = true;
        phoneScreen.material.map = phoneTex;
        phoneScreen.material.emissiveMap = phoneTex;
      }
      phoneScreen.material.needsUpdate = true;
    },
    setPhoneRinging: (isRinging) => {
      phoneRinging = isRinging;
      if (!phoneHeld || !screenHudTex) {
        if (phoneHeld) renderPhoneScreen(isRinging);
        else renderPhoneScreenOff();
        phoneTex.needsUpdate = true;
        if (!phoneHeld) {
          phoneScreen.material.map = phoneTex;
          phoneScreen.material.emissiveMap = phoneTex;
          phoneScreen.material.needsUpdate = true;
        }
      }
      phoneRing.material.opacity = isRinging ? 0.75 : 0;
    },
    setPhonePortalGlow: (amount) => {
      if (screenHudTex && phoneHeld) return; // HUD texture owns the screen now
      renderPhonePortal(amount);
      phoneTex.needsUpdate = true;
    },
    resetPhone: () => {
      // if it was carried (camera child), put it back on the desk
      if (phoneGroup.parent && phoneGroup.parent !== officeGroup) officeGroup.add(phoneGroup);
      phoneGroup.position.copy(phoneHomePos);
      phoneGroup.quaternion.copy(phoneHomeQuat);
      phoneHeld = false;
      phoneRinging = false;
      renderPhoneScreenOff();
      phoneTex.needsUpdate = true;
      phoneScreen.material.map = phoneTex;
      phoneScreen.material.emissiveMap = phoneTex;
      phoneScreen.material.needsUpdate = true;
      phoneRing.material.opacity = 0;
    },
    setPortalGlow: (amount) => {
      renderMonitorGrayscaleValley(amount);
      monitorTex.needsUpdate = true;
    },
    update: (delta, time) => {
      // phone ring pulse (original behavior)
      if (phoneRing.material.opacity > 0) {
        phoneRing.material.opacity = 0.45 + Math.sin(time * 8) * 0.35;
        phoneRing.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
      }
      // wall clock: smooth sweep second hand (the hour/minute stay at 2:43)
      secHand.rotation.z = -(time % 60) / 60 * Math.PI * 2;
      // subtle monitor glow breathing so the panel feels alive
      monitorGlow.intensity = 0.16 + Math.sin(time * 1.7) * 0.025;
      // rubik's cube twist easing (clicking the cube turns the top layer 90°)
      layerGroups[2].rotation.y += (cubeTwistTarget - layerGroups[2].rotation.y) * Math.min(1, delta * 7);
      // god-ray dust: very slow downward drift with a gentle sway
      for (let gi = 0; gi < godRayParticles.length; gi++) {
        const gr = godRayParticles[gi];
        const a = gr.arr;
        for (let i = 0; i < a.length; i += 3) {
          a[i + 1] -= delta * 0.035;
          a[i] += Math.sin(time * 0.3 + i * 0.7) * delta * 0.008;
          if (a[i + 1] < 1.1) {
            a[i + 1] = 2.9;
            a[i + 2] = (Math.random() - 0.5) * 3.4;
          }
        }
        gr.geo.attributes.position.needsUpdate = true;
      }
    }
  };
}