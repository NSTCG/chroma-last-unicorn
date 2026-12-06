import { createPrismaticMaterial } from '../shaders/prismaticMaterial.js';
import { audio } from '../audio/synth.js';
import { stdVS } from '../shaders/common.js';
import { getTerrainHeight } from '../models/world.js';
import { T, Grp, Msh, BMat, SMat, Col, CGeo, SGeo, ConeGeo, V3 } from '../engine/three.js';

export const SHARDS_DATA = [
  ['Red', 0xff2244, -25, -6, 9.2, 'The storm cut the lights. I lit candles on the carpet until you smiled. Catch 7 sparks in the storm.', 'Hint: 🔴 Red Shard (West campsite, storm trees)'],
  ['Orange', 0xff7700, 25, -6, 9.2, "Camping by the lake, chasing fireflies barefoot... I'm still here in the grass. Catch 5 fireflies.", 'Hint: 🟠 Orange Shard (East lake meadow fireflies)'],
  ['Yellow', 0xffcc00, -18, 12, 9.5, 'Voicemail • Friday 4:18 PM: Her voice cuts through the cold silence.', "Hint: 🟡 Yellow Shard (Northwest ridge Maya's voicemail)"],
  ['Green', 0x11cc44, 18, 12, 9.5, "Don't look down at where the tires skidded. Look up at our stars with me [20s].", 'Hint: 🟢 Green Shard (Northeast celestial hill stars)'],
  ['Blue', 0x00aaff, -24, -18, 10.8, 'Hospital panic... I held your cold hands until our hearts beat as one. Be still [20s].', 'Hint: 🔵 Blue Shard (Southwest quiet sanctuary)'],
  ['Indigo', 0x5533ee, 24, -18, 10.5, 'Black ice... I threw myself over you because I love you. Forgive yourself.', 'Hint: 🟣 Indigo Shard (Southeast cliff road black ice)'],
  ['Violet', 0xcc22ee, 0, -28, 12.8, "Our 3rd date carousel joke: what if our unicorn could fly? Mount up, adventurer.", 'Hint: 🔮 Violet Shard (South valley carousel unicorn)']
].map(([name, color, x, z, y, phrase, hint], index) => ({ name, color, pos: [x, y, z], phrase, hint, index }));

function createOrbMaterial(color) {
  return SMat({
    uniforms: { uColor: { value: Col(color) } },
    vertexShader: stdVS,
    fragmentShader: `precision highp float;uniform vec3 uColor;varying vec3 vN,vV;void main(){float r=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),2.);gl_FragColor=vec4(mix(uColor*.7,uColor*1.5+vec3(.4),r),clamp(r*.8+.3,0.,1.));}`,
    wireframe: true, transparent: true, depthWrite: false
  });
}

