(() => {
  "use strict";

  const body = document.body;
  const hero = document.querySelector("[data-orbit-hero]");
  const orbitStage = document.querySelector("[data-orbit-stage]");
  const orbitTiles = [...document.querySelectorAll("[data-orbit-tile]")];
  const orbitLabel = document.querySelector("[data-orbit-label]");
  const orbitType = document.querySelector("[data-orbit-type]");
  const ambientAudio = document.querySelector("[data-ambient-audio]");
  const audioToggle = document.querySelector("[data-audio-toggle]");
  const enterWorks = document.querySelector("[data-enter-works]");
  const showcase = document.querySelector("[data-sticky-showcase]");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const AMBIENT_VOLUME = 0.38;

  let pointerX = 0;
  let pointerY = 0;
  let currentX = 0;
  let currentY = 0;
  let soundEnabled = false;
  let soundManuallySet = false;
  let audioPrimed = false;
  let lastCardSoundAt = 0;
  let cardAudioContext;
  let ambientFadeFrame;

  if (ambientAudio) {
    ambientAudio.volume = 0;
    ambientAudio.muted = true;
  }

  const fadeAmbientVolume = (targetVolume, onComplete) => {
    if (!ambientAudio) return;

    window.cancelAnimationFrame(ambientFadeFrame);
    const startVolume = ambientAudio.volume;
    const startTime = window.performance.now();
    const duration = 900;

    const tick = (time) => {
      const progress = clamp((time - startTime) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      ambientAudio.volume = startVolume + (targetVolume - startVolume) * eased;

      if (progress < 1) {
        ambientFadeFrame = window.requestAnimationFrame(tick);
      } else {
        onComplete?.();
      }
    };

    ambientFadeFrame = window.requestAnimationFrame(tick);
  };

  const updateAudioToggle = (enabled) => {
    audioToggle?.setAttribute("aria-pressed", String(enabled));
    audioToggle?.classList.toggle("is-active", enabled);
    if (audioToggle) audioToggle.textContent = enabled ? "音乐 · 开" : "音乐 · 关";
  };

  const setSoundState = (enabled) => {
    soundEnabled = enabled;
    updateAudioToggle(enabled);

    if (!ambientAudio) return Promise.resolve(false);

    if (enabled) {
      ambientAudio.muted = false;
      return ambientAudio
        .play()
        .then(() => {
          if (!soundEnabled) return false;
          audioPrimed = true;
          unlockCardAudioContext();
          fadeAmbientVolume(AMBIENT_VOLUME);
          return true;
        })
        .catch(() => {
          soundEnabled = false;
          audioPrimed = false;
          ambientAudio.muted = true;
          updateAudioToggle(false);
          return false;
        });
    }

    audioPrimed = false;
    fadeAmbientVolume(0, () => {
      if (!soundEnabled) {
        ambientAudio.pause();
        ambientAudio.muted = true;
      }
    });
    return Promise.resolve(true);
  };

  const getCardAudioContext = () => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    cardAudioContext ||= new AudioContextClass();
    return cardAudioContext;
  };

  const unlockCardAudioContext = () => {
    const context = getCardAudioContext();
    if (!context) return;

    context.resume().catch(() => {});
  };

  const primeAudio = (event) => {
    if (event?.target?.closest?.("[data-audio-toggle]")) return;
    if (soundManuallySet || audioPrimed || reducedMotion.matches) return;
    setSoundState(true);
  };

  const playCardSound = async () => {
    if (!soundEnabled) return;

    const now = window.performance.now();
    if (now - lastCardSoundAt < 320) return;
    lastCardSoundAt = now;

    const context = getCardAudioContext();
    if (!context) return;

    if (context.state === "suspended") {
      await context.resume().catch(() => {});
    }

    const start = context.currentTime + 0.012;
    const output = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const flipBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.38), context.sampleRate);
    const flipNoise = context.createBufferSource();
    const pageGain = context.createGain();
    const lowShelf = context.createBiquadFilter();
    const lowpass = context.createBiquadFilter();
    const highpass = context.createBiquadFilter();
    const body = context.createOscillator();
    const bodyGain = context.createGain();

    const channel = flipBuffer.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) {
      const progress = i / Math.max(1, channel.length - 1);
      const swipe = Math.sin(progress * Math.PI);
      const envelope = Math.pow(swipe, 0.55) * Math.pow(1 - progress, 0.18);
      channel[i] = (Math.random() * 2 - 1) * envelope;
    }

    output.gain.setValueAtTime(0.0001, start);
    output.gain.exponentialRampToValueAtTime(0.56, start + 0.016);
    output.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);

    compressor.threshold.setValueAtTime(-26, start);
    compressor.knee.setValueAtTime(18, start);
    compressor.ratio.setValueAtTime(3, start);
    compressor.attack.setValueAtTime(0.008, start);
    compressor.release.setValueAtTime(0.18, start);

    lowShelf.type = "lowshelf";
    lowShelf.frequency.setValueAtTime(180, start);
    lowShelf.gain.setValueAtTime(5.8, start);

    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(48, start);
    highpass.Q.setValueAtTime(0.65, start);

    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(1180, start);
    lowpass.frequency.exponentialRampToValueAtTime(460, start + 0.34);
    lowpass.Q.setValueAtTime(0.82, start);

    pageGain.gain.setValueAtTime(0.0001, start);
    pageGain.gain.exponentialRampToValueAtTime(0.9, start + 0.026);
    pageGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.38);

    body.type = "triangle";
    body.frequency.setValueAtTime(62, start);
    body.frequency.exponentialRampToValueAtTime(46, start + 0.38);
    bodyGain.gain.setValueAtTime(0.0001, start);
    bodyGain.gain.exponentialRampToValueAtTime(0.16, start + 0.018);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.44);

    flipNoise.buffer = flipBuffer;
    flipNoise.playbackRate.setValueAtTime(0.86, start);

    flipNoise.connect(pageGain);
    pageGain.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(lowShelf);
    lowShelf.connect(output);
    body.connect(bodyGain);
    bodyGain.connect(output);
    output.connect(compressor);
    compressor.connect(context.destination);

    flipNoise.start(start);
    flipNoise.stop(start + 0.42);
    body.start(start);
    body.stop(start + 0.48);
  };

  const prewarmAmbientAudio = () => {
    if (!ambientAudio || reducedMotion.matches || audioPrimed || soundEnabled) return;

    ambientAudio.muted = true;
    ambientAudio.volume = 0;
    ambientAudio.play().catch(() => {});
  };

  const updateHeroPointer = () => {
    if (!hero || reducedMotion.matches) return;
    if (window.scrollY >= hero.offsetHeight) { window.requestAnimationFrame(updateHeroPointer); return; }
    currentX += (pointerX - currentX) * 0.075;
    currentY += (pointerY - currentY) * 0.075;
    hero.style.setProperty("--mx", currentX.toFixed(4));
    hero.style.setProperty("--my", currentY.toFixed(4));
    window.requestAnimationFrame(updateHeroPointer);
  };

  const orbitSlots = [
    { x: -555, y: -70, depth: 0.44, rotate: -13 },
    { x: -495, y: 125, depth: 0.75, rotate: 10 },
    { x: -185, y: 270, depth: 0.98, rotate: -3 },
    { x: 235, y: 270, depth: 0.92, rotate: 5 },
    { x: 515, y: 115, depth: 0.74, rotate: -9 },
    { x: 565, y: -70, depth: 0.50, rotate: 12 },
    { x: 505, y: -238, depth: 0.38, rotate: -6 },
    { x: 325, y: -365, depth: 0.30, rotate: -7 },
    { x: -325, y: -365, depth: 0.31, rotate: 9 },
    { x: -505, y: -238, depth: 0.39, rotate: 6 },
  ];

  const positionOrbitTiles = (time = 0, animate = true) => {
    if (!orbitStage || orbitTiles.length === 0) return;
    const rect = orbitStage.getBoundingClientRect();
    const scaleX = rect.width / 1440;
    const scaleY = rect.height / 900;

    orbitTiles.forEach((tile, index) => {
      const slot = orbitSlots[index % orbitSlots.length];
      const floatPhase = time * 0.001 + index * 0.83;
      const depth = slot.depth;
      const floatX = animate ? Math.sin(floatPhase) * 7 : 0;
      const floatY = animate ? Math.cos(floatPhase * 0.86) * 5 : 0;
      const pointerOffsetX = animate ? currentX * 18 : 0;
      const pointerOffsetY = animate ? currentY * 8 : 0;
      const x = slot.x * scaleX + floatX + pointerOffsetX;
      const y = slot.y * scaleY + floatY + pointerOffsetY;
      const scale = 0.56 + depth * 0.47;
      const opacity = 1;
      const tiltY = (0.5 - depth) * 18;
      const lift = (1 - depth) * -70;
      const side = 3 + depth * 6;
      const shadowY = 8 + depth * 18;

      tile.style.zIndex = String(Math.round(depth * 100));
      tile.style.opacity = String(opacity);
      tile.style.filter = `drop-shadow(${side.toFixed(1)}px ${(side * 0.72).toFixed(1)}px 0 rgba(10, 8, 6, 0.34)) drop-shadow(0 ${shadowY.toFixed(1)}px ${(shadowY * 1.8).toFixed(1)}px rgba(0, 0, 0, 0.56))`;
      tile.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px), ${lift.toFixed(2)}px) rotateY(${tiltY.toFixed(2)}deg) rotate(${slot.rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    });
  };

  const updateOrbit = (time) => {
    if (!orbitStage || orbitTiles.length === 0 || reducedMotion.matches) return;

    positionOrbitTiles(time, true);

    window.requestAnimationFrame(updateOrbit);
  };

  hero?.addEventListener("pointermove", (event) => {
    const rect = hero.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  });

  hero?.addEventListener("pointerleave", () => {
    pointerX = 0;
    pointerY = 0;
  });

  orbitTiles.forEach((tile) => {
    const setOrbitTileActive = () => {
      if (orbitLabel && tile.dataset.project) {
        orbitLabel.textContent = tile.dataset.project;
      }
      if (orbitType && tile.dataset.medium) {
        orbitType.textContent = tile.dataset.medium;
      }
      playCardSound();
    };

    tile.addEventListener("pointerenter", setOrbitTileActive);
    tile.addEventListener("mouseenter", setOrbitTileActive);
    tile.addEventListener("focus", setOrbitTileActive);
  });

  audioToggle?.addEventListener("click", () => {
    soundManuallySet = true;
    setSoundState(!soundEnabled);
  });

  enterWorks?.addEventListener("click", () => {
    showcase?.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth" });
  });

  document.addEventListener("keydown", primeAudio);
  ["pointerdown", "wheel", "touchstart"].forEach((eventName) => {
    window.addEventListener(eventName, primeAudio, { once: true, passive: true });
  });

  window.addEventListener("resize", () => {
    if (reducedMotion.matches) positionOrbitTiles(0, false);
  });
  window.addEventListener("load", () => {
    body.classList.remove("is-loading");
    prewarmAmbientAudio();
  });

  window.setTimeout(() => body.classList.remove("is-loading"), 900);

  if (reducedMotion.matches) {
    positionOrbitTiles(0, false);
  } else {
    updateHeroPointer();
    window.requestAnimationFrame(updateOrbit);
  }
  // Keep the heavy hero off the critical path when following a link back to #works.
  const room = showcase.querySelector('iframe')
  const video = hero.querySelector('video')
  const head = document.querySelector('.site-header')
  const direct = location.hash === '#works'
  let mounted = false, heroLoaded = false
  function showHero() {
    if (!heroLoaded) {
      heroLoaded = true
      for (const image of hero.querySelectorAll('img[data-src]')) image.src = image.dataset.src
      video.src = video.querySelector('source').dataset.src
    }
    if (video.paused) video.play().catch(() => {})
  }
  function mount() {
    if (mounted) return
    mounted = true
    // Replacing a blank frame avoids an extra Back step on phones.
    room.contentWindow.location.replace(room.dataset.src)
  }
  if (direct) {
    document.documentElement.classList.add('instant')
    setTimeout(() => document.documentElement.classList.remove('instant'), 700)
    mount()
    showcase.scrollIntoView({behavior:'instant'})
    body.classList.remove('is-loading')
  } else showHero()
  new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio > 0) mount()
    head.hidden = entry.intersectionRatio > .53
  }, {threshold:[0,.01,.53]}).observe(showcase)
  new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio > 0) showHero()
    else video.pause()
  }, {threshold:[0,.005]}).observe(hero)
  enterWorks.addEventListener('click', mount)
  document.querySelectorAll('a[href="#works"]').forEach(a => a.addEventListener('click',mount))
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== room.contentWindow) return
    if (e.data === 'kuup-home') {
      showHero()
      if (location.hash === '#works') history.replaceState(null,'',location.pathname + location.search)
      window.scrollTo({top:0,behavior:reducedMotion.matches?'instant':'smooth'})
    }
    if (e.data === 'kuup-muted' && soundEnabled) {
      soundManuallySet = true
      setSoundState(false)
    }
  })
  if (!direct && !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType || '')) {
    const prepare = () => {
      if (document.hidden) return
      if (window.requestIdleCallback) requestIdleCallback(mount, {timeout:2000})
      else setTimeout(mount, 350)
    }
    window.addEventListener('load',prepare,{once:true})
  }
})();
