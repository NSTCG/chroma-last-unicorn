// ============================================================================
// UNICORN — scene adapter.
//
// All geometry, shaders and animation live in ./unicornModel.js. This file
// only wires the model into the scene and keeps the public API that the rest
// of the game uses (main.js, movement.js, shards.js, controls/xr).
// ============================================================================
import { getTerrainHeight } from './world.js';
import { T, Grp, Msh, BMat, CGeo } from '../engine/three.js';
import { createUnicornModel, animateUnicorn, moveUnicorn } from './unicornModel.js';

export function createUnicorn(scene) {
  const model = createUnicornModel();

  // invisible interaction capsule
  const hitbox = Msh(CGeo(1.6, 1.6, 2.6, 6), BMat({ visible: false }));
  hitbox.position.set(0, 1.3, 0);
  model.group.add(hitbox);

  // spawn on the ground in front of the valley
  model.group.position.set(0, getTerrainHeight(0, -12) + 1, -12);

  const unicornObj = {
    group: model.group,
    mat: model.materials.pearl,
    model, // raw rig (geometry/shaders/animation state)
    isMounted: false,
    getInteractiveMeshes: () => [hitbox],
    setAwakened: () => {},
    move: (moveVector, delta) => moveUnicorn(model, moveVector, delta, getTerrainHeight),
    update: (delta, state = 'idle') => animateUnicorn(model, delta, state)
  };

  hitbox.userData = { isUnicorn: true, unicorn: unicornObj, data: { isUnicorn: true } };
  model.group.traverse((obj) => {
    if (obj.isMesh) obj.userData = hitbox.userData;
  });

  scene.add(model.group);
  return unicornObj;
}
