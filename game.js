(() => {
  'use strict';

  // --- DOM Elements ---
  const canvas = document.getElementById('sky-canvas');
  const ctx = canvas.getContext('2d');

  const hud = document.getElementById('hud');
  const hudDistance = document.getElementById('hud-distance');
  const hudScore = document.getElementById('hud-score');
  const hudEnergyLabel = document.getElementById('hud-energy-label');
  const hudEnergyFill = document.getElementById('hud-energy-fill');
  const hudStreak = document.getElementById('hud-streak');
  const biomeIndicator = document.getElementById('biome-indicator');

  const startOverlay = document.getElementById('start-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');

  const startBestDist = document.getElementById('start-best-dist');
  const startBestScore = document.getElementById('start-best-score');
  const modeArcadeBtn = document.getElementById('mode-arcade');
  const modeZenBtn = document.getElementById('mode-zen');

  const endDistance = document.getElementById('end-distance');
  const endScore = document.getElementById('end-score');
  const endStreak = document.getElementById('end-streak');
  const gameoverTitle = document.getElementById('gameover-title');
  const gameoverReason = document.getElementById('gameover-reason');
  const newBestBadge = document.getElementById('new-best-badge');

  const btnLaunch = document.getElementById('btn-launch');
  const btnPause = document.getElementById('btn-pause');
  const btnMute = document.getElementById('btn-mute');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnMenuPause = document.getElementById('btn-menu-pause');
  const btnRetry = document.getElementById('btn-retry');
  const btnMenuEnd = document.getElementById('btn-menu-end');

  // --- Sky Biomes (Cycle seamlessly with distance) ---
  const BIOMES = [
    {
      name: 'Morning Breeze',
      skyTop: [74, 148, 196],
      skyBottom: [252, 232, 198],
      hillFar: [128, 169, 194],
      hillMid: [93, 141, 168],
      hillNear: [61, 108, 130],
      mist: [252, 240, 218],
      cloud: [255, 252, 246],
      starAlpha: 0,
      isNight: false
    },
    {
      name: 'Highland Noon',
      skyTop: [43, 125, 185],
      skyBottom: [215, 241, 250],
      hillFar: [112, 173, 196],
      hillMid: [76, 143, 165],
      hillNear: [48, 108, 125],
      mist: [232, 248, 252],
      cloud: [255, 255, 255],
      starAlpha: 0,
      isNight: false
    },
    {
      name: 'Amber Sunset',
      skyTop: [58, 74, 122],
      skyBottom: [244, 156, 108],
      hillFar: [118, 98, 132],
      hillMid: [84, 69, 104],
      hillNear: [52, 44, 76],
      mist: [247, 186, 142],
      cloud: [255, 224, 202],
      starAlpha: 0.28,
      isNight: false
    },
    {
      name: 'Starlit Drift',
      skyTop: [17, 32, 58],
      skyBottom: [45, 79, 114],
      hillFar: [36, 61, 90],
      hillMid: [26, 46, 71],
      hillNear: [17, 31, 50],
      mist: [62, 99, 134],
      cloud: [148, 175, 204],
      starAlpha: 0.95,
      isNight: true
    },
    {
      name: 'Roseate Dawn',
      skyTop: [78, 111, 152],
      skyBottom: [249, 196, 180],
      hillFar: [135, 139, 168],
      hillMid: [99, 107, 139],
      hillNear: [66, 76, 106],
      mist: [251, 216, 204],
      cloud: [255, 238, 232],
      starAlpha: 0.15,
      isNight: false
    }
  ];

  // Safe storage wrapper for private browsing / sandboxed frames
  const safeStorage = {
    get(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, val) {
      try {
        window.localStorage.setItem(key, val);
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
  };

  // --- Procedural Web Audio Engine ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = safeStorage.get('skybreeze_muted') === '1';
      this.windGain = null;
      this.windFilter = null;
      this.pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      this.updateIcons();
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Gentle procedural wind noise buffer
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.05;
      }

      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.4;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0001;

      whiteNoise.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ctx.destination);
      whiteNoise.start(0);
    }

    setWindIntensity(active, speedRatio) {
      if (!this.ctx || !this.windGain || !this.windFilter) return;
      const now = this.ctx.currentTime;
      if (this.muted || !active) {
        this.windGain.gain.setTargetAtTime(0.0001, now, 0.15);
        return;
      }
      const targetVol = 0.035 + Math.min(0.08, speedRatio * 0.06);
      const targetFreq = 260 + speedRatio * 420;
      this.windGain.gain.setTargetAtTime(targetVol, now, 0.12);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
    }

    playChime(streakIndex = 0, pure = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const idx = Math.max(0, Math.min(streakIndex, this.pentatonic.length - 1));
      const freq = this.pentatonic[idx];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);

      if (pure) {
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 1.5, now + 0.05);
        gain2.gain.setValueAtTime(0.001, now + 0.05);
        gain2.gain.exponentialRampToValueAtTime(0.08, now + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);
        osc2.connect(gain2);
        gain2.connect(this.ctx.destination);
        osc2.start(now + 0.05);
        osc2.stop(now + 0.65);
      }
    }

    playStar() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = this.pentatonic[3 + Math.floor(Math.random() * 4)] * 1.25;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }

    playRuffle() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    toggleMute() {
      this.muted = !this.muted;
      safeStorage.set('skybreeze_muted', this.muted ? '1' : '0');
      this.updateIcons();
      if (this.muted) {
        this.setWindIntensity(false, 0);
      }
    }

    updateIcons() {
      if (!iconSoundOn || !iconSoundOff) return;
      iconSoundOn.style.display = this.muted ? 'none' : 'block';
      iconSoundOff.style.display = this.muted ? 'block' : 'none';
    }
  }

  const sound = new SoundEngine();

  // --- Utility Helpers ---
  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpRGB = (c1, c2, t) => [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t))
  ];
  const rgbStr = (c, alpha = 1) =>
    alpha >= 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

  // --- Persistent High Scores ---
  const stats = {
    bestDistance: Number(safeStorage.get('skybreeze_best_dist') || 0),
    bestScore: Number(safeStorage.get('skybreeze_best_score') || 0)
  };

  function refreshBestUI() {
    startBestDist.textContent = `${stats.bestDistance} m`;
    startBestScore.textContent = stats.bestScore.toLocaleString();
  }
  refreshBestUI();

  // --- Game State ---
  let width = Math.max(window.innerWidth || 0, 320);
  let height = Math.max(window.innerHeight || 0, 240);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let state = 'MENU'; // MENU | PLAYING | PAUSED | GAMEOVER
  let gameMode = 'arcade'; // 'arcade' | 'zen'
  let lastTime = null;

  const input = {
    climb: false,
    dive: false
  };

  let world = {
    scrollX: 0,
    distance: 0,
    score: 0,
    streak: 1,
    maxStreak: 1,
    biomeProgress: 0,
    lastBiomeIndex: -1,
    nextRingX: 0,
    nextStarGroupX: 0,
    nextThermalX: 0,
    nextHazardX: 0,
    shake: 0
  };

  let plane = {
    x: 0,
    y: 0,
    pitch: 0.08,
    speed: 280,
    energy: 100,
    boostTimer: 0,
    invulnTimer: 0,
    bankPhase: 0,
    trail: []
  };

  // Entities
  let bgClouds = [];
  let starsField = [];
  let rings = [];
  let origamiStars = [];
  let thermals = [];
  let stormClouds = [];
  let particles = [];
  let floatingTexts = [];

  // --- Resize & Background Seeding ---
  function resizeCanvas() {
    const prevWidth = width;
    width = Math.max(window.innerWidth || 0, 320);
    height = Math.max(window.innerHeight || 0, 240);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (starsField.length === 0 || (prevWidth <= 320 && width > 400)) {
      seedAtmosphere();
    }
  }

  function seedAtmosphere() {
    starsField = [];
    for (let i = 0; i < 85; i++) {
      starsField.push({
        u: Math.random(),
        v: Math.random() * 0.68,
        r: 0.8 + Math.random() * 1.6,
        twinkle: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.5
      });
    }

    bgClouds = [];
    for (let i = 0; i < 9; i++) {
      bgClouds.push({
        x: Math.random() * width * 1.5,
        y: 45 + Math.random() * (height * 0.52),
        scale: 0.55 + Math.random() * 0.85,
        depth: 0.16 + Math.random() * 0.24,
        puffs: createCloudPuffs()
      });
    }
  }

  function createCloudPuffs() {
    const count = 3 + Math.floor(Math.random() * 3);
    const puffs = [];
    for (let i = 0; i < count; i++) {
      puffs.push({
        ox: (i - (count - 1) / 2) * 28 + (Math.random() * 10 - 5),
        oy: Math.abs(i - (count - 1) / 2) * 6 + (Math.random() * 6 - 3),
        r: 22 + Math.random() * 16
      });
    }
    return puffs;
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // --- Terrain Height Function ---
  function getGroundY(screenX, scrollOffset) {
    const wx = scrollOffset + screenX;
    const wave =
      Math.sin(wx * 0.0022) * 24 +
      Math.sin(wx * 0.0053 + 1.4) * 12 +
      Math.cos(wx * 0.0011) * 16;
    return height - 54 + wave * 0.55;
  }

  // --- Reset / Start Flight ---
  function resetFlight() {
    world = {
      scrollX: 0,
      distance: 0,
      score: 0,
      streak: 1,
      maxStreak: 1,
      biomeProgress: 0,
      lastBiomeIndex: -1,
      nextRingX: width * 0.85,
      nextStarGroupX: width * 0.6,
      nextThermalX: width * 1.35,
      nextHazardX: width * 1.6,
      shake: 0
    };

    plane = {
      x: Math.min(width * 0.24, 230),
      y: height * 0.42,
      pitch: 0.05,
      speed: 290,
      energy: 100,
      boostTimer: 0.5,
      invulnTimer: 0,
      bankPhase: 0,
      trail: []
    };

    rings = [];
    origamiStars = [];
    thermals = [];
    stormClouds = [];
    particles = [];
    floatingTexts = [];

    spawnInitialEntities();
    updateHUD();
  }

  function spawnInitialEntities() {
    while (world.nextRingX < width * 2.2) {
      spawnWindRing(world.nextRingX);
      world.nextRingX += 460 + Math.random() * 200;
    }
    while (world.nextStarGroupX < width * 2.2) {
      spawnStarArc(world.nextStarGroupX);
      world.nextStarGroupX += 420 + Math.random() * 240;
    }
  }

  // --- Spawners ---
  function spawnWindRing(worldX) {
    const minY = 95;
    const maxY = Math.max(180, height - 175);
    const y = minY + Math.random() * (maxY - minY);
    const tilt = (Math.random() - 0.5) * 0.36;
    rings.push({
      wx: worldX,
      y,
      radiusY: 44,
      radiusX: 16,
      tilt,
      passed: false,
      missed: false,
      pulse: Math.random() * Math.PI * 2
    });
  }

  function spawnStarArc(worldX) {
    const count = 3 + Math.floor(Math.random() * 3);
    const baseY = 110 + Math.random() * Math.max(140, height - 270);
    const arcHeight = (Math.random() - 0.5) * 85;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const curveOffset = Math.sin(t * Math.PI) * arcHeight;
      origamiStars.push({
        wx: worldX + i * 54,
        y: clamp(baseY - curveOffset, 75, height - 140),
        rot: i * 0.5,
        collected: false
      });
    }
  }

  function spawnThermal(worldX) {
    const w = 130 + Math.random() * 70;
    thermals.push({
      wx: worldX,
      width: w,
      seedPhase: Math.random() * 10
    });
  }

  function spawnStormCloud(worldX) {
    const minY = 85;
    const maxY = Math.max(170, height - 180);
    // Avoid overlapping closely with an unpassed wind ring
    let y = minY + Math.random() * (maxY - minY);
    for (const r of rings) {
      if (Math.abs(r.wx - worldX) < 150 && Math.abs(r.y - y) < 115) {
        y = y > height * 0.5 ? clamp(r.y - 135, minY, maxY) : clamp(r.y + 135, minY, maxY);
      }
    }

    stormClouds.push({
      wx: worldX,
      y,
      rx: 48 + Math.random() * 14,
      ry: 28 + Math.random() * 8,
      puffs: createCloudPuffs(),
      flashTimer: 1.5 + Math.random() * 3,
      flashAlpha: 0,
      hit: false
    });
  }

  // --- Particle & Floating Text Effects ---
  function emitParticles(x, y, count, color, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (40 + Math.random() * 130) * speedScale;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 3.5,
        life: 1,
        decay: 1.1 + Math.random() * 0.9,
        color
      });
    }
  }

  function addFloatingText(x, y, text, color = '#df8a19') {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1
    });
  }

  // --- Mode & State Transitions ---
  function selectMode(mode) {
    gameMode = mode;
    const isArcade = mode === 'arcade';
    modeArcadeBtn.classList.toggle('active', isArcade);
    modeArcadeBtn.setAttribute('aria-checked', String(isArcade));
    modeZenBtn.classList.toggle('active', !isArcade);
    modeZenBtn.setAttribute('aria-checked', String(!isArcade));
  }

  function startGame() {
    sound.init();
    resetFlight();
    state = 'PLAYING';
    lastTime = null;
    startOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    biomeIndicator.classList.remove('hidden');
    hudEnergyLabel.textContent = gameMode === 'zen' ? 'Zen Breeze' : 'Breeze';
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    window.focus();
  }

  function pauseGame() {
    if (state !== 'PLAYING') return;
    state = 'PAUSED';
    input.climb = false;
    input.dive = false;
    sound.setWindIntensity(false, 0);
    pauseOverlay.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'PAUSED') return;
    state = 'PLAYING';
    lastTime = null;
    pauseOverlay.classList.add('hidden');
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    window.focus();
  }

  function returnToMenu() {
    state = 'MENU';
    input.climb = false;
    input.dive = false;
    sound.setWindIntensity(false, 0);
    hud.classList.add('hidden');
    biomeIndicator.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    refreshBestUI();
    resetFlight();
  }

  function triggerGameOver(title, reason) {
    state = 'GAMEOVER';
    input.climb = false;
    input.dive = false;
    sound.setWindIntensity(false, 0);

    const finalDist = Math.floor(world.distance);
    const finalScore = Math.floor(world.score);

    let isNewBest = false;
    if (finalDist > stats.bestDistance) {
      stats.bestDistance = finalDist;
      safeStorage.set('skybreeze_best_dist', String(finalDist));
      isNewBest = true;
    }
    if (finalScore > stats.bestScore) {
      stats.bestScore = finalScore;
      safeStorage.set('skybreeze_best_score', String(finalScore));
      isNewBest = true;
    }

    gameoverTitle.textContent = title;
    gameoverReason.textContent = reason;
    endDistance.textContent = `${finalDist} m`;
    endScore.textContent = finalScore.toLocaleString();
    endStreak.textContent = `x${world.maxStreak}`;
    newBestBadge.classList.toggle('hidden', !isNewBest);

    hud.classList.add('hidden');
    biomeIndicator.classList.add('hidden');
    gameoverOverlay.classList.remove('hidden');
  }

  // --- Update Simulation ---
  function update(dt) {
    if (state === 'MENU') {
      updateMenuDemo(dt);
      return;
    }
    if (state !== 'PLAYING') return;

    // Difficulty scales smoothly with distance
    const difficulty = clamp(world.distance / 2800, 0, 1);
    const baseCruiseSpeed = 275 + difficulty * 95;

    // Aerodynamic pitch control
    let targetPitch = 0.16; // gentle natural glide angle
    if (input.climb) {
      targetPitch = -0.54;
    } else if (input.dive) {
      targetPitch = 0.58;
    }

    // Out of energy in Arcade mode forces a soft downward glide
    if (gameMode === 'arcade' && plane.energy <= 0) {
      targetPitch = Math.max(targetPitch, 0.28);
    }

    // Soft sky ceiling cushion
    if (plane.y < 68 && targetPitch < 0) {
      targetPitch *= clamp((plane.y - 28) / 40, 0, 1);
    }

    plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-7.2 * dt));
    plane.bankPhase += dt * (2.5 + plane.speed * 0.006);

    // Speed dynamics: diving accelerates, climbing trades speed for lift
    if (plane.boostTimer > 0) {
      plane.boostTimer -= dt;
      plane.speed = lerp(plane.speed, baseCruiseSpeed + 165, 1 - Math.exp(-6 * dt));
    } else {
      const pitchAccel = Math.sin(plane.pitch) * 230;
      plane.speed += pitchAccel * dt;
      // Gently relax toward cruise speed when near level flight
      const targetSpd = baseCruiseSpeed + Math.max(0, Math.sin(plane.pitch) * 140);
      plane.speed = lerp(plane.speed, targetSpd, 1 - Math.exp(-1.5 * dt));
    }
    plane.speed = clamp(plane.speed, 175, 560);

    // Horizontal & vertical velocities
    const vx = Math.cos(plane.pitch) * plane.speed;
    let vy = Math.sin(plane.pitch) * plane.speed;

    // Stall sink if climbing too slowly
    if (plane.speed < 205 && plane.pitch < -0.15) {
      vy += (205 - plane.speed) * 0.9;
    }

    // Check Thermal Updrafts
    let inThermal = false;
    const planeWorldX = world.scrollX + plane.x;
    for (const th of thermals) {
      if (planeWorldX >= th.wx - th.width * 0.5 && planeWorldX <= th.wx + th.width * 0.5) {
        inThermal = true;
        vy -= 145; // warm rising air!
        plane.energy = clamp(plane.energy + 22 * dt, 0, 100);
        if (Math.random() < 14 * dt) {
          particles.push({
            x: plane.x + (Math.random() - 0.5) * 44,
            y: plane.y + 15 + Math.random() * 20,
            vx: -40,
            vy: -70 - Math.random() * 50,
            size: 2.2,
            life: 0.9,
            decay: 1.3,
            color: 'rgba(255, 250, 224, 0.85)'
          });
        }
      }
    }

    // Position integration
    plane.y += vy * dt;
    plane.y = Math.max(26, plane.y);

    const targetScreenX = Math.min(width * 0.24, 230) + (plane.boostTimer > 0 ? 22 : 0);
    plane.x = lerp(plane.x, targetScreenX, 1 - Math.exp(-4 * dt));

    world.scrollX += vx * dt;
    const deltaMeters = (vx * dt) / 22;
    world.distance += deltaMeters;
    world.score += deltaMeters * (1 + (world.streak - 1) * 0.25);

    // Sky cycle progression (one full biome transition every ~420m)
    const len = BIOMES.length;
    world.biomeProgress = ((world.distance / 420) % len + len) % len;
    const currentBiomeIdx = Math.floor(world.biomeProgress) % len;
    if (currentBiomeIdx !== world.lastBiomeIndex) {
      world.lastBiomeIndex = currentBiomeIdx;
      biomeIndicator.textContent = BIOMES[currentBiomeIdx].name;
    }

    // Breeze Energy update
    if (gameMode === 'zen') {
      plane.energy = 100;
    } else {
      const drainRate = inThermal ? 0 : (input.climb ? 5.6 : 3.2);
      // Fast diving skims air & recovers a sliver of momentum
      const diveRecovery = plane.pitch > 0.38 ? 2.4 : 0;
      plane.energy = clamp(plane.energy - (drainRate - diveRecovery) * dt, 0, 100);
    }

    if (plane.invulnTimer > 0) {
      plane.invulnTimer = Math.max(0, plane.invulnTimer - dt);
    }
    if (world.shake > 0) {
      world.shake = Math.max(0, world.shake - dt * 24);
    }

    // Audio wind feedback
    const speedRatio = clamp((plane.speed - 180) / 340, 0, 1);
    sound.setWindIntensity(true, speedRatio);

    // Wingtip ribbon trail
    plane.trail.push({
      wx: world.scrollX + plane.x - Math.cos(plane.pitch) * 18,
      y: plane.y - Math.sin(plane.pitch) * 18,
      boost: plane.boostTimer > 0
    });
    if (plane.trail.length > 36) {
      plane.trail.shift();
    }

    // Procedural Spawning ahead of viewport
    const horizonX = world.scrollX + width * 1.4;
    if (world.nextRingX < horizonX) {
      spawnWindRing(world.nextRingX);
      world.nextRingX += lerp(470, 390, difficulty) + Math.random() * 170;
    }
    if (world.nextStarGroupX < horizonX) {
      spawnStarArc(world.nextStarGroupX);
      world.nextStarGroupX += 420 + Math.random() * 230;
    }
    if (world.nextThermalX < horizonX) {
      spawnThermal(world.nextThermalX);
      world.nextThermalX += 780 + Math.random() * 420;
    }
    if (world.nextHazardX < horizonX) {
      spawnStormCloud(world.nextHazardX);
      const spacing = lerp(620, 340, difficulty) + Math.random() * 220;
      world.nextHazardX += spacing;
    }

    // Update & check Wind Rings
    const currPlaneWX = world.scrollX + plane.x;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.pulse += dt * 3.5;

      if (!r.passed && Math.abs(currPlaneWX - r.wx) < 28) {
        const dy = Math.abs(plane.y - r.y);
        if (dy <= r.radiusY + 14) {
          r.passed = true;
          const isPure = dy <= 16;
          const bonus = (isPure ? 120 : 75) * world.streak;
          world.score += bonus;
          world.streak = Math.min(world.streak + 1, 12);
          world.maxStreak = Math.max(world.maxStreak, world.streak);
          plane.energy = clamp(plane.energy + (isPure ? 30 : 22), 0, 100);
          plane.boostTimer = isPure ? 1.15 : 0.85;

          sound.playChime(world.streak - 2, isPure);
          emitParticles(
            plane.x + 12,
            r.y,
            isPure ? 22 : 14,
            isPure ? '#f5b027' : '#56b4d3',
            isPure ? 1.25 : 0.95
          );
          addFloatingText(
            plane.x + 10,
            r.y - 36,
            isPure ? `Pure Gust! +${bonus}` : `Breeze +${bonus}`,
            isPure ? '#d9820b' : '#237499'
          );
        }
      }

      // Reset streak if ring was missed in Arcade mode
      if (!r.passed && !r.missed && r.wx < currPlaneWX - 55) {
        r.missed = true;
        if (gameMode === 'arcade' && world.streak > 1) {
          world.streak = 1;
        }
      }

      if (r.wx < world.scrollX - 160) {
        rings.splice(i, 1);
      }
    }

    // Update & check Origami Stars
    for (let i = origamiStars.length - 1; i >= 0; i--) {
      const st = origamiStars[i];
      st.rot += dt * 2.2;
      const sx = st.wx - world.scrollX;
      const distSq = (sx - plane.x) ** 2 + (st.y - plane.y) ** 2;
      if (!st.collected && distSq < 32 * 32) {
        st.collected = true;
        const pts = 30 * world.streak;
        world.score += pts;
        plane.energy = clamp(plane.energy + 7, 0, 100);
        sound.playStar();
        emitParticles(sx, st.y, 9, '#f4b942', 0.75);
        addFloatingText(sx, st.y - 18, `+${pts}`, '#d98a16');
      }
      if (st.collected || st.wx < world.scrollX - 100) {
        origamiStars.splice(i, 1);
      }
    }

    // Cleanup passed thermals
    for (let i = thermals.length - 1; i >= 0; i--) {
      if (thermals[i].wx + thermals[i].width < world.scrollX - 120) {
        thermals.splice(i, 1);
      }
    }

    // Update & check Storm Clouds
    for (let i = stormClouds.length - 1; i >= 0; i--) {
      const sc = stormClouds[i];
      sc.flashTimer -= dt;
      if (sc.flashTimer <= 0) {
        sc.flashAlpha = 0.85;
        sc.flashTimer = 2.2 + Math.random() * 3.5;
      }
      if (sc.flashAlpha > 0) {
        sc.flashAlpha = Math.max(0, sc.flashAlpha - dt * 2.8);
      }

      const sx = sc.wx - world.scrollX;
      const nx = (plane.x - sx) / (sc.rx * 0.86);
      const ny = (plane.y - sc.y) / (sc.ry * 0.86);

      if (!sc.hit && nx * nx + ny * ny <= 1) {
        sc.hit = true;
        if (gameMode === 'zen') {
          // Gentle mist swirl in Zen Glide
          emitParticles(plane.x, plane.y, 12, 'rgba(255,255,255,0.8)', 0.7);
        } else if (plane.invulnTimer <= 0) {
          sound.playRuffle();
          world.streak = 1;
          plane.boostTimer = 0;
          plane.speed = Math.max(195, plane.speed * 0.72);
          plane.energy -= 38;
          plane.invulnTimer = 1.25;
          world.shake = 9;
          emitParticles(plane.x, plane.y, 18, '#fcf9f2', 1.1);

          if (plane.energy <= 0) {
            plane.energy = 0;
            updateHUD();
            triggerGameOver(
              'Ruffled by the Storm',
              'A thunderhead gust folded your wings after an unforgettable flight.'
            );
            return;
          } else {
            addFloatingText(plane.x, plane.y - 28, 'Gust Ruffle!', '#d95d47');
          }
        }
      }

      if (sc.wx < world.scrollX - 160) {
        stormClouds.splice(i, 1);
      }
    }

    // Check Ground / Valley Mist contact
    const groundY = getGroundY(plane.x, world.scrollX);
    if (plane.y >= groundY - 12) {
      if (gameMode === 'zen') {
        // Buoy gently upward on the valley mist
        plane.y = groundY - 12;
        plane.pitch = -0.28;
        plane.boostTimer = 0.35;
      } else {
        plane.y = groundY - 10;
        updateHUD();
        triggerGameOver(
          'Gentle Landing',
          'Your paper plane settled softly into the meadow mist.'
        );
        return;
      }
    }

    // Update Background Clouds
    for (const c of bgClouds) {
      c.x -= vx * c.depth * dt;
      if (c.x < -180) {
        c.x = width + 160 + Math.random() * 140;
        c.y = 45 + Math.random() * (height * 0.5);
      }
    }

    // Update Particles & Floating Texts
    updateEffects(dt);
    updateHUD();
  }

  function updateMenuDemo(dt) {
    world.scrollX += 110 * dt;
    world.biomeProgress = (world.scrollX / 14000) % BIOMES.length;
    plane.x = Math.min(width * 0.25, 240);
    plane.y = height * 0.38 + Math.sin(performance.now() * 0.0018) * 22;
    plane.pitch = Math.cos(performance.now() * 0.0018) * 0.12;
    plane.bankPhase += dt * 3;

    plane.trail.push({
      wx: world.scrollX + plane.x - 16,
      y: plane.y,
      boost: false
    });
    if (plane.trail.length > 28) {
      plane.trail.shift();
    }

    for (const c of bgClouds) {
      c.x -= 110 * c.depth * dt;
      if (c.x < -180) {
        c.x = width + 160;
      }
    }
  }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= 0.95 * dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }
  }

  function updateHUD() {
    hudDistance.textContent = `${Math.floor(world.distance)} m`;
    hudScore.textContent = Math.floor(world.score).toLocaleString();

    const pct = clamp(plane.energy, 0, 100);
    hudEnergyFill.style.width = `${pct}%`;
    hudEnergyFill.classList.toggle('zen', gameMode === 'zen');
    hudEnergyFill.classList.toggle('low', gameMode === 'arcade' && pct < 28);

    if (world.streak > 1) {
      hudStreak.textContent = `x${world.streak}`;
      hudStreak.classList.add('active');
    } else {
      hudStreak.classList.remove('active');
    }
  }

  // --- Rendering ---
  function getInterpolatedBiome() {
    const len = BIOMES.length;
    const normProgress = ((world.biomeProgress % len) + len) % len;
    const idxA = Math.floor(normProgress) % len;
    const idxB = (idxA + 1) % len;
    const rawT = normProgress - Math.floor(normProgress);
    // Smoothstep blend mostly in the last 35% of each phase
    const blend = clamp((rawT - 0.62) / 0.38, 0, 1);
    const t = blend * blend * (3 - 2 * blend);

    const a = BIOMES[idxA];
    const b = BIOMES[idxB];
    return {
      skyTop: lerpRGB(a.skyTop, b.skyTop, t),
      skyBottom: lerpRGB(a.skyBottom, b.skyBottom, t),
      hillFar: lerpRGB(a.hillFar, b.hillFar, t),
      hillMid: lerpRGB(a.hillMid, b.hillMid, t),
      hillNear: lerpRGB(a.hillNear, b.hillNear, t),
      mist: lerpRGB(a.mist, b.mist, t),
      cloud: lerpRGB(a.cloud, b.cloud, t),
      starAlpha: lerp(a.starAlpha, b.starAlpha, t)
    };
  }

  function render() {
    const palette = getInterpolatedBiome();

    ctx.save();
    if (world.shake > 0) {
      const sx = (Math.random() - 0.5) * world.shake;
      const sy = (Math.random() - 0.5) * world.shake;
      ctx.translate(sx, sy);
    }

    // 1. Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, rgbStr(palette.skyTop));
    skyGrad.addColorStop(1, rgbStr(palette.skyBottom));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Twinkling Stars (dusk / night / dawn)
    if (palette.starAlpha > 0.01) {
      const nowSec = performance.now() * 0.001;
      for (const s of starsField) {
        const flicker = 0.55 + 0.45 * Math.sin(nowSec * s.speed + s.twinkle);
        ctx.fillStyle = `rgba(255, 252, 240, ${palette.starAlpha * flicker})`;
        ctx.beginPath();
        ctx.arc(s.u * width, s.v * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Sun & Crescent Moon Cycle
    drawCelestialBodies(palette.starAlpha);

    // 4. Distant Ambient Clouds
    for (const c of bgClouds) {
      drawSoftCloud(c.x, c.y, c.scale, c.puffs, rgbStr(palette.cloud, 0.55));
    }

    // 5. Layered Parallax Hills
    drawHillLayer(0.14, height - 155, 48, 0.0016, rgbStr(palette.hillFar));
    drawHillLayer(0.28, height - 110, 38, 0.0024, rgbStr(palette.hillMid));

    // 6. Thermal Updraft Ribbons
    drawThermals();

    // 7. Origami Collectible Stars
    drawOrigamiStars();

    // 8. Back half of Golden Wind Rings (2.5D depth behind plane)
    for (const r of rings) {
      drawWindRingHalf(r, true);
    }

    // 9. Wingtip Wind Ribbon & Paper Plane
    drawRibbonTrail();
    drawPaperPlane();

    // 10. Front half of Golden Wind Rings (2.5D depth in front of plane)
    for (const r of rings) {
      drawWindRingHalf(r, false);
    }

    // 11. Storm / Mist Clouds
    drawStormClouds();

    // 12. Foreground Rolling Valley & Meadow Mist
    drawForegroundGround(palette);

    // 13. Particles & Callout Texts
    drawEffects();

    ctx.restore();
  }

  function drawCelestialBodies(nightRatio) {
    const cycleAngle = (world.biomeProgress / BIOMES.length) * Math.PI * 2;
    const sunX = width * 0.72 + Math.cos(cycleAngle) * (width * 0.16);
    const sunY = height * 0.24 + Math.sin(cycleAngle - 0.6) * (height * 0.22);

    // Sun glow
    const sunAlpha = clamp(1 - nightRatio * 1.25, 0, 1);
    if (sunAlpha > 0.02) {
      const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 120);
      halo.addColorStop(0, `rgba(255, 246, 214, ${0.85 * sunAlpha})`);
      halo.addColorStop(0.35, `rgba(255, 226, 168, ${0.32 * sunAlpha})`);
      halo.addColorStop(1, 'rgba(255, 226, 168, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 250, 232, ${0.95 * sunAlpha})`;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent Moon
    if (nightRatio > 0.2) {
      const moonAlpha = clamp((nightRatio - 0.2) / 0.6, 0, 1);
      const moonX = width * 0.76;
      const moonY = height * 0.2;

      const mHalo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 85);
      mHalo.addColorStop(0, `rgba(225, 240, 255, ${0.35 * moonAlpha})`);
      mHalo.addColorStop(1, 'rgba(225, 240, 255, 0)');
      ctx.fillStyle = mHalo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 85, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(moonX, moonY, 22, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(246, 250, 255, ${0.94 * moonAlpha})`;
      ctx.fill();

      const palette = getInterpolatedBiome();
      const skyMix = lerpRGB(palette.skyTop, palette.skyBottom, 0.2);
      ctx.fillStyle = rgbStr(skyMix, moonAlpha);
      ctx.beginPath();
      ctx.arc(moonX + 8, moonY - 5, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSoftCloud(x, y, scale, puffs, fillStyle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    for (const p of puffs) {
      ctx.moveTo(p.ox + p.r, p.oy);
      ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  function drawHillLayer(parallax, baseY, amp, freq, color) {
    const offset = world.scrollX * parallax;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    const step = 28;
    for (let x = 0; x <= width + step; x += step) {
      const wx = offset + x;
      const y =
        baseY +
        Math.sin(wx * freq) * amp +
        Math.cos(wx * freq * 0.55 + 1.2) * (amp * 0.55);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawForegroundGround(palette) {
    // Soft atmospheric valley mist just above the hills
    const mistGrad = ctx.createLinearGradient(0, height - 125, 0, height);
    mistGrad.addColorStop(0, rgbStr(palette.mist, 0));
    mistGrad.addColorStop(0.65, rgbStr(palette.mist, 0.45));
    mistGrad.addColorStop(1, rgbStr(palette.mist, 0.78));
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, height - 125, width, 125);

    ctx.fillStyle = rgbStr(palette.hillNear);
    ctx.beginPath();
    ctx.moveTo(0, height);
    const step = 20;
    for (let x = 0; x <= width + step; x += step) {
      ctx.lineTo(x, getGroundY(x, world.scrollX));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawThermals() {
    const now = performance.now() * 0.001;
    for (const th of thermals) {
      const sx = th.wx - world.scrollX;
      if (sx + th.width < -60 || sx - th.width > width + 60) continue;

      const grad = ctx.createLinearGradient(0, height, 0, 60);
      grad.addColorStop(0, 'rgba(255, 248, 220, 0.22)');
      grad.addColorStop(0.5, 'rgba(255, 250, 232, 0.13)');
      grad.addColorStop(1, 'rgba(255, 250, 232, 0)');

      ctx.fillStyle = grad;
      ctx.fillRect(sx - th.width * 0.5, 60, th.width, height - 60);

      // Rising wind ribbons inside thermal
      ctx.strokeStyle = 'rgba(255, 250, 230, 0.34)';
      ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        const rx = sx + k * (th.width * 0.26);
        const yOffset = ((now * 130 + k * 90 + th.seedPhase * 40) % (height - 120));
        const ry = height - 80 - yOffset;
        ctx.beginPath();
        ctx.moveTo(rx + Math.sin(ry * 0.03) * 8, ry + 34);
        ctx.quadraticCurveTo(rx - Math.sin(ry * 0.03) * 10, ry + 17, rx + Math.sin(ry * 0.03) * 8, ry);
        ctx.stroke();
      }
    }
  }

  function drawWindRingHalf(r, isBackHalf) {
    const sx = r.wx - world.scrollX;
    if (sx < -90 || sx > width + 90) return;

    ctx.save();
    ctx.translate(sx, r.y);
    ctx.rotate(r.tilt);

    const pulseScale = 1 + Math.sin(r.pulse) * 0.035;
    ctx.scale(pulseScale, pulseScale);

    const startAngle = isBackHalf ? Math.PI * 0.5 : -Math.PI * 0.5;
    const endAngle = isBackHalf ? Math.PI * 1.5 : Math.PI * 0.5;

    // Outer warm glow
    ctx.beginPath();
    ctx.ellipse(0, 0, r.radiusX, r.radiusY, 0, startAngle, endAngle);
    ctx.strokeStyle = r.passed
      ? 'rgba(110, 214, 172, 0.38)'
      : 'rgba(245, 176, 39, 0.34)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp golden core
    ctx.beginPath();
    ctx.ellipse(0, 0, r.radiusX, r.radiusY, 0, startAngle, endAngle);
    ctx.strokeStyle = r.passed
      ? 'rgba(130, 232, 190, 0.9)'
      : isBackHalf
        ? 'rgba(222, 152, 26, 0.85)'
        : 'rgba(255, 214, 102, 0.98)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawOrigamiStars() {
    for (const st of origamiStars) {
      const sx = st.wx - world.scrollX;
      if (sx < -40 || sx > width + 40) continue;

      ctx.save();
      ctx.translate(sx, st.y);
      ctx.rotate(st.rot);

      // Soft glow
      ctx.fillStyle = 'rgba(255, 220, 128, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();

      // 4-point origami star
      ctx.fillStyle = '#fff5d6';
      ctx.strokeStyle = '#df941e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? 10 : 4.2;
        const ang = (i * Math.PI) / 4;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawStormClouds() {
    const isZen = gameMode === 'zen';
    for (const sc of stormClouds) {
      const sx = sc.wx - world.scrollX;
      if (sx < -120 || sx > width + 120) continue;

      ctx.save();
      ctx.translate(sx, sc.y);

      if (isZen) {
        drawSoftCloud(0, 0, 1.05, sc.puffs, 'rgba(238, 246, 252, 0.62)');
      } else {
        // Subtle internal lightning glow
        if (sc.flashAlpha > 0.02) {
          const glow = ctx.createRadialGradient(0, 2, 6, 0, 2, sc.rx * 1.3);
          glow.addColorStop(0, `rgba(255, 236, 175, ${sc.flashAlpha * 0.8})`);
          glow.addColorStop(1, 'rgba(255, 236, 175, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 2, sc.rx * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Shadow base + slate thunderhead body
        drawSoftCloud(2, 5, 1.05, sc.puffs, 'rgba(34, 48, 66, 0.86)');
        drawSoftCloud(0, 0, 0.98, sc.puffs, 'rgba(62, 79, 99, 0.92)');
      }

      ctx.restore();
    }
  }

  function drawRibbonTrail() {
    if (plane.trail.length < 2) return;
    for (let i = 1; i < plane.trail.length; i++) {
      const p0 = plane.trail[i - 1];
      const p1 = plane.trail[i];
      const t = i / plane.trail.length;
      const x0 = p0.wx - world.scrollX;
      const x1 = p1.wx - world.scrollX;

      ctx.beginPath();
      ctx.moveTo(x0, p0.y);
      ctx.lineTo(x1, p1.y);
      ctx.strokeStyle = p1.boost
        ? `rgba(255, 218, 128, ${t * 0.72})`
        : `rgba(255, 252, 244, ${t * 0.52})`;
      ctx.lineWidth = t * (p1.boost ? 5.5 : 3.5);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function drawPaperPlane() {
    ctx.save();
    ctx.translate(plane.x, plane.y);
    ctx.rotate(plane.pitch);

    // Subtle flutter transparency during invulnerability
    if (plane.invulnTimer > 0) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(performance.now() * 0.03);
    }

    const wingFlex = Math.sin(plane.bankPhase) * 1.6;

    // Drop shadow softness
    ctx.shadowColor = 'rgba(15, 30, 48, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    // Far / Upper Left Wing
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-19, -13 + wingFlex);
    ctx.lineTo(-11, -2);
    ctx.closePath();
    ctx.fillStyle = '#efeadd';
    ctx.fill();

    ctx.shadowColor = 'transparent';

    // Center Keel Fold (shaded underside crease)
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-11, -2);
    ctx.lineTo(-15, 7);
    ctx.closePath();
    ctx.fillStyle = '#c8d3dc';
    ctx.fill();

    // Near / Foreground Right Wing (bright crisp ivory paper)
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-11, -2);
    ctx.lineTo(-21, 11 - wingFlex * 0.7);
    ctx.closePath();
    ctx.fillStyle = '#fffdf8';
    ctx.fill();

    // Subtle crisp paper edge stroke
    ctx.strokeStyle = 'rgba(35, 65, 92, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-19, -13 + wingFlex);
    ctx.lineTo(-11, -2);
    ctx.lineTo(-21, 11 - wingFlex * 0.7);
    ctx.closePath();
    ctx.stroke();

    // Accent stripe near wingtip
    ctx.strokeStyle = gameMode === 'zen' ? '#2f8f6b' : '#237499';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, 2.5);
    ctx.lineTo(-16, 8.2 - wingFlex * 0.5);
    ctx.stroke();

    ctx.restore();
  }

  function drawEffects() {
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of floatingTexts) {
      ctx.globalAlpha = clamp(ft.life, 0, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  // --- Main Animation Loop ---
  function loop(now) {
    requestAnimationFrame(loop);
    if (lastTime === null) {
      lastTime = now;
    }
    const dt = clamp((now - lastTime) / 1000, 0, 0.05);
    lastTime = now;

    update(dt);
    render();
  }

  // --- Controls & Event Listeners ---
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (state === 'PLAYING') {
        e.preventDefault();
        input.climb = true;
      } else if (state === 'MENU' && e.code === 'Space') {
        e.preventDefault();
        startGame();
      } else if (state === 'GAMEOVER' && e.code === 'Space') {
        e.preventDefault();
        startGame();
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (state === 'PLAYING') {
        e.preventDefault();
        input.dive = true;
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'PLAYING') pauseGame();
      else if (state === 'PAUSED') resumeGame();
    } else if (e.code === 'KeyM') {
      sound.toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      input.climb = false;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      input.dive = false;
    }
  });

  // Pointer / Touch Controls on Canvas
  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'PLAYING') return;
    e.preventDefault();
    sound.init();
    input.climb = true;
  });

  window.addEventListener('pointerup', () => {
    input.climb = false;
  });

  window.addEventListener('pointercancel', () => {
    input.climb = false;
  });

  window.addEventListener('blur', () => {
    input.climb = false;
    input.dive = false;
    if (state === 'PLAYING') {
      pauseGame();
    }
  });

  // UI Buttons
  modeArcadeBtn.addEventListener('click', () => selectMode('arcade'));
  modeZenBtn.addEventListener('click', () => selectMode('zen'));
  btnLaunch.addEventListener('click', startGame);
  btnPause.addEventListener('click', pauseGame);
  btnMute.addEventListener('click', () => {
    sound.init();
    sound.toggleMute();
  });
  btnResume.addEventListener('click', resumeGame);
  btnRestartPause.addEventListener('click', startGame);
  btnMenuPause.addEventListener('click', returnToMenu);
  btnRetry.addEventListener('click', startGame);
  btnMenuEnd.addEventListener('click', returnToMenu);

  // Boot
  resetFlight();
  requestAnimationFrame(loop);
})();
