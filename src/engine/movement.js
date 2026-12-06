import { getTerrainHeight, isRockSurface } from '../models/world.js';
import { audio } from '../audio/synth.js';
import { V3 } from './three.js';

const tempDir = V3(0, 0, 0);

export function updateRiding(moveDir, unicorn, obj, delta, isVR, timers) {
  const lenSq = moveDir.lengthSq();
  const isMoving = lenSq > 0.001;
  if (isMoving) {
    const len = Math.sqrt(lenSq);
    const speedFactor = Math.min(1, len);
    tempDir.copy(moveDir).divideScalar(len);
    timers.hoof += delta * speedFactor;
    if (timers.hoof > 0.28) {
      timers.hoof = 0;
      audio.playHoofbeat();
      if (timers.haptics) timers.haptics('both', 0.28, 55);
    }
    unicorn.move(tempDir, delta * speedFactor);
  }
  unicorn.update(delta, isMoving ? 'gallop' : 'idle');
  obj.position.set(unicorn.group.position.x, unicorn.group.position.y + (isVR ? 1.25 : 1.85), unicorn.group.position.z);
}

export function updateWalking(moveDir, obj, delta, isVR, timers) {
  const lenSq = moveDir.lengthSq();
  if (lenSq > 0.0001) {
    const len = Math.sqrt(lenSq);
    const speedFactor = Math.min(1, len);
    tempDir.copy(moveDir).divideScalar(len);
    obj.position.addScaledVector(tempDir, (isVR ? 7.5 : 8.5) * speedFactor * delta);
    timers.foot += delta * speedFactor;
    if (timers.foot > 0.44) {
      timers.foot = 0;
      const isRock = isRockSurface(obj.position.x, obj.position.y, obj.position.z);
      audio.playFootstep(isRock ? 'rock' : 'grass');
    }
  }
  const gy = getTerrainHeight(obj.position.x, obj.position.z) + (isVR ? 0.75 : 1.85);
  if (obj.position.y < gy) obj.position.y = gy;
  const maxR = isVR ? 140 : 92;
  const dist = Math.hypot(obj.position.x, obj.position.z + 12);
  if (dist > maxR) {
    const a = Math.atan2(obj.position.z + 12, obj.position.x);
    obj.position.x = Math.cos(a) * maxR;
    obj.position.z = -12 + Math.sin(a) * maxR;
  }
  if (!isVR) obj.position.y = Math.min(Math.max(1.85, obj.position.y), 55);
}

// ---------------------------------------------------------------------------
// Office room walking (act 0). The office group sits at world y=50 with x/z
// aligned to the room, so world x/z == office-local x/z. Keeps the player
// inside the walls, out of the desk, and smoothly stands them up when they
// first move (eye height 1.25 seated -> 1.62 standing).
// ---------------------------------------------------------------------------
const inDeskZone = (x, z) => x > -1.0 && x < 1.0 && z > -1.25 && z < -0.05;
// The chair sits right at the seated spawn — treat it as a solid collider so
// the player can never stand inside it (armrests/backrest in the camera).
const CHAIR_R = 0.44;

export function updateOfficeWalking(moveDir, obj, delta, isVR, timers, office) {
  const lenSq = moveDir.lengthSq();
  if (lenSq > 0.0001) {
    if (office.onMove) office.onMove();
    // If they began seated inside the chair, step straight out to its edge
    const dx0 = obj.position.x, dz0 = obj.position.z + 0.05;
    const d0 = dx0 * dx0 + dz0 * dz0;
    if (d0 < CHAIR_R * CHAIR_R) {
      if (d0 > 1e-4) {
        const k = CHAIR_R / Math.sqrt(d0);
        obj.position.x = dx0 * k;
        obj.position.z = dz0 * k - 0.05;
      } else {
        obj.position.x = 0;
        obj.position.z = CHAIR_R - 0.05;
      }
    }
    const len = Math.sqrt(lenSq);
    tempDir.copy(moveDir).divideScalar(len);
    const speed = 2.3 * Math.min(1, len);
    const nx = Math.max(-3.45, Math.min(3.45, obj.position.x + tempDir.x * speed * delta));
    const nz = Math.max(-3.45, Math.min(3.45, obj.position.z + tempDir.z * speed * delta));
    const blocked = (x, z) => inDeskZone(x, z) || (x * x + (z + 0.05) * (z + 0.05) < CHAIR_R * CHAIR_R);
    if (!blocked(nx, nz)) {
      obj.position.x = nx;
      obj.position.z = nz;
    } else if (!blocked(nx, obj.position.z)) {
      obj.position.x = nx; // slide along surfaces
    } else if (!blocked(obj.position.x, nz)) {
      obj.position.z = nz;
    }
    timers.foot += delta * Math.min(1, len);
    if (timers.foot > 0.44) {
      timers.foot = 0;
      audio.playFootstep('rock'); // hard office floor
    }
  }
  // ease eye height toward the seated/standing target
  const targetY = isVR ? office.eyeY - 1.6 : office.eyeY;
  obj.position.y += (targetY - obj.position.y) * Math.min(1, delta * 5);
}