export function createShardsSystem(scene, onShardCollected, vrHud, pulseHaptics, getUnicornState, camera, grass, onTaskStart, sky, world) {
  const shards = [], shardsGroup = Grp(), breakGroup = Grp(), taskGroup = Grp();
  shardsGroup.add(breakGroup, taskGroup);
  scene.add(shardsGroup);

  let currentSequenceIndex = 0;

  const shardGeo = new T.OctahedronGeometry(1), shellGeo = new T.IcosahedronGeometry(1.6, 1), fragGeo = new T.DodecahedronGeometry(0.42);
  const beaconGeo = CGeo(.06, .6, 50, 4); beaconGeo.translate(0, 25, 0);
  const breakFragments = [], camPos = V3(0, 0, 0), camDir = V3(0, 0, 0);
  const rnd = () => Math.random() - .5;

  // --- Thunderstorm & Rain System (for Red Shard "First Spark") ---
  let stormIntensity = 0, targetStorm = 0, lightningTimer = 0, lightningFlash = 0, nextLightning = 2.0;

  const lightningLight = new T.PointLight(0xaaccff, 0, 180);
  lightningLight.position.set(-25, 45, -6);
  scene.add(lightningLight);

  const rainCount = 480;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const i6 = i * 6;
    const rx = -25 + (Math.random() - 0.5) * 44;
    const ry = Math.random() * 24;
    const rz = -6 + (Math.random() - 0.5) * 44;
    rainPositions[i6] = rx;
    rainPositions[i6 + 1] = ry;
    rainPositions[i6 + 2] = rz;
    rainPositions[i6 + 3] = rx - 0.08;
    rainPositions[i6 + 4] = ry - 0.85;
    rainPositions[i6 + 5] = rz + 0.04;
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3));
  const rainMat = new T.LineBasicMaterial({
    color: 0x88bbff,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  scene.add(rainLines);

  // --- Blizzard & Snow System (for Indigo Shard "Black Ice") ---
  let blizzardIntensity = 0, targetBlizzard = 0, blizzardWindTimer = 0;

  const snowCount = 550;
  const snowPositions = new Float32Array(snowCount * 6);
  for (let i = 0; i < snowCount; i++) {
    const i6 = i * 6;
    const sx = 28 + (Math.random() - 0.5) * 45;
    const sy = Math.random() * 22;
    const sz = -28 + (Math.random() - 0.5) * 45;
    snowPositions[i6] = sx;
    snowPositions[i6 + 1] = sy;
    snowPositions[i6 + 2] = sz;
    snowPositions[i6 + 3] = sx - 0.65;
    snowPositions[i6 + 4] = sy - 0.25;
    snowPositions[i6 + 5] = sz - 0.45;
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(snowPositions, 3));
  const snowMat = new T.LineBasicMaterial({
    color: 0xddeeff,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const snowLines = new T.LineSegments(snowGeo, snowMat);
  snowLines.visible = false;
  scene.add(snowLines);

  const triggerShatter = (pos, color) => {
    const mat = BMat({ color, transparent: true, opacity: 1 });
    for (let i = 0; i < 6; i++) {
      const frag = Msh(fragGeo, mat);
      frag.position.copy(pos);
      breakGroup.add(frag);
      breakFragments.push({ frag, vel: V3(rnd() * 6, rnd() * 4 + 3, rnd() * 6), rot: V3(rnd() * 9, rnd() * 9, rnd() * 9), life: 1 });
    }
  };

  SHARDS_DATA.forEach((data, index) => {
    const core = Msh(shardGeo, createPrismaticMaterial(data.color));
    const py = data.pos[1];
    core.position.set(data.pos[0], py, data.pos[2]);

    const shell = Msh(shellGeo, createOrbMaterial(data.color));
    const light = new T.PointLight(data.color, 2.2, 22);
    const beacon = Msh(beaconGeo, BMat({ color: data.color, transparent: true, opacity: 0.4, blending: 2 }));
    beacon.position.copy(shell.position.copy(light.position.copy(core.position)));
    beacon.renderOrder = 4;
    shell.renderOrder = 2;

    shardsGroup.add(shell, core, light, beacon);
    core.userData = shell.userData = { index, data, initialY: py };
    shards.push({ core, shell, light, beacon, data, collected: false, unlocked: false, vib: 0 });
  });

  const vanish = (...ms) => ms.forEach(m => { if (m) { shardsGroup.remove(m); m.visible = false; } });
  let activeTask = null;

  const clearTask = () => {
    taskGroup.clear();
    activeTask = null;
    targetStorm = 0;
    targetBlizzard = 0;
    if (grass?.uniforms?.uFly) grass.uniforms.uFly.value.y = -999;
    if (world?.uniforms?.uFly) world.uniforms.uFly.value.y = -999;
  };

  const unlockShard = (s) => {
    s.unlocked = true;
    targetStorm = 0;
    targetBlizzard = 0;
    vanish(s.shell, s.beacon);
    triggerShatter(s.core.position, s.data.color);
    if (pulseHaptics) pulseHaptics('both', 0.9, 250);
    audio.playPluck(880, 0.6, 0.3);
    clearTask();
    if (vrHud) vrHud.show('✨ ' + s.data.name + ' SHIELD BROKEN!', s.data.phrase, 'Click crystal to collect!');
  };

  const addNode = (s, x, y, z) => {
    const node = Msh(fragGeo, BMat({ color: s.data.color }));
    node.position.set(s.data.pos[0] + x, s.data.pos[1] + y, s.data.pos[2] + z);
    node.userData = { isTaskNode: 1 };
    taskGroup.add(node);
    return node;
  };

  const startShardTask = (s) => {
    const idx = s.data.index;
    clearTask();
    if (idx !== 2) vrHud?.resetCall?.(true);
    if (onTaskStart) onTaskStart();

    audio.playBGM(idx);
    const voiceKeys = ['shard0_red', 'shard1_orange', null, 'shard3_green', 'shard4_blue', 'shard5_indigo', 'shard6_violet'];
    if (voiceKeys[idx]) {
      audio.playVoice(voiceKeys[idx]);
    }

    if (idx === 2) {
      if (vrHud?.isCalling) return;
      vrHud?.startCallTask?.(s, () => unlockShard(s));
      return;
    }
    if (idx === 6) {
      activeTask = { idx, type: 'unicorn_ride', state: 'need_mount', timer: 20.0 };
      vrHud?.show('🔮 THE 3RD DATE', s.data.phrase, 'Mount Unicorn to ride together! (Click / X)');
      return;
    }
    if (idx === 4) {
      activeTask = { idx, type: 'peace', timer: 0, lastPos: null, lastRot: null };
      vrHud?.show('🔵 BREATHE', s.data.phrase, 'Stillness: 0.0s / 20.0s');
      return;
    }
    if (idx === 3) {
      activeTask = { idx, type: 'wonder', timer: 0 };
      const halo = Msh(CGeo(2.2, 2.2, 0.1, 12), BMat({ color: 0x11cc44, transparent: true, opacity: 0.75, wireframe: true }));
      halo.position.set(s.data.pos[0], s.data.pos[1] + 5.0, s.data.pos[2]);
      halo.rotation.x = Math.PI / 2;
      taskGroup.add(halo);
      vrHud?.show('🟢 CELESTIAL SKY', s.data.phrase, 'Gaze: 0.0s / 20.0s');
      return;
    }

    if (idx === 1) {
      activeTask = { idx, type: 'play', step: 0 };
      const node = addNode(s, 0, 0, 0);
      node.material.visible = false;
      node.add(new T.PointLight(0xff7700, 3.8, 24));
      const fm = BMat({ color: 0xffbb22 });
      for (let i = 0; i < 3; i++) {
        const fly = Msh(fragGeo, fm);
        fly.scale.setScalar(.15);
        node.add(fly);
      }
      const a = Math.random() * 6.28, r = 14 + Math.random() * 20, px = Math.cos(a) * r, pz = -12 + Math.sin(a) * r;
      node.position.set(px, getTerrainHeight(px, pz) + 1.2, pz);
      vrHud?.show('🟠 FIREFLIES', s.data.phrase, 'Progress: [0/5]');
      return;
    }

    if (idx === 0) {
      // Red: Candle sparks floating and wafting in the thunderstorm
      activeTask = { idx, type: 'sparks', step: 0 };
      targetStorm = 1;
      audio.playThunder?.();
      pulseHaptics?.('both', 0.6, 200);

      const sparkCount = 7;
      for (let i = 0; i < sparkCount; i++) {
        const a = (i / sparkCount) * 6.283 + (i % 2 === 0 ? 0.35 : -0.25);
        const dist = 3.2 + (i % 4) * 1.1; // Arranged around campsite at 3.2m to 6.5m
        const sx = s.data.pos[0] + Math.cos(a) * dist;
        const sz = s.data.pos[2] + Math.sin(a) * dist;
        const sy = getTerrainHeight(sx, sz) + 1.25 + (i % 3) * 0.25;

        // Glowing outer candle ember (larger, warm, high-visibility)
        const spark = Msh(SGeo(0.38, 10, 10), BMat({ color: 0xff3311, transparent: true, opacity: 0.9 }));
        const inner = Msh(SGeo(0.2, 8, 8), BMat({ color: 0xffea22 }));
        spark.add(inner);

        // Invisible generous hit-sphere (radius 0.9) so clicking or tapping registers easily
        const hitSphere = Msh(SGeo(0.9, 8, 8), BMat({ visible: false }));
        hitSphere.userData = { isTaskNode: 1, parentSpark: spark };
        spark.add(hitSphere);

        const slt = new T.PointLight(0xff5511, 2.6, 9);
        spark.add(slt);
        spark.position.set(sx, sy, sz);
        spark.userData = {
          isTaskNode: 1,
          basePos: spark.position.clone(),
          phase: i * 1.3,
          speed: 0.85 + (i % 3) * 0.2
        };
        taskGroup.add(spark);
      }
      vrHud?.show('🔴 CANDLE SPARKS', s.data.phrase, 'Walk near or tap 7 embers in the storm [0/7]');
      return;
    }

    if (idx === 5) {
      // Indigo: Highway Black Ice Road Barriers in Howling Blizzard
      activeTask = { idx, type: 'black_ice', step: 0 };
      targetBlizzard = 1;
      audio.playHowlingWind?.();
      pulseHaptics?.('both', 0.7, 240);

      const iceWaypoints = [
        [20.0, getTerrainHeight(20.0, -17.5) + 0.8, -17.5],
        [24.0, getTerrainHeight(24.0, -21.5) + 0.9, -21.5],
        [28.5, getTerrainHeight(28.5, -26.0) + 1.0, -26.0],
        [33.0, getTerrainHeight(33.0, -31.0) + 1.1, -31.0],
        [37.5, getTerrainHeight(37.5, -36.5) + 1.2, -36.5],
        [42.0, getTerrainHeight(42.0, -41.5) + 1.3, -41.5]
      ];

      const iceGeo = ConeGeo(0.48, 1.8, 5);
      iceGeo.translate(0, 0.9, 0);
      const smallIceGeo = ConeGeo(0.28, 1.2, 5);
      smallIceGeo.translate(0, 0.6, 0);

      iceWaypoints.forEach((wp, i) => {
        const cluster = Grp();
        cluster.position.set(wp[0], wp[1], wp[2]);

        const mainSpike = Msh(iceGeo, BMat({ color: 0x88bbff, transparent: true, opacity: 0.88 }));
        mainSpike.rotation.set(0.12 * (i - 2), 0.6 * i, 0.15 * (i % 2 === 0 ? 1 : -1));
        cluster.add(mainSpike);

        const sub1 = Msh(smallIceGeo, BMat({ color: 0x99ccff, transparent: true, opacity: 0.78 }));
        sub1.position.set(0.35, -0.2, 0.2);
        sub1.rotation.set(-0.25, 0.8, 0.3);
        cluster.add(sub1);

        const sub2 = Msh(smallIceGeo, BMat({ color: 0x6688ee, transparent: true, opacity: 0.78 }));
        sub2.position.set(-0.3, -0.25, -0.25);
        sub2.rotation.set(0.3, -0.5, -0.2);
        cluster.add(sub2);

        const iceLight = new T.PointLight(0x5533ee, 3.2, 14);
        cluster.add(iceLight);

        cluster.userData = { isTaskNode: 1, isIceSpike: true, iceIndex: i };
        mainSpike.userData = sub1.userData = sub2.userData = { isTaskNode: 1, clusterParent: cluster };
        taskGroup.add(cluster);
      });
      vrHud?.show('🟣 BLACK ICE BLIZZARD', s.data.phrase, 'Shatter 6 frozen road barriers [0/6]');
      return;
    }
  };

  const onTaskNodeInteract = (node) => {
    if (!activeTask) return null;
    const s = shards[activeTask.idx];
    if (!s) return null;
    activeTask.step++;
    if (pulseHaptics) pulseHaptics('right', 0.6, 90);

    if (activeTask.type === 'black_ice') {
      const targetCluster = node.userData?.clusterParent || node;
      triggerShatter(targetCluster.position, 0x88bbff);
      taskGroup.remove(targetCluster);
      audio.playPluck(1050 + activeTask.step * 140, 0.4, 0.35);
      audio.tone('triangle', 250 + activeTask.step * 30, 0.16, 0.22, 60);
      if (activeTask.step % 2 === 1) audio.playHowlingWind?.();
      if (activeTask.step >= 6) {
        targetBlizzard = 0;
        unlockShard(s);
      } else {
        vrHud?.show('🟣 BLACK ICE BLIZZARD', s.data.phrase, `Road barrier shattered! [${activeTask.step}/6]`);
      }
      return targetCluster;
    } else if (activeTask.type === 'sparks') {
      const targetSpark = node.userData?.parentSpark || node;
      if (!taskGroup.children.includes(targetSpark)) return null;
      triggerShatter(targetSpark.position, 0xff5522);
      audio.playPluck(480 + activeTask.step * 85, 0.45, 0.25);
      if (activeTask.step % 2 === 1) {
        lightningFlash = 0.9;
        audio.playThunder?.();
      }
      taskGroup.remove(targetSpark);
      const maxSteps = 7;
      if (activeTask.step >= maxSteps) {
        targetStorm = 0;
        unlockShard(s);
      } else {
        vrHud?.show('🔴 CANDLE SPARKS', s.data.phrase, `Embers caught: [${activeTask.step}/${maxSteps}]`);
      }
      return targetSpark;
    } else {
      triggerShatter(node.position, s.data.color);
      audio.playPluck(400 + activeTask.step * 110, 0.4, 0.2);
      const maxSteps = 5;
      if (activeTask.step >= maxSteps) {
        unlockShard(s);
      } else {
        const a = Math.random() * 6.28, r = 14 + Math.random() * 22, nx = Math.cos(a) * r, nz = -12 + Math.sin(a) * r;
        node.position.set(nx, getTerrainHeight(nx, nz) + 1.2, nz);
        vrHud?.show('🟠 FIREFLIES', s.data.phrase, `Progress: [${activeTask.step}/${maxSteps}]`);
      }
      return node;
    }
  };

  const interactShard = (shard) => {
    if (!shard || shard.collected) return null;
    if (shard.data.index !== currentSequenceIndex) {
      if (shard.data.index > currentSequenceIndex) {
        shard.vib = 0.35;
        audio.tone('sine', 160, 0.25, 0.15, 80);
        if (pulseHaptics) pulseHaptics('both', 0.5, 120);
        if (vrHud) {
          vrHud.show(
            '🔒 ' + shard.data.name.toUpperCase() + ' LOCKED',
            'Awaken ' + SHARDS_DATA[currentSequenceIndex].name + ' memory first!',
            SHARDS_DATA[currentSequenceIndex].hint
          );
        }
      }
      return null;
    }

    if (shard.data.index === 2 && vrHud?.isCalling) {
      shard.vib = 0.2;
      return null;
    }

    if (!shard.unlocked) {
      if (activeTask && activeTask.idx === shard.data.index) {
        if (activeTask.type === 'unicorn_ride') {
          if (activeTask.state === 'ready_to_break') {
            unlockShard(shard);
            return null;
          } else if (activeTask.state === 'riding') {
            vrHud?.show('🦄 RIDE WITH MAYA', 'Keep galloping across the grass valley!', `Ride: ${activeTask.timer.toFixed(1)}s left`);
            return null;
          } else {
            vrHud?.show('🔮 THE 3RD DATE', shard.data.phrase, 'Mount Unicorn to ride together! (Click / X)');
            return null;
          }
        }
        return null;
      }
      shard.vib = 0.45;
      audio.playResonate();
      if (pulseHaptics) pulseHaptics('both', 0.65, 120);
      startShardTask(shard);
      return null;
    }
    return triggerCollect(shard);
  };

  const triggerCollect = (shard) => {
    if (!shard || shard.collected) return null;
    shard.collected = true;
    audio.stopVoice?.();
    audio.playChime(shard.data.index);
    if (pulseHaptics) pulseHaptics('both', 0.85, 200);
    triggerShatter(shard.core.position, shard.data.color);
    vanish(shard.core, shard.shell, shard.beacon, shard.light);
    shard.light.intensity = 0;
    if (vrHud?.setShardCollected) vrHud.setShardCollected(shard.data.index);

    currentSequenceIndex++;
    if (currentSequenceIndex < 7) {
      if (vrHud) {
        vrHud.show(
          '✨ ' + shard.data.name.toUpperCase() + ' RESTORED',
          shard.data.phrase,
          SHARDS_DATA[currentSequenceIndex].hint
        );
      }
    } else {
      if (vrHud) vrHud.show(shard.data.name + ' RESTORED', shard.data.phrase, '✨ All Memories Awakened!');
    }
    if (onShardCollected) onShardCollected(shard.data);
  };

  return {
    shards,
    getActiveTask: () => activeTask,
    getCurrentSequenceIndex: () => currentSequenceIndex,
    getCurrentHint: () => SHARDS_DATA[currentSequenceIndex]?.hint,
    getInteractiveMeshes: () => [
      ...shards.filter(s => !s.collected).map(s => s.unlocked ? s.core : s.shell),
      ...taskGroup.children.flatMap(c => (c.children && c.children.length > 0) ? [c, ...c.children] : [c])
    ],
    collect: (mesh) => {
      if (mesh?.userData?.isTaskNode) return onTaskNodeInteract(mesh);
      return mesh?.userData?.index != null ? interactShard(shards[mesh.userData.index]) : null;
    },
    checkVRPunch: (pos) => {
      shards.forEach(s => {
        if (!s.collected && pos.distanceTo(s.core.position) < 1.8) interactShard(s);
      });
      taskGroup.children.forEach(node => {
        if (pos.distanceTo(node.position) < 1.4) onTaskNodeInteract(node);
      });
    },
    update: (delta) => {
      const t = performance.now() * 0.002;
      shards.forEach((s) => {
        if (!s.collected) {
          s.core.rotation.y += delta * 1.5;
          s.core.rotation.x = Math.sin(t) * 0.3;
          s.core.position.y = s.core.userData.initialY + Math.sin(t + s.core.userData.index) * 0.4;
          s.light.position.y = s.core.position.y;
          s.core.material.update?.(delta);

          if (!s.unlocked) {
            s.shell.rotation.y -= delta * 0.8;
            s.shell.rotation.z += delta * 0.5;
            s.shell.position.y = s.core.position.y;
            const isSeqActive = s.data.index === currentSequenceIndex;
            s.beacon.material.opacity = isSeqActive ? (0.65 + Math.sin(t * 3.5) * 0.25) : 0.15;
            s.beacon.scale.set(isSeqActive ? 1.35 : 0.85, isSeqActive ? 1.25 : 0.8, isSeqActive ? 1.35 : 0.85);
            s.light.intensity = isSeqActive ? 3.6 : 1.4;
          }

          if (s.vib > 0) {
            s.vib -= delta;
            s.core.position.x = s.data.pos[0] + rnd() * .14;
            s.core.position.z = s.data.pos[2] + rnd() * .14;
          } else {
            s.core.position.x = s.data.pos[0];
            s.core.position.z = s.data.pos[2];
          }
          if (!s.unlocked) {
            s.shell.position.x = s.core.position.x;
            s.shell.position.z = s.core.position.z;
          }
        }
      });

      // --- Storm, Rain & Lightning Update ---
      stormIntensity += (targetStorm - stormIntensity) * Math.min(1, delta * 2.5);
      if (sky?.uniforms?.uStorm) sky.uniforms.uStorm.value = stormIntensity;

      rainMat.opacity = stormIntensity * 0.65;
      rainLines.visible = stormIntensity > 0.01;

      if (stormIntensity > 0.02) {
        const pArr = rainGeo.attributes.position.array;
        const targetX = shards[0]?.data.pos[0] || -25;
        const targetZ = shards[0]?.data.pos[2] || -6;
        for (let i = 0; i < rainCount; i++) {
          const i6 = i * 6;
          pArr[i6 + 1] -= delta * 36.0;
          pArr[i6 + 4] -= delta * 36.0;
          if (pArr[i6 + 1] < 0) {
            const rx = targetX + (Math.random() - 0.5) * 44;
            const ry = 18 + Math.random() * 8;
            const rz = targetZ + (Math.random() - 0.5) * 44;
            pArr[i6] = rx;
            pArr[i6 + 1] = ry;
            pArr[i6 + 2] = rz;
            pArr[i6 + 3] = rx - 0.08;
            pArr[i6 + 4] = ry - 0.85;
            pArr[i6 + 5] = rz + 0.04;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;

        if (Math.random() < delta * 8) audio.playRainDrop?.();

        lightningTimer += delta;
        if (lightningTimer > nextLightning) {
          lightningTimer = 0;
          nextLightning = 3.5 + Math.random() * 4.0;
          lightningFlash = 1.0;
          audio.playThunder?.();
          if (pulseHaptics) pulseHaptics('both', 0.45, 160);
        }
      }

      if (lightningFlash > 0) {
        lightningFlash = Math.max(0, lightningFlash - delta * 4.0);
        const flicker = lightningFlash > 0.35 ? (Math.sin(lightningFlash * 28) > 0 ? 1 : 0.45) : lightningFlash;
        const fVal = lightningFlash * flicker * stormIntensity;
        if (sky?.uniforms?.uLightning) sky.uniforms.uLightning.value = fVal;
        lightningLight.intensity = fVal * 7.5;
      } else {
        if (sky?.uniforms?.uLightning) sky.uniforms.uLightning.value = 0;
        lightningLight.intensity = 0;
      }

      // --- Blizzard Snow & Dark Sky Update ---
      blizzardIntensity += (targetBlizzard - blizzardIntensity) * Math.min(1, delta * 2.5);
      if (sky?.uniforms?.uBlizzard) sky.uniforms.uBlizzard.value = blizzardIntensity;

      snowMat.opacity = blizzardIntensity * 0.75;
      snowLines.visible = blizzardIntensity > 0.01;

      if (blizzardIntensity > 0.02) {
        const sArr = snowGeo.attributes.position.array;
        const targetX = 31;
        const targetZ = -29;
        for (let i = 0; i < snowCount; i++) {
          const i6 = i * 6;
          sArr[i6] -= delta * 42.0;
          sArr[i6 + 1] -= delta * 14.0;
          sArr[i6 + 2] -= delta * 24.0;
          sArr[i6 + 3] -= delta * 42.0;
          sArr[i6 + 4] -= delta * 14.0;
          sArr[i6 + 5] -= delta * 24.0;
          if (sArr[i6 + 1] < 0 || sArr[i6] < targetX - 25 || sArr[i6 + 2] < targetZ - 25) {
            const sx = targetX + 18 + Math.random() * 20;
            const sy = 16 + Math.random() * 8;
            const sz = targetZ + 18 + Math.random() * 20;
            sArr[i6] = sx;
            sArr[i6 + 1] = sy;
            sArr[i6 + 2] = sz;
            sArr[i6 + 3] = sx - 0.75;
            sArr[i6 + 4] = sy - 0.3;
            sArr[i6 + 5] = sz - 0.5;
          }
        }
        snowGeo.attributes.position.needsUpdate = true;

        blizzardWindTimer += delta;
        if (blizzardWindTimer > 4.5) {
          blizzardWindTimer = 0;
          audio.playHowlingWind?.();
        }
      }

      if (activeTask) {
        const s = shards[activeTask.idx];
        if (s && !s.unlocked) {
          if (activeTask.type === 'wonder') {
            const tm = `${activeTask.timer.toFixed(1)}s / 20.0s`;
            if (camera) camera.getWorldDirection(camDir);
            if (camDir.y > 0.65) {
              activeTask.timer += delta;
              if (Math.random() < 0.08) audio.tone('sine', 330 + (activeTask.timer / 20) * 220, 0.12, 0.05);
              vrHud?.show('🟢 CELESTIAL SKY', s.data.phrase, `Gaze: ${tm}`);
              if (activeTask.timer >= 20) unlockShard(s);
            } else {
              vrHud?.show('🟢 CELESTIAL SKY', 'Look high into the sky!', `Gaze: ${tm}`);
            }
          } else if (activeTask.type === 'peace') {
            const tm = `${activeTask.timer.toFixed(1)}s / 20.0s`;
            if (camera) camera.getWorldPosition(camPos);
            const camQuat = camera?.quaternion;
            let moved = false;
            if (activeTask.lastPos && camQuat && activeTask.lastRot) {
              if (camPos.distanceTo(activeTask.lastPos) > 0.015 || (1 - Math.abs(camQuat.dot(activeTask.lastRot))) > 0.0004) moved = true;
            }
            if (camQuat) {
              activeTask.lastPos = camPos.clone();
              activeTask.lastRot = camQuat.clone();
            }
            if (!moved) {
              activeTask.timer += delta;
              if (Math.random() < 0.06) audio.tone('sine', 220 + Math.sin(activeTask.timer * 2) * 25, 0.15, 0.08);
              vrHud?.show('🔵 BREATHE', s.data.phrase, `Stillness: ${tm}`);
              if (activeTask.timer >= 20) unlockShard(s);
            } else {
              vrHud?.show('🔵 BREATHE', 'Movement detected... be still.', `Stillness: ${tm}`);
            }
          } else if (activeTask.type === 'unicorn_ride') {
            const isMounted = getUnicornState?.().isMounted;
            if (activeTask.state === 'need_mount') {
              if (isMounted) {
                activeTask.state = 'riding';
                vrHud?.show('🦄 RIDE WITH MAYA', 'Gallop across the grass valley together!', 'Ride: 20.0s / 20.0s');
              } else {
                vrHud?.show('🔮 THE 3RD DATE', s.data.phrase, 'Mount Unicorn to ride together! (Click / X)');
              }
            } else if (activeTask.state === 'riding') {
              if (isMounted) {
                activeTask.timer = Math.max(0, activeTask.timer - delta);
                const rem = activeTask.timer.toFixed(1);
                vrHud?.show('🦄 RIDE WITH MAYA', 'Hold on tight! Riding through the grass valley...', `Valley Ride: ${rem}s left`);
                if (Math.random() < 0.04) audio.playHoofbeat?.();
                if (activeTask.timer <= 0) {
                  activeTask.state = 'ready_to_break';
                  audio.playPluck(880, 0.6, 0.35);
                  if (pulseHaptics) pulseHaptics('both', 0.9, 250);
                  vrHud?.show('✨ MEMORY EMBRACED!', 'Return to the Violet Crystal on the cliff!', 'Break the Violet Orb!');
                }
              } else {
                vrHud?.show('🦄 RIDE WITH MAYA', 'Mount back up to complete the ride!', `Paused: ${activeTask.timer.toFixed(1)}s left`);
              }
            } else if (activeTask.state === 'ready_to_break') {
              vrHud?.show('✨ MEMORY EMBRACED!', 'Return to the Violet Crystal on the cliff!', 'Break the Violet Orb!');
            }
          } else if (activeTask.type === 'play') {
            const node = taskGroup.children[0];
            if (node) {
              node.position.y = getTerrainHeight(node.position.x, node.position.z) + 1.2 + Math.sin(t * 2) * .25;
              for (let i = 1; i < 4; i++) {
                const c = node.children[i], a = t * 3 + i;
                if (c) c.position.set(Math.sin(a) * .6, Math.sin(a * 1.4) * .3, Math.cos(a) * .6);
              }
              if (grass?.uniforms?.uFly) grass.uniforms.uFly.value.copy(node.position);
              if (world?.uniforms?.uFly) world.uniforms.uFly.value.copy(node.position);
            }
          } else if (activeTask.type === 'sparks') {
            const tm = performance.now() * 0.002;
            const pPos = camera ? camera.position : null;

            // 1. Proximity auto-catch: Walking within 2.5m catches ember
            if (pPos) {
              for (let i = taskGroup.children.length - 1; i >= 0; i--) {
                const node = taskGroup.children[i];
                if (node.userData?.isTaskNode) {
                  if (pPos.distanceTo(node.position) < 2.5) {
                    onTaskNodeInteract(node);
                    break;
                  }
                }
              }
            }

            // 2. Gentle, luminous floating drift
            taskGroup.children.forEach(node => {
              if (node.userData?.basePos) {
                const ph = node.userData.phase || 0;
                const spd = node.userData.speed || 1.0;
                node.position.y = node.userData.basePos.y + Math.sin(tm * 1.5 * spd + ph) * 0.3;
                node.position.x = node.userData.basePos.x + Math.cos(tm * 1.1 * spd + ph) * 0.25;
                node.position.z = node.userData.basePos.z + Math.sin(tm * 0.9 * spd + ph) * 0.25;
              }
            });
          } else if (activeTask.type === 'black_ice') {
            const tm = performance.now() * 0.003;
            taskGroup.children.forEach((cluster, i) => {
              cluster.rotation.y += delta * 0.35;
              cluster.children.forEach(c => {
                if (c.material) c.material.opacity = 0.75 + Math.sin(tm * 2.0 + i) * 0.18;
              });
            });
          }
        }
      }

      for (let i = breakFragments.length - 1; i >= 0; i--) {
        const f = breakFragments[i];
        f.life -= delta * 1.3;
        if (f.life <= 0) {
          breakGroup.remove(f.frag);
          breakFragments.splice(i, 1);
          continue;
        }
        f.vel.y -= delta * 9.8;
        f.frag.position.addScaledVector(f.vel, delta);
        f.frag.rotation.x += f.rot.x * delta;
        f.frag.rotation.y += f.rot.y * delta;
        f.frag.scale.setScalar(Math.max(0.01, f.life));
        f.frag.material.opacity = f.life;
      }
    }
  };
}
