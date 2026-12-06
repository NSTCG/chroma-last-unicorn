// ============================================================================
// UNICORN MODEL — isolated geometry, shaders and animation.
//
// This file owns EVERYTHING about how the unicorn looks and moves:
//   • the pearl / gold / rainbow shaders
//   • all procedural geometry (body, neck, mane, horn, tail, legs)
//   • the idle / gallop / ascend animations
//   • heading + terrain-following movement
//
// It is scene-agnostic: src/models/unicorn.js wraps it (adds the interaction
// hitbox, drops it in the scene, keeps the legacy public API), and nothing
// else needs to know how the unicorn is built.
// ============================================================================
import { stdVS, glslRainbow } from '../shaders/common.js';
import { T, Grp, Msh, SMat, CGeo, SGeo, ConeGeo } from '../engine/three.js';

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------
export const UNICORN_VS = stdVS;
export const UNICORN_FS = `precision highp float;uniform float uTime,uMat;varying vec3 vN,vWP,vV;${glslRainbow}void main(){vec3 N=normalize(gl_FrontFacing?vN:-vN),V=normalize(vV);float d=max(dot(N,vec3(.3,.8,.5)),0.),t6=smoothstep(.02,.48,d)*.6+.4,spec=pow(max(dot(reflect(vec3(-.3,-.8,-.5),N),V),0.),20.),fr=pow(1.-max(dot(N,V),0.),2.2),outl=smoothstep(.54,.66,1.-max(dot(N,V),0.));vec3 p=vec3(.97)*t6+rb(vWP.y*.3+uTime*.3)*fr*.45,g=vec3(1.,.84,.25)*t6+rb(uTime*.4+vWP.y*.4)*fr*.65,h=rb(vWP.y*1.4+vWP.z*1.2+uTime*.6)*(t6*.75+.25)+spec*.9,b=uMat>1.5?h:(uMat>.5?g:p);gl_FragColor=vec4(mix(b+spec*.45,vec3(.04,.02,.07),outl*.95),1.);}`;

/** Shared time uniform + the three unicorn materials (0 pearl, 1 gold, 2 rainbow). */
export function createUnicornMaterials() {
  const uniforms = { uTime: { value: 0 } };
  const makeMat = (uMat) => SMat({
    vertexShader: UNICORN_VS,
    fragmentShader: UNICORN_FS,
    uniforms: { uTime: uniforms.uTime, uMat: { value: uMat } },
    side: 2,
    transparent: true,
    depthWrite: true
  });
  return { uniforms, pearl: makeMat(0), gold: makeMat(1), rainbow: makeMat(2) };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

/** Lofted tube from [y, z, radius] rings, optionally closed with a tip point. */
export function buildLoft(rings, segs, tip) {
  const verts = [], inds = [];
  for (let j = 0; j < rings.length; j += 3) {
    const ry = rings[j], rz = rings[j + 1], rad = rings[j + 2];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * 6.283;
      verts.push(Math.cos(a) * rad, ry + Math.sin(a) * rad, rz);
    }
  }
  if (tip) verts.push(...tip);
  const nRings = rings.length / 3;
  for (let r = 0; r < nRings - 1; r++) {
    const r0 = r * segs, r1 = r0 + segs;
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      inds.push(r0 + i, r0 + n, r1 + n, r0 + i, r1 + n, r1 + i);
    }
  }
  if (tip) {
    const lr = (nRings - 1) * segs, tipIdx = verts.length / 3 - 1;
    for (let i = 0; i < segs; i++) inds.push(lr + i, lr + (i + 1) % segs, tipIdx);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3));
  geo.setIndex(inds);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

/**
 * Build the full unicorn rig.
 * @returns {{ group, body, neckHeadPivot, tailPivot, legs, materials, uniforms, state }}
 *  `state` holds the animation counters so multiple toys can't collide.
 */
