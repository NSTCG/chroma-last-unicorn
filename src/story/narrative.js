import { audio } from '../audio/synth.js';
import { T, V3, PGeo, BMat, Msh } from '../engine/three.js';

export function createNarrative(game) {
  let isSliding = false, slideProgress = 0;
  let creditsTriggered = false;
  let fadeMesh = null;
  let animId = null;

  // Prologue Office state — the room is freely explorable until Maya calls.
  // 'idle' | 'exploring' | 'waiting_for_accept' | 'transporting' | 'done'
  let officeStage = 'idle';
  let officeTimer = 0;
  let officeIdle = 0;
  let officeEyeY = 1.25; // seated eye height (office-local); stands to 1.62 on move
  let lastKnownCamPos = V3(0, 51.25, 0);
  let lastOfficeHint = -10;
  const officeRay = new T.Raycaster();
  const officeCenter = new T.Vector2(0, 0);
  let camDozingTilt = 0;
  let camDozingY = 0;
  let zoomIntoScreen = 0;

  // Phone-in-hand state (click the desk phone → it rises into your hand,
  // its UI lights up, then you fall into its screen)
  let phoneInHand = false;
  let phonePickT = 0;
  let phoneDive = 0;
  const phoneLocalRot = new T.Euler(Math.PI / 2 - 0.22, 0.1, 0.06, 'XYZ');
  const phoneHandOffset = new T.Vector3(0.11, -0.09, -0.235);        // PC / landscape
  const phoneHandOffsetPortrait = new T.Vector3(0.03, -0.11, -0.265); // mobile / portrait
  const phoneDiveOffset = new T.Vector3(0.02, 0.02, -0.14); // > camera near plane
  const phoneTargetPos = new T.Vector3();
  const phoneHandQuat = new T.Quaternion();

  const getSlidePoint = (u, target) => {
    const cu = Math.max(0, Math.min(1, u)), a = cu * 6.9 + 0.5, r = 16 + Math.sin(cu * 6.28) * 8;
    return (target || V3(0, 0, 0)).set(Math.cos(a) * r, 4.7 + cu * 38, -12 + Math.sin(a) * r);
  };

  const moveCam = (pos, lookTarget) => {
    if (game.renderer?.xr?.isPresenting) {
      game.camera.position.set(0, 0, 0);
      game.camera.quaternion.identity();
      const xg = game.xr?.xrGroup;
      if (xg) {
        xg.position.set(pos.x, pos.y - 1.6, pos.z);
        xg.rotation.y = Math.atan2(pos.x - lookTarget.x, pos.z - lookTarget.z);
      }
    } else {
      game.camera.position.copy(pos);
      game.camera.lookAt(lookTarget);
    }
  };

  const setFade = (targetOp, durationSec) => {
    if (game.camera && !fadeMesh) {
      const fadeGeo = PGeo(6, 6);
      const fadeMat = BMat({
        color: 0x000000,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false
      });
      fadeMesh = Msh(fadeGeo, fadeMat);
      fadeMesh.position.set(0, 0, -0.08);
      fadeMesh.renderOrder = 9990;
      game.camera.add(fadeMesh);
    }

    const fadeEl = document.getElementById('fade-overlay');
    if (fadeEl) {
      fadeEl.style.transition = durationSec > 0 ? `opacity ${durationSec}s cubic-bezier(0.25, 1, 0.5, 1)` : 'none';
      fadeEl.style.opacity = targetOp;
    }
    if (fadeMesh && fadeMesh.material) {
      if (animId) cancelAnimationFrame(animId);
      if (durationSec <= 0) {
        fadeMesh.material.opacity = targetOp;
      } else {
        const startOp = fadeMesh.material.opacity;
        const startTime = performance.now();
        const durMs = durationSec * 1000;
        const animate = (now) => {
          const progress = Math.min(1, (now - startTime) / durMs);
          if (fadeMesh?.material) {
            fadeMesh.material.opacity = startOp + (targetOp - startOp) * progress;
          }
          if (progress < 1) {
            animId = requestAnimationFrame(animate);
          }
        };
        animId = requestAnimationFrame(animate);
      }
    }
  };

  function wakeUpToCall() {
    if (officeStage === 'waiting_for_accept' || officeStage === 'transporting' || officeStage === 'done') return;
    officeStage = 'waiting_for_accept';
    audio.playRingtone();
    game.xr?.pulseHaptics?.('both', 0.9, 350);
    audio.playVoice('intro');

    // Eyelids flutter groggily awake
    setFade(0.45, 0.2);
    setTimeout(() => setFade(0.0, 0.4), 220);

    // Light up smartphone on desk
    game.office?.setPhoneRinging?.(true);

    // Show prompt on HUD and DOM
    game.vrHud?.show('📞 INCOMING CALL', 'Maya (Wife) • 2:43 AM', 'Click / Trigger / Press [X] to Accept');
    document.getElementById('call-prompt')?.classList.remove('hidden');
  }

  function acceptOfficeCall() {
    if (officeStage === 'transporting' || officeStage === 'done') return;
    if (officeStage !== 'waiting_for_accept') {
      wakeUpToCall();
      return;
    }
    officeStage = 'transporting';
    document.getElementById('call-prompt')?.classList.add('hidden');
    game.office?.setPhoneRinging?.(false);
    audio.playPeacefulChords?.();

    game.vrHud?.show('🌸 MAYA CONNECTED', '“I bought peach gummies... Find me in the rainbow.”', 'Transporting to Valley...');

    // Flare portal glow — into the phone screen if it's in hand, else the monitor
    if (phoneInHand) game.office?.setPhonePortalGlow?.(0.55);
    else game.office?.setPortalGlow?.(1.0);

    // Camera zooms forward into the screen, flash white, and slide!
    setTimeout(() => {
      setFade(1.0, 0.24);
    }, 550);

    setTimeout(() => {
      officeStage = 'done';
      if (game.office?.officeGroup) game.office.officeGroup.visible = false;
      moveCam(getSlidePoint(1), getSlidePoint(0.96));
      mgr.triggerSlide();
      setFade(0.0, 0.45);
    }, 780);
  }

  function findOfficeProp(obj) {
    let h = obj;
    while (h) {
      if (h.userData?.officeProp) return h.userData.officeProp;
      h = h.parent;
    }
    return null;
  }

  function showOfficeHint() {
    const now = performance.now() / 1000;
    if (now - lastOfficeHint < 3.5) return;
    lastOfficeHint = now;
    game.vrHud?.show('🕰️ 2:43 AM • OFFICE',
      "The PC hums. Maya's cube sits mid-twist. Her phone is waiting.",
      'Click objects / [X] to interact — or just wait for her to call...');
  }

  function interactOfficeProp(prop) {
    officeIdle = 0;
    const hud = game.vrHud;
    const pluck = (f, d, g) => audio.playPluck?.(f, d, g);
    switch (prop) {
      case 'phone':
        if (!phoneInHand) {
          // Pick the phone up — its UI only ever lights up in your hand
          phoneInHand = true;
          phonePickT = 0;
          game.office?.setPhoneHeld?.(true);
          hud?.show('📱 MAYA\'S PHONE', 'It lifts into your hand. The screen lights up.',
            'Click / [X] again to answer when she calls...');
          pluck(660, 0.3, 0.2);
          setTimeout(() => { if (officeStage === 'exploring') wakeUpToCall(); }, 900);
          return;
        }
        wakeUpToCall();
        return;
      case 'laptop':
      case 'monitor':
        // either of these wakes the moment — Maya calls
        wakeUpToCall();
        return;
      case 'cube':
        game.office?.twistCube?.();
        hud?.show('🧊 MAYA\'S CUBE',
          'She called it "the memory puzzle." Solve it and everything falls back into place.',
          'Click again — it still turns.');
        pluck(660, 0.35, 0.22);
        return;
      case 'mug':
        hud?.show('☕ STONE-COLD COFFEE',
          'Brewed at 11 PM. She always said: drink it warm or not at all.',
          'You forgot. Again.');
        pluck(392, 0.3, 0.16);
        return;
      case 'pens':
        hud?.show('🖊️ FOUR DRIED-OUT PENS',
          'Every single one of them. Like the coffee. Like everything.',
          'The whiteboard still has ideas on it.');
        pluck(330, 0.25, 0.14);
        return;
      case 'books':
        hud?.show('📚 THE LITTLE PRINCE',
          'Dog-eared at page 27 — where the fox explains taming.',
          '"You become responsible, forever, for what you have tamed."');
        pluck(440, 0.3, 0.15);
        return;
      case 'glasses':
        hud?.show('👓 READING GLASSES',
          'Folded on her notebook. She read in bed every night, feet cold.',
          'You always warmed the other side of the pillow.');
        pluck(494, 0.25, 0.14);
        return;
      case 'plant':
        hud?.show('🌱 PALE IVY',
          'Surviving on fluorescent light and deadline dust.',
          'Stubborn. Like you.');
        pluck(523, 0.25, 0.14);
        return;
      case 'headphones':
        hud?.show('🎧 SILENT FOR WEEKS',
          'Her playlist is still saved. Labelled: "for the drive home."',
          'You never made the drive.');
        audio.playPeacefulChords?.();
        return;
      case 'mouse':
        hud?.show('🖱️ DEAD BATTERY',
          'Just like everything else in this room.',
          'Except the cube. The cube still turns.');
        pluck(294, 0.25, 0.13);
        return;
      case 'clock':
        hud?.show('🕐 2:43 AM',
          'It has been 2:43 AM for a very long time.',
          'You stopped winding it. Time here is polite like that.');
        pluck(262, 0.3, 0.15);
        return;
      case 'whiteboard':
        hud?.show('📋 chroma_dream_archive',
          'Her handwriting, mid-sentence: "hue restore → 02:43 ???"',
          'Seven little circles. R O Y G B I V.');
        pluck(587, 0.25, 0.14);
        return;
      case 'window':
        hud?.show('🌃 THE CITY HUMS',
          'Even at 2:43 AM, somewhere down there, someone is smiling.',
          'The blinds remember daylight.');
        pluck(349, 0.3, 0.14);
        return;
      case 'door':
        hud?.show('🚪 THE DOOR',
          'You never remember leaving. You also never remember arriving.',
          "It's not locked. It never was.");
        pluck(220, 0.35, 0.15);
        return;
      case 'photo':
        hud?.show('🖼️ "OUR VALLEY ♡"',
          'A pencil sketch from your third date. She kept it in her bag for years.',
          '"Find me in the rainbow," she said. You never forgot. You just couldn\'t.');
        audio.playPeacefulChords?.();
        return;
      case 'bin':
        hud?.show('🗑️ 23 CRUMPLED TAKES',
          'The 24th one worked. It always does.',
          'Shader compile: 02:41 AM. Take 24: 02:43 AM.');
        pluck(247, 0.25, 0.13);
        return;
      default:
        showOfficeHint();
    }
  }

  function onOfficeSelect(mesh, isKeyX = false) {
    if (officeStage === 'waiting_for_accept') {
      acceptOfficeCall();
      return true;
    }
    if (officeStage === 'exploring') {
      let target = mesh;
      if (!target && isKeyX && game.camera) {
        // X key: interact with whatever is under the center of the screen
        officeRay.setFromCamera(officeCenter, game.camera);
        const hits = officeRay.intersectObjects(game.office?.getInteractiveMeshes?.() || [], true);
        target = hits[0]?.object;
      }
      const prop = findOfficeProp(target);
      if (prop) {
        interactOfficeProp(prop);
      } else {
        showOfficeHint();
      }
      return true;
    }
    return false;
  }

  // Hook DOM call prompt button
  const acceptBtn = document.getElementById('call-accept-btn');
  if (acceptBtn) {
    acceptBtn.onclick = (e) => {
      e.stopPropagation();
      acceptOfficeCall();
    };
  }
  const callPrompt = document.getElementById('call-prompt');
  if (callPrompt) {
    callPrompt.onclick = (e) => {
      e.stopPropagation();
      acceptOfficeCall();
    };
  }

  function triggerBlinkFadeCredits(force = false) {
    if (creditsTriggered && !force) return;
    creditsTriggered = true;
    mgr.act = 5;

    const creditsEl = document.getElementById('credits');
    const restartBtn = document.getElementById('credits-restart');

    if (restartBtn) {
      restartBtn.onclick = (e) => {
        e.stopPropagation();
        window.location.reload();
      };
    }
    if (creditsEl) {
      creditsEl.onclick = () => window.location.reload();
    }

    if (force) {
      if (creditsEl) creditsEl.classList.remove('visible');
      setFade(0, 0);
    }

    // Eye-Blink Fade sequence:
    // 1. Rapid eyelid blink shut into black (280ms)
    setFade(1, 0.28);

    // 2. Eyelid flutter open (one last bittersweet glimpse of rainbow valley) (220ms)
    setTimeout(() => {
      setFade(0.35, 0.22);
    }, 280);

    // 3. Gentle peaceful close into pure black (950ms)
    setTimeout(() => {
      setFade(1.0, 0.95);
    }, 500);

    // 4. Reveal end credits with NSTCG STUDIOS branding (both 2D DOM and WebXR VR headset)
    setTimeout(() => {
      if (creditsEl) creditsEl.classList.add('visible');
      game.vrHud?.showCredits?.();
      audio.playPeacefulChords?.();
    }, 1550);
  }

  // Debug skip feature: if ?dev or #dev is on the URL, pressing Space skips directly to credits
  const isDev = typeof window !== 'undefined' && (
    window.location.search.includes('dev') ||
    window.location.hash.includes('dev')
  );

  if (isDev) {
    console.log('⚡ [CHROMA DEV MODE] Press [Space] or call window.skipToCredits() to skip to Blink Fade & Credits (NSTCG STUDIOS)');
    window.skipToCredits = () => triggerBlinkFadeCredits(true);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.key === ' ' || e.keyCode === 32) {
        e.preventDefault();
        const overlay = document.getElementById('o');
        if (overlay) overlay.classList.add('hidden');
        audio.init();
        audio.stopVoice?.();
        triggerBlinkFadeCredits(true);
      }
    });
  }

  let bgmRevertTimer = null;
  const mgr = {
    act: 0,
    collectedCount: 0,
    onOfficeSelect,
    triggerBlinkFadeCredits,
    cancelBgmRevert() {
      if (bgmRevertTimer) {
        clearTimeout(bgmRevertTimer);
        bgmRevertTimer = null;
      }
    },
    startExperience() {
      audio.init();
      mgr.act = 0;
      officeStage = 'exploring';
      officeTimer = 0;
      officeIdle = 0;
      officeEyeY = 1.25;
      camDozingTilt = 0;
      camDozingY = 0;
      zoomIntoScreen = 0;
      phoneInHand = false;
      phonePickT = 0;
      phoneDive = 0;
      game.office?.resetPhone?.();

      if (game.office?.officeGroup) game.office.officeGroup.visible = true;
      game.setAwakened(0);

      // Seated at the desk — but now the whole room is yours to explore
      moveCam(V3(0, 51.25, 0), V3(0, 50.95, -0.65));
      lastKnownCamPos.set(0, 51.25, 0);
      audio.playBGM('intro');
      game.vrHud?.show('2:43 AM • OFFICE',
        'WASD / Left Stick — walk · Drag / Headset — look around',
        'Click objects or press [X] to interact');
    },
    getOfficeMoveState() {
      if (mgr.act !== 0 || officeStage !== 'exploring' || isSliding) return null;
      return {
        eyeY: 50 + officeEyeY,
        noteActivity: () => { officeIdle = 0; },
        onMove: () => { officeIdle = 0; officeEyeY = 1.62; } // stand up on first move
      };
    },
    triggerSlide() {
      if (isSliding || mgr.act !== 0) return;
      isSliding = true;
      slideProgress = 0;
      audio.tone('sine', 480, 0.3, 0.08);
      game.vrHud?.show('THE VALLEY', 'Descending to where you lost her...');
    },
    onShardCollected() {
      mgr.cancelBgmRevert();
      mgr.collectedCount++;
      if (mgr.act === 1) mgr.act = 2;
      game.setAwakened((mgr.collectedCount / 7) * 0.85);
      if (mgr.collectedCount === 7) {
        setTimeout(() => {
          mgr.act = 3;
          game.setAwakened(1);
          audio.playBGM('finale');
          audio.playAscent();
          audio.playFeelGoodEnding();
          game.vrHud?.show('✨ AWAKENED', 'Her love restores our world!');
          game.unicornState = 'gallop';
          setTimeout(() => {
            mgr.act = 4;
            game.unicornState = 'ascend';
            game.vrHud?.showEndingNote?.(
              "Our horse can fly! 🦄\nI didn't save you from that cliff to live in grey.\nChase fireflies. Find me in the rainbow.\nLive with color again, my love... 🌸🌈"
            );

            // Play Maya's final audio, followed by the eye-blink fade and NSTCG STUDIOS end credits
            let finaleComplete = false;
            const onFinaleEnd = () => {
              if (finaleComplete) return;
              finaleComplete = true;
              triggerBlinkFadeCredits();
            };

            audio.playVoice('finale', onFinaleEnd);

            // Safety timeout: in case audio is interrupted or muted, trigger after 16s
            setTimeout(onFinaleEnd, 16000);
          }, 2800);
        }, 800);
      } else {
        // Revert to initial audio once level is completed and no new level is active
        bgmRevertTimer = setTimeout(() => {
          if (!game.shards?.getActiveTask?.() && mgr.collectedCount < 7) {
            audio.playBGM('intro');
          }
        }, 1600);
      }
    },
    update(delta) {
      if (fadeMesh && game.camera && fadeMesh.parent !== game.camera) {
        game.camera.add(fadeMesh);
        fadeMesh.position.set(0, 0, -0.08);
      }

      // Phone-in-hand: the phone becomes a CAMERA CHILD, so it stays in the
      // player's hand through the office, the valley and the ending.
      if (phoneInHand && game.camera && game.office?.phoneGroup) {
        const cam = game.camera;
        const pg = game.office.phoneGroup;
        if (pg.parent !== cam) cam.add(pg); // carried along everywhere
        phonePickT = Math.min(1, phonePickT + delta * 2.4);
        if (officeStage === 'transporting') {
          phoneDive = Math.min(1, phoneDive + delta * 1.5);
        } else if (phoneDive > 0) {
          phoneDive = Math.max(0, phoneDive - delta * 1.6); // settle back after the fall
        }
        const ease = 1 - Math.pow(1 - phonePickT, 3);
        const base = (typeof window !== 'undefined' && window.innerHeight > window.innerWidth)
          ? phoneHandOffsetPortrait : phoneHandOffset;
        phoneTargetPos.copy(base).lerp(phoneDiveOffset, phoneDive * ease);
        pg.position.lerp(phoneTargetPos, Math.min(1, delta * 10));
        phoneHandQuat.setFromEuler(phoneLocalRot);
        pg.quaternion.slerp(phoneHandQuat, Math.min(1, delta * 10));
        if (phoneDive > 0.3) game.office?.setPhonePortalGlow?.(Math.min(1, (phoneDive - 0.3) / 0.4));
      }

      // ACT 0: Office Room — free exploration until Maya calls
      if (mgr.act === 0 && officeStage !== 'done' && !isSliding) {
        officeTimer += delta;

        if (officeStage === 'exploring') {
          // The player owns the camera. Track movement to reset the idle timer;
          // if nothing happens for 30s, exhaustion wins and she calls anyway.
          if (game.camera && game.camera.position.distanceToSquared(lastKnownCamPos) > 0.00002) {
            lastKnownCamPos.copy(game.camera.position);
            officeIdle = 0;
          }
          officeIdle += delta;
          if (officeIdle > 30) wakeUpToCall();
          return;
        }

        if (officeStage === 'waiting_for_accept') {
          camDozingTilt += (0 - camDozingTilt) * Math.min(1, delta * 6);
          camDozingY += (0 - camDozingY) * Math.min(1, delta * 6);
        } else if (officeStage === 'transporting') {
          // With the phone in hand we dive into ITS screen (phoneDive in the
          // block above); otherwise fall toward the monitor.
          if (!phoneInHand) zoomIntoScreen = Math.min(0.68, zoomIntoScreen + delta * 1.1);
        }

        const eyeY = 51.25 + camDozingY;
        const eyeZ = 0 - zoomIntoScreen;
        const targetY = 50.95 + camDozingTilt * 1.5;
        const targetZ = -0.65;
        moveCam(V3(0, eyeY, eyeZ), V3(0, targetY, targetZ));
        return;
      }

      // Slide sequence down to the valley
      if (!isSliding) return;
      slideProgress += delta * (slideProgress < 0.15 || slideProgress > 0.85 ? 0.14 : 0.34);
      const u = Math.max(0, 1 - slideProgress);
      moveCam(getSlidePoint(u), getSlidePoint(Math.max(0, u - 0.04)));
      game.setAwakened(Math.pow(u, 1.2));

      if (slideProgress >= 1) {
        isSliding = false;
        mgr.act = 1;
        game.setAwakened(0);
        audio.playBGM('intro');
        moveCam(V3(0, 1.7, 5), V3(0, 1.7, -12));
        game.vrHud?.show('💔 COLORLESS GRIEF', 'Awaken 7 memories of Maya in sequence.', 'Hint: 🔴 Red Shard (West campsite storm)');
      }
    }
  };
  return mgr;
}