export function createUnicornModel() {
  const group = Grp();
  const materials = createUnicornMaterials();
  const { pearl, gold, rainbow } = materials;

  const body = Grp();
  group.add(body);

  // torso: chest + barrel + rump
  const cGeo = SGeo(0.38, 8, 8); cGeo.scale(0.9, 1.15, 1.15);
  const bGeo = CGeo(0.36, 0.26, 0.9, 8); bGeo.rotateX(1.5708); bGeo.scale(0.9, 1.15, 1);
  const rGeo = SGeo(0.27, 8, 8); rGeo.scale(0.9, 1.08, 1.08);
  const chest = Msh(cGeo, pearl), barrel = Msh(bGeo, pearl), rump = Msh(rGeo, pearl);
  chest.position.set(0, 1.3, 0.44);
  barrel.position.set(0, 1.25, 0);
  rump.position.set(0, 1.2, -0.45);
  body.add(chest, barrel, rump);

  // neck + head pivot
  const neckHeadPivot = Grp();
  body.add(neckHeadPivot);

  const neckGeo = buildLoft([1.3, .44, .24, 1.54, .62, .2, 1.76, .82, .16, 1.94, 1.02, .13, 1.94, 1.2, .14, 1.78, 1.38, .1, 1.66, 1.56, .07], 8, [0, 1.64, 1.62]);
  const maneGeo = buildLoft([2.02, .96, .03, 1.92, .82, .05, 1.76, .66, .06, 1.6, .48, .07, 1.44, .32, .04], 6);
  const neck = Msh(neckGeo, pearl);
  const mane = Msh(maneGeo, rainbow);
  neckHeadPivot.add(neck, mane);

  // ears
  const earGeo = ConeGeo(.04, .2, 5);
  const ears = [-1, 1].map((s) => {
    const ear = Msh(earGeo, pearl);
    ear.position.set(s * .075, 2.08, 1.12);
    ear.rotation.set(-.25, 0, s * .15);
    neckHeadPivot.add(ear);
    return ear;
  });

  // horn
  const hornGeo = ConeGeo(.026, .42, 6);
  hornGeo.rotateX(.72);
  hornGeo.translate(0, .2, .12);
  const horn = Msh(hornGeo, gold);
  horn.position.set(0, 1.96, 1.22);
  neckHeadPivot.add(horn);

  // tail
  const tailPivot = Grp();
  tailPivot.position.set(0, 1.24, -.55);
  body.add(tailPivot);
  const tailGeo = buildLoft([0, 0, .06, .04, -.18, .09, -.25, -.36, .11, -.52, -.44, .08, -.78, -.4, .02], 6);
  const tail = Msh(tailGeo, rainbow);
  tailPivot.add(tail);

  // legs (hip → knee → hoof)
  const uGeo = CGeo(.1, .065, .55, 6); uGeo.translate(0, -.275, 0);
  const lGeo = CGeo(.055, .045, .52, 6); lGeo.translate(0, -.26, 0);
  const hoofGeo = CGeo(.045, .075, .12, 6); hoofGeo.translate(0, -.57, .012);

  const legs = [[.18, .42], [-.18, .42], [.15, -.45], [-.15, -.45]].map(([x, z]) => {
    const hip = Grp(), knee = Grp();
    hip.position.set(x, z > 0 ? 1.18 : 1.1, z);
    knee.position.set(0, -.55, 0);
    body.add(hip);
    hip.add(Msh(uGeo, pearl), knee);
    knee.add(Msh(lGeo, pearl), Msh(hoofGeo, gold));
    return { hip, knee };
  });

  return {
    group,
    body,
    neckHeadPivot,
    tailPivot,
    legs,
    ears,
    horn,
    mane,
    tail,
    materials,
    uniforms: materials.uniforms,
    state: { gallopTimer: 0, flightTimer: 0, heading: 0 }
  };
}

// ---------------------------------------------------------------------------
// Animation
// ---------------------------------------------------------------------------

/**
 * Advance the unicorn's animation.
 * @param {object} model  from createUnicornModel()
 * @param {number} delta  seconds
 * @param {'idle'|'gallop'|'ascend'} stateName
 */
export function animateUnicorn(model, delta, stateName = 'idle') {
  const { uniforms, legs, neckHeadPivot, tailPivot, body, group, state } = model;
  uniforms.uTime.value += delta;
  const t = uniforms.uTime.value;

  if (stateName === 'idle') {
    const rr = Math.min(1, delta * 14);
    legs.forEach((l) => {
      l.hip.rotation.x += -l.hip.rotation.x * rr;
      l.knee.rotation.x += -l.knee.rotation.x * rr;
    });
    neckHeadPivot.rotation.x += (Math.sin(t * 1.5) * 0.025 - neckHeadPivot.rotation.x) * rr;
    neckHeadPivot.rotation.y += (Math.sin(t * 0.8) * 0.04 - neckHeadPivot.rotation.y) * rr;
    body.position.y += (Math.sin(t * 1.5) * 0.015 - body.position.y) * rr;
    tailPivot.rotation.y = Math.sin(t * 2) * 0.15;
  } else if (stateName === 'gallop' || stateName === 'ascend') {
    state.gallopTimer += delta * 9.5;
    const s = Math.sin(state.gallopTimer), c = Math.cos(state.gallopTimer);
    legs.forEach((l, i) => {
      const v = (i < 2 ? (i ? -s : s) : (i % 2 ? c : -c)) * 0.65;
      l.hip.rotation.x = v;
      l.knee.rotation.x = Math.max(0, (i < 2 ? (i ? s : -s) : (i % 2 ? -c : c)) * 0.7);
    });
    body.position.y = Math.abs(s) * 0.18;
    neckHeadPivot.rotation.x = s * 0.08;
    tailPivot.rotation.y = s * 0.35;

    if (stateName === 'ascend') {
      state.flightTimer += delta * 0.42;
      const rad = 20 + Math.sin(state.flightTimer * 0.7) * 6;
      const height = 3.2 + Math.pow(state.flightTimer, 1.45) * 4.2;
      group.position.set(
        Math.sin(state.flightTimer * 1.35) * rad,
        height,
        -12 + Math.cos(state.flightTimer * 1.35) * rad
      );
      group.rotation.y = state.flightTimer * 1.35 + Math.PI / 2;
      group.rotation.z = -0.16;
      group.rotation.x = 0.14;
    }
  }
}

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------

/**
 * Move the unicorn along the ground plane, turning toward the move vector.
 * @param {object} model
 * @param {object} moveVector  THREE.Vector3 (x, 0, z)
 * @param {number} delta
 * @param {(x:number,z:number)=>number} [getGroundY]  terrain height provider
 */
export function moveUnicorn(model, moveVector, delta, getGroundY) {
  const g = model.group;
  if (moveVector.lengthSq() > 0.001) {
    g.position.addScaledVector(moveVector, 11 * delta);
    const targetAngle = Math.atan2(moveVector.x, moveVector.z);
    const diff = Math.atan2(
      Math.sin(targetAngle - model.state.heading),
      Math.cos(targetAngle - model.state.heading)
    );
    model.state.heading += diff * Math.min(1, delta * 6);
    g.rotation.y = model.state.heading;
  }
  if (getGroundY) g.position.y = getGroundY(g.position.x, g.position.z) + 1;
}
