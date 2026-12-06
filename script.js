(() => {
  "use strict";

  const WIDTH = 1280;
  const HEIGHT = 720;
  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const statusLine = document.querySelector("#status-line");
  const restartButton = document.querySelector("#restart");
  const levelSelect = document.querySelector("#level-select");
  const levelSelectToggle = document.querySelector("#level-select-toggle");
  const PROGRESS_KEY = "chronicle-theodolite-progress-v1";
  const state = {
    level: 1,
    activationCount: 0,
    gameState: "playing",
    inkOpacity: 1,
    gearRotation: 0
  };
  const theodolites = [
    { x: 300, y: 475, angle: -0.24, isLocked: false, active: false, radius: 34 }
  ];
  const astrolabes = [
    { x: 930, y: 475, radius: 38, active: true }
  ];
  const tokens = [
    { x: 132, y: 487, radius: 12, vx: 72, vy: 0, state: "walking" }
  ];
  const platforms = [
    { x: 80, y: 500, width: 310, height: 150 },
    { x: 930, y: 500, width: 280, height: 150 }
  ];
  const conveyors = [
    { x: 270, y: 494, width: 145, height: 12, dir: 1, speed: 42 },
    { x: 985, y: 494, width: 125, height: 12, dir: -1, speed: 28 }
  ];
  const marginalia = [
    { x: 635, y: 474, radius: 32, kind: "blot" },
    { x: 760, y: 412, radius: 24, kind: "blot" }
  ];
  const inkPlatforms = [
    { x: 570, y: 498, width: 170, height: 11 }
  ];
  const prisms = [];
  const doodles = [];
  const inkwells = [];
  const shutters = [];
  const palimpsest = [];
  const callouts = [];
  const particles = [];
  let draggedTheodolite = null;
  let pointerDown = null;
  let dragMoved = false;
  let transitionTimer = 0;
  let activeTheodolite = null;
  let shakeRemaining = 0;
  let shakeStrength = 0;
  let lastDustSpawn = 0;
  const folioTitles = ["The Split Vellum", "Margin Ink", "Twin Scopes", "Roaming Marginalia", "Cross-Chasm Viaducts", "Clockwork Escapement", "Fading Palimpsest", "Intersecting Beams", "Synchronized Conveyors", "Grand Colophon"];
  let fieldTitle = folioTitles[0];
  const progress = loadProgress();

  const grain = document.createElement("canvas");
  grain.width = 256;
  grain.height = 256;
  const grainCtx = grain.getContext("2d");
  const grainImage = grainCtx.createImageData(grain.width, grain.height);
  for (let i = 0; i < grainImage.data.length; i += 4) {
    const shade = 105 + Math.random() * 110;
    grainImage.data[i] = shade;
    grainImage.data[i + 1] = shade * 0.88;
    grainImage.data[i + 2] = shade * 0.67;
    grainImage.data[i + 3] = 24;
  }
  grainCtx.putImageData(grainImage, 0, 0);

  function drawPaper() {
    ctx.fillStyle = "#F4EBD0";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.globalAlpha = 0.23;
    ctx.fillStyle = ctx.createPattern(grain, "repeat");
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();

    ctx.strokeStyle = "rgba(44,30,22,.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 24, WIDTH - 52, HEIGHT - 48);
    ctx.strokeStyle = "rgba(44,30,22,.12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(34, 32, WIDTH - 68, HEIGHT - 64);
  }

  function emitParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 16 + Math.random() * 52;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .45 + Math.random() * .35,
        duration: .8,
        size: 1.5 + Math.random() * 2.5,
        color
      });
    }
    if (particles.length > 180) particles.splice(0, particles.length - 180);
  }

  function updateParticles(delta) {
    for (const particle of particles) {
      particle.life -= delta;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.vy += 36 * delta;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
  }

  function drawParticles() {
    for (const particle of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, particle.life / particle.duration);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawInkwells(time) {
    for (const well of inkwells) {
      ctx.save();
      ctx.translate(well.x, well.y);
      ctx.globalAlpha = well.picked ? .28 : .78 + Math.sin(time / 180) * .18;
      ctx.strokeStyle = "#8b6a2a";
      ctx.fillStyle = "rgba(57,37,30,.82)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -14);
      ctx.lineTo(12, -14);
      ctx.lineTo(8, 12);
      ctx.quadraticCurveTo(0, 20, -8, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#D4AF37";
      ctx.beginPath();
      ctx.arc(0, -2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function updateInkwells(delta) {
    for (const well of inkwells) {
      if (well.picked) continue;
      well.cooldown = Math.max(0, well.cooldown - delta);
      if (well.cooldown > 0) continue;
      const beamAligned = theodolites.some((instrument) => {
        const beam = raycast(instrument);
        return Boolean(instrument.active && beam.bridge &&
          pointSegmentDistance(well.x, well.y, beam.bridge) <= well.radius);
      });
      const tokenReached = tokens.some((token) =>
        token.state !== "waiting" && token.state !== "lost" &&
        Math.hypot(token.x - well.x, token.y - well.y) <= token.radius + well.radius
      );
      if (beamAligned || tokenReached) {
        state.inkOpacity = Math.min(1, state.inkOpacity + .22);
        well.picked = true;
        addCallout("INK REFILLED", well.x, well.y - 20, "#39251e");
      }
    }
  }

  function drawDoodles(time) {
    for (const doodle of doodles) {
      ctx.save();
      ctx.globalAlpha = .42 + state.inkOpacity * .58;
      ctx.translate(doodle.x, doodleY(doodle) + Math.sin(time / 120 + doodle.phase) * 2);
      if (doodle.pause > 0) {
        ctx.strokeStyle = "rgba(212,175,55,.8)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -20, 27 + Math.sin(time / 110) * 2, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      if (doodle.kind === "snail") {
        ctx.strokeStyle = "#39251e";
        ctx.fillStyle = "#76513a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 8, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-16, 8);
        ctx.lineTo(17, 8);
        ctx.moveTo(12, -3);
        ctx.lineTo(16, -14);
        ctx.moveTo(19, -3);
        ctx.lineTo(22, -13);
        ctx.stroke();
        ctx.fillStyle = "#2c1e16";
        ctx.beginPath();
        ctx.arc(16, -14, 2, 0, Math.PI * 2);
        ctx.arc(22, -13, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = "#39251e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.lineTo(14, 0);
        ctx.lineTo(24, -9);
        ctx.lineTo(18, -16);
        ctx.moveTo(-8, -1);
        ctx.lineTo(-14, -12);
        ctx.lineTo(-2, -8);
        ctx.lineTo(2, -16);
        ctx.lineTo(7, -3);
        ctx.moveTo(-12, 1);
        ctx.lineTo(-18, 8);
        ctx.moveTo(8, 1);
        ctx.lineTo(4, 9);
        ctx.stroke();
        ctx.fillStyle = "#39251e";
        ctx.beginPath();
        ctx.arc(19, -13, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawCallouts(time) {
    for (const popup of callouts) {
      const progress = 1 - popup.life / popup.duration;
      ctx.save();
      ctx.globalAlpha = Math.min(1, popup.life * 1.5);
      ctx.fillStyle = popup.color;
      ctx.font = "bold 15px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(popup.text, popup.x, popup.y - progress * 28);
      ctx.restore();
    }
  }

  function addCallout(text, x, y, color) {
    callouts.push({ text, x, y, color, life: 1.25, duration: 1.25 });
  }

  function updateDoodles(delta) {
    for (const doodle of doodles) {
      if (doodle.pause > 0) {
        doodle.pause = Math.max(0, doodle.pause - delta);
        continue;
      }
      doodle.x += doodle.direction * doodle.speed * (.55 + state.inkOpacity * .45) * delta;
      if (doodle.x <= doodle.left || doodle.x >= doodle.right) {
        doodle.x = Math.max(doodle.left, Math.min(doodle.right, doodle.x));
        doodle.direction *= -1;
        doodle.pause = 1.2;
      }
    }
  }

  function updateEffects(delta) {
    shakeRemaining = Math.max(0, shakeRemaining - delta);
    for (const popup of callouts) popup.life -= delta;
    for (let i = callouts.length - 1; i >= 0; i--) {
      if (callouts[i].life <= 0) callouts.splice(i, 1);
    }
  }

  function doodleY(doodle) {
    return doodle.y + (doodle.pause > 0 ? 38 : 0);
  }

  function drawMovePreview() {
    if (!activeTheodolite) return;
    const moveNumber = state.activationCount + 1;
    const warning = moveNumber === 3;
    ctx.save();
    ctx.strokeStyle = warning ? "rgba(151,65,41,.9)" : "rgba(212,175,55,.9)";
    ctx.lineWidth = warning ? 3 : 2;
    ctx.setLineDash(warning ? [3, 4] : []);
    ctx.beginPath();
    ctx.arc(activeTheodolite.x, activeTheodolite.y, warning ? 54 : 49, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = warning ? "#974129" : "#6e5126";
    ctx.font = "11px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(warning ? "REVERSAL NEXT" : `MOVE ${moveNumber}`, activeTheodolite.x, activeTheodolite.y - 61);
    ctx.restore();
  }

  function drawPrism(prism) {
    ctx.save();
    ctx.translate(prism.x, prism.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "rgba(29,78,137,.24)";
    ctx.strokeStyle = "#1D4E89";
    ctx.lineWidth = 3;
    ctx.fillRect(-13, -13, 26, 26);
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.strokeStyle = "#1D4E89";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(prism.x - 18, prism.y);
    ctx.lineTo(prism.x + 18, prism.y);
    ctx.stroke();
  }

  function drawBanner() {
    if (state.gameState !== "transition" && state.gameState !== "won" && state.gameState !== "failed") return;
    ctx.fillStyle = "rgba(44,30,22,.42)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#F4EBD0";
    ctx.fillRect(350, 280, 580, 150);
    ctx.strokeStyle = "#8b6a2a";
    ctx.lineWidth = 2;
    ctx.strokeRect(362, 292, 556, 126);
    ctx.fillStyle = "#2C1E16";
    ctx.textAlign = "center";
    ctx.font = "600 30px 'Playfair Display', Georgia, serif";
    const heading = state.gameState === "transition" ? "A new folio turns" :
      state.gameState === "won" ? (state.level === 10 ? "Chronicle Complete" : "The chronicle is complete") :
      "The ink has swallowed the mark";
    ctx.fillText(heading, WIDTH / 2, 345);
    ctx.font = "14px 'DM Mono', monospace";
    const detail = state.gameState === "failed" ? "Press R to try this folio again" :
      state.gameState === "won" && state.level === 10 ?
        `${tokens.length} scribes delivered · Press R to replay the final folio` :
        `Folio ${state.level} · ${fieldTitle}`;
    ctx.fillText(detail, WIDTH / 2, 380);
    ctx.textAlign = "left";
  }

  function loadProgress() {
    try {
      const saved = window.localStorage.getItem(PROGRESS_KEY);
      if (!saved) return { highestUnlocked: 1, clearedLevels: [] };
      const parsed = JSON.parse(saved);
      if (!parsed || !Number.isInteger(parsed.highestUnlocked) || !Array.isArray(parsed.clearedLevels)) {
        throw new Error("Saved folio progress has an invalid shape.");
      }
      return {
        highestUnlocked: Math.max(1, Math.min(10, parsed.highestUnlocked)),
        clearedLevels: parsed.clearedLevels.filter((level) => Number.isInteger(level) && level >= 1 && level <= 10)
      };
    } catch (error) {
      console.error("Could not load Chronicle Theodolite progress.", error);
      return { highestUnlocked: 1, clearedLevels: [] };
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (error) {
      console.error("Could not save Chronicle Theodolite progress.", error);
    }
  }

  function renderLevelSelector() {
    levelSelect.replaceChildren();
    for (let level = 1; level <= 10; level++) {
      const button = document.createElement("button");
      const number = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][level - 1];
      const cleared = progress.clearedLevels.includes(level);
      button.type = "button";
      button.disabled = level > progress.highestUnlocked;
      button.textContent = `Folio ${number}${cleared ? " · CLEARED" : ""}`;
      button.setAttribute("aria-label", `${folioTitles[level - 1]}${cleared ? ", cleared" : ""}`);
      if (level === state.level) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => {
        loadLevel(level);
        levelSelect.hidden = true;
        levelSelectToggle.setAttribute("aria-expanded", "false");
      });
      levelSelect.append(button);
    }
  }

  function recordLevelClear() {
    if (!progress.clearedLevels.includes(state.level)) progress.clearedLevels.push(state.level);
    progress.highestUnlocked = Math.max(progress.highestUnlocked, Math.min(10, state.level + 1));
    saveProgress();
    renderLevelSelector();
  }

  function loadLevel(levelIndex) {
    window.clearTimeout(transitionTimer);
    draggedTheodolite = null;
    pointerDown = null;
    dragMoved = false;
    callouts.splice(0, callouts.length);
    particles.splice(0, particles.length);
    lastDustSpawn = 0;
    shakeRemaining = 0;
    shakeStrength = 0;
    const level = Math.max(1, Math.min(10, levelIndex));
    const layout = {
      instruments: [{ x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 }],
      seals: [{ x: 930, y: 475, radius: 38, active: true }],
      tokens: [{ x: 132, y: 487, radius: 12, vx: level === 3 ? 64 : 72, vy: 0, baseSpeed: level === 3 ? 64 : 72, stun: 0, spawnDelay: 3, state: "waiting" }],
      platforms: [{ x: 80, y: 500, width: 310, height: 150 }, { x: 930, y: 500, width: 280, height: 150 }],
      belts: [{ x: 270, y: 494, width: 145, height: 12, dir: 1, speed: 42 }, { x: 985, y: 494, width: 125, height: 12, dir: -1, speed: 28 }],
      marks: level === 2 ? [{ x: 635, y: 474, radius: 32, kind: "blot" }, { x: 760, y: 412, radius: 24, kind: "blot" }] : [],
      inkBridges: level === 2 ? [{ x: 570, y: 498, width: 360, height: 11 }] : []
    };
    layout.prisms = [];
    layout.shutters = [];
    layout.ghostStrokes = [];
    if (level === 3) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 680, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 620, y: 475, radius: 34, active: true, kind: "relay" },
        { x: 930, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [{ x: 620, y: 475, radius: 34, reflectAngle: 0, outputLength: 60 }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 620, y: 500, width: 115, height: 150 },
        { x: 930, y: 500, width: 280, height: 150 }
      ];
      layout.belts = [{ x: 270, y: 494, width: 145, height: 12, dir: 1, speed: 26 }];
      layout.inkBridges = [];
    }
    if (level > 3) {
      layout.marks = level === 4 ? [{ x: 790, y: 410, radius: 22, kind: "vine" }] : [];
      layout.inkBridges = [];
    }
    if (level === 5) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 680, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 620, y: 475, radius: 34, active: true, kind: "relay" },
        { x: 1040, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [{ x: 620, y: 475, radius: 34, reflectAngle: 0, outputLength: 60 }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 620, y: 500, width: 115, height: 150 },
        { x: 1040, y: 500, width: 170, height: 150 }
      ];
      layout.belts = [
        { x: 270, y: 494, width: 145, height: 12, dir: 1, speed: 28 },
        { x: 620, y: 494, width: 115, height: 12, dir: -1, speed: 20 }
      ];
      layout.marks = [{ x: 965, y: 475, radius: 25, kind: "blot" }];
      layout.inkBridges = [{ x: 800, y: 498, width: 240, height: 11 }];
      layout.inkwells = [{ x: 725, y: 460, radius: 20, cooldown: 0, picked: false }];
      layout.tokens = [
        { x: 132, y: 487, radius: 12, vx: 72, vy: 0, baseSpeed: 72, spawnDelay: 3, state: "waiting" },
        { x: 132, y: 487, radius: 12, vx: 72, vy: 0, baseSpeed: 72, spawnDelay: 5.4, state: "waiting" },
        { x: 132, y: 487, radius: 12, vx: 72, vy: 0, baseSpeed: 72, spawnDelay: 7.8, state: "waiting" }
      ];
    }
    if (level === 9) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 790, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 650, y: 475, radius: 34, active: true, kind: "relay" },
        { x: 1110, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [{ x: 650, y: 475, radius: 34, reflectAngle: 0, outputLength: 106 }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 650, y: 500, width: 140, height: 150 },
        { x: 1065, y: 500, width: 145, height: 150 }
      ];
      layout.belts = [
        { x: 315, y: 494, width: 120, height: 12, dir: 1, speed: 26 },
        { x: 820, y: 494, width: 120, height: 12, dir: -1, speed: 26 }
      ];
      layout.inkBridges = [{ x: 790, y: 498, width: 285, height: 11 }];
      layout.marks = [
        { x: 525, y: 410, radius: 28, baseRadius: 28, kind: "blot" },
        { x: 930, y: 450, radius: 24, baseRadius: 24, kind: "blot" }
      ];
      layout.tokens = [{ x: 132, y: 487, radius: 12, vx: 68, vy: 0, baseSpeed: 68, stun: 0, spawnDelay: 2, state: "waiting" }];
    }
    if (level === 10) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 640, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 },
        { x: 900, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 550, y: 475, radius: 32, active: true, kind: "relay" },
        { x: 850, y: 475, radius: 32, active: true, kind: "relay" },
        { x: 1110, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [
        { x: 550, y: 475, radius: 32, reflectAngle: 0, outputLength: 58 },
        { x: 850, y: 475, radius: 32, reflectAngle: 0, outputLength: 58 }
      ];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 550, y: 500, width: 115, height: 150 },
        { x: 850, y: 500, width: 115, height: 150 },
        { x: 1080, y: 500, width: 130, height: 150 }
      ];
      layout.belts = [
        { x: 315, y: 494, width: 105, height: 12, dir: 1, speed: 24 },
        { x: 660, y: 494, width: 100, height: 12, dir: -1, speed: 20 },
        { x: 965, y: 494, width: 100, height: 12, dir: 1, speed: 22 }
      ];
      layout.marks = [
        { x: 755, y: 440, radius: 22, kind: "blot" },
        { x: 1015, y: 452, radius: 24, kind: "blot" }
      ];
      layout.inkBridges = [
        { x: 760, y: 498, width: 90, height: 11 },
        { x: 965, y: 498, width: 115, height: 11 }
      ];
      layout.tokens = [
        { x: 132, y: 487, radius: 12, vx: 66, vy: 0, baseSpeed: 66, stun: 0, spawnDelay: 1.5, state: "waiting" },
        { x: 132, y: 487, radius: 12, vx: 66, vy: 0, baseSpeed: 66, stun: 0, spawnDelay: 4.5, state: "waiting" }
      ];
      layout.inkwells = [{ x: 840, y: 455, radius: 20, cooldown: 0, picked: false }];
      layout.doodles = [
        { x: 710, y: 485, radius: 22, left: 680, right: 750, speed: 24, direction: 1, pause: 0, phase: 1, kind: "snail" },
        { x: 1005, y: 420, radius: 22, left: 970, right: 1055, speed: 23, direction: -1, pause: .4, phase: 3, kind: "dragon" }
      ];
    }
    if (level === 8) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 625, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 },
        { x: 885, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 600, y: 475, radius: 34, active: true, kind: "relay" },
        { x: 1110, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [{ x: 600, y: 475, radius: 34, reflectAngle: 0, outputLength: 25 }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 600, y: 500, width: 125, height: 150 },
        { x: 1065, y: 500, width: 145, height: 150 }
      ];
      layout.belts = [
        { x: 315, y: 494, width: 115, height: 12, dir: 1, speed: 20 },
        { x: 785, y: 494, width: 105, height: 12, dir: -1, speed: 18 }
      ];
      layout.tokens = [{ x: 132, y: 487, radius: 12, vx: 68, vy: 0, baseSpeed: 68, stun: 0, spawnDelay: 2.4, state: "waiting" }];
    }
    if (level === 6) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 },
        { x: 790, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, requiresRelay: true, radius: 34 }
      ];
      layout.seals = [
        { x: 650, y: 475, radius: 34, active: true, kind: "relay" },
        { x: 1110, y: 475, radius: 38, active: true, kind: "target" }
      ];
      layout.prisms = [{ x: 650, y: 475, radius: 34, reflectAngle: 0, outputLength: 106 }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 650, y: 500, width: 140, height: 150 },
        { x: 1065, y: 500, width: 145, height: 150 }
      ];
      layout.belts = [
        { x: 315, y: 494, width: 115, height: 12, dir: 1, speed: 24 },
        { x: 900, y: 494, width: 105, height: 12, dir: -1, speed: 18 }
      ];
      layout.tokens = [{ x: 132, y: 487, radius: 12, vx: 70, vy: 0, baseSpeed: 70, stun: 0, spawnDelay: 3, state: "waiting" }];
      layout.shutters = [
        { x: 500, y: 355, width: 14, height: 175, closed: true, toggleEvery: 1 },
        { x: 975, y: 355, width: 14, height: 175, closed: false, toggleEvery: 3 }
      ];
    }
    if (level === 7) {
      layout.instruments = [
        { x: 300, y: 475, angle: -Math.PI / 12, isLocked: false, active: false, radius: 34 }
      ];
      layout.seals = [{ x: 1110, y: 475, radius: 38, active: true, kind: "target" }];
      layout.platforms = [
        { x: 80, y: 500, width: 310, height: 150 },
        { x: 760, y: 500, width: 150, height: 150 },
        { x: 1065, y: 500, width: 145, height: 150 }
      ];
      layout.belts = [{ x: 315, y: 494, width: 115, height: 12, dir: 1, speed: 20 }];
      layout.marks = [{ x: 720, y: 474, radius: 26, kind: "blot" }];
      layout.inkBridges = [{ x: 560, y: 498, width: 200, height: 11 }];
      layout.tokens = [{ x: 132, y: 487, radius: 12, vx: 68, vy: 0, baseSpeed: 68, stun: 0, spawnDelay: 2, state: "waiting" }];
      layout.ghostStrokes = [
        { x1: 390, y1: 480, x2: 715, y2: 410 },
        { x1: 420, y1: 435, x2: 735, y2: 465 },
        { x1: 810, y1: 390, x2: 1060, y2: 455 }
      ];
    }
    if (level === 4) {
      layout.doodles = [
        { x: 555, y: 477, radius: 25, left: 475, right: 620, speed: 32, direction: -1, pause: 0, phase: 0, kind: "snail" },
        { x: 820, y: 420, radius: 25, left: 770, right: 890, speed: 26, direction: 1, pause: .4, phase: 2, kind: "dragon" }
      ];
    } else if (level === 8) {
      layout.doodles = [
        { x: 800, y: 500, radius: 22, left: 750, right: 850, speed: 22, direction: -1, pause: 0, phase: 1, kind: "snail" }
      ];
    } else if (!layout.doodles) {
      layout.doodles = [];
    }
    if (!layout.inkwells) layout.inkwells = [];
    state.level = level;
    state.activationCount = 0;
    state.gearRotation = 0;
    state.inkOpacity = 1;
    state.gameState = "playing";
    fieldTitle = folioTitles[level - 1];
    document.querySelector("#folio-number").textContent = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][level - 1];
    document.querySelector("#folio-subtitle").textContent = fieldTitle;
    statusLine.textContent = `Folio ${level}: align the brass and guide the scribe.`;
    theodolites.splice(0, theodolites.length, ...layout.instruments);
    astrolabes.splice(0, astrolabes.length, ...layout.seals);
    tokens.splice(0, tokens.length, ...layout.tokens);
    platforms.splice(0, platforms.length, ...layout.platforms);
    conveyors.splice(0, conveyors.length, ...layout.belts);
    marginalia.splice(0, marginalia.length, ...layout.marks);
    inkPlatforms.splice(0, inkPlatforms.length, ...layout.inkBridges);
    prisms.splice(0, prisms.length, ...layout.prisms);
    doodles.splice(0, doodles.length, ...layout.doodles);
    inkwells.splice(0, inkwells.length, ...layout.inkwells);
    shutters.splice(0, shutters.length, ...layout.shutters);
    palimpsest.splice(0, palimpsest.length, ...layout.ghostStrokes);
    activeTheodolite = theodolites[0] || null;
    renderLevelSelector();
  }

  function completeLevel() {
    if (state.gameState !== "playing") return;
    recordLevelClear();
    if (state.level === 10) {
      state.gameState = "won";
      statusLine.textContent = "Ten folios, one completed chronicle.";
      emitParticles(1110, 475, "#D4AF37", 56);
      addCallout("THE CHRONICLE IS COMPLETE", 640, 250, "#8b6a2a");
      return;
    }
    state.gameState = "transition";
    statusLine.textContent = `Folio ${state.level} complete. Turning the page…`;
    transitionTimer = window.setTimeout(() => loadLevel(state.level + 1), 1250);
  }

  function drawStage() {
    ctx.strokeStyle = "rgba(44,30,22,.55)";
    ctx.lineWidth = 2;
    for (const platform of platforms) {
      ctx.fillStyle = "rgba(120,87,46,.12)";
      ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
      ctx.beginPath();
      ctx.moveTo(platform.x, platform.y);
      ctx.lineTo(platform.x + platform.width, platform.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#8b6034";
    ctx.font = "italic 17px 'Playfair Display', Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("the known margin", 96, 535);
    ctx.fillText("colophon", 1081, 535);

    ctx.fillStyle = "rgba(44,30,22,.58)";
    ctx.font = "12px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("INK CHASM", 660, 570);
    ctx.strokeStyle = "rgba(44,30,22,.2)";
    ctx.beginPath();
    ctx.moveTo(454, 580);
    ctx.lineTo(870, 580);
    ctx.stroke();
    ctx.textAlign = "left";

    ctx.fillStyle = "#9c6f3b";
    ctx.font = "600 42px 'Playfair Display', Georgia, serif";
    ctx.fillText("¶", 112, 482);
    ctx.fillStyle = "rgba(212,175,55,.16)";
    ctx.beginPath();
    ctx.arc(1160, 480, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(1160, 480, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#8b6a2a";
    ctx.font = "19px 'Playfair Display', Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("✦", 1160, 487);
    ctx.textAlign = "left";
  }

  function drawPalimpsest() {
    if (state.level !== 7) return;
    ctx.save();
    ctx.strokeStyle = "rgba(91,67,92,.12)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 8]);
    for (const stroke of palimpsest) {
      ctx.beginPath();
      ctx.moveTo(stroke.x1, stroke.y1);
      ctx.lineTo(stroke.x2, stroke.y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawShutters() {
    for (const shutter of shutters) {
      ctx.save();
      ctx.fillStyle = shutter.closed ? "rgba(57,37,30,.88)" : "rgba(212,175,55,.2)";
      ctx.strokeStyle = shutter.closed ? "#39251e" : "#8b6a2a";
      ctx.lineWidth = 2;
      ctx.fillRect(shutter.x, shutter.y, shutter.width, shutter.height);
      ctx.strokeRect(shutter.x, shutter.y, shutter.width, shutter.height);
      const step = 18;
      for (let y = shutter.y + 8; y < shutter.y + shutter.height; y += step) {
        ctx.beginPath();
        ctx.moveTo(shutter.x + 2, y);
        ctx.lineTo(shutter.x + shutter.width - 2, y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawConveyors(time) {
    for (const belt of conveyors) {
      ctx.fillStyle = "rgba(91,67,37,.78)";
      ctx.fillRect(belt.x, belt.y, belt.width, belt.height);
      ctx.strokeStyle = "rgba(244,235,208,.72)";
      ctx.lineWidth = 2;
      const direction = belt.visualDir || belt.dir;
      const offset = (time / 30 * direction % 24 + 24) % 24;
      for (let x = belt.x + 10 - offset; x < belt.x + belt.width - 4; x += 24) {
        ctx.save();
        ctx.translate(x + 3, belt.y + 6);
        ctx.rotate((1 - direction) * Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(-4, -3);
        ctx.lineTo(4, 0);
        ctx.lineTo(-4, 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function updateConveyors(delta) {
    for (const belt of conveyors) {
      if (typeof belt.visualDir !== "number") belt.visualDir = belt.dir;
      belt.visualDir += (belt.dir - belt.visualDir) * Math.min(1, delta * 5);
    }
  }

  function drawMarginalia() {
    if (state.level < 2) return;
    ctx.save();
    ctx.globalAlpha = state.inkOpacity;
    ctx.strokeStyle = "#39251e";
    ctx.fillStyle = "rgba(57,37,30,.82)";
    ctx.lineWidth = 5;
    for (const mark of marginalia) {
      if (mark.kind === "blot") {
        ctx.beginPath();
        ctx.ellipse(mark.x, mark.y, mark.radius, mark.radius * .72, -.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(mark.x, mark.y + 48);
        ctx.bezierCurveTo(mark.x - 35, mark.y + 10, mark.x + 42, mark.y - 20, mark.x, mark.y - 54);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(mark.x + (i % 2 ? 10 : -10), mark.y + 27 - i * 22, 8, 17, i * .5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawInkPlatforms(time) {
    if (state.level < 2) return;
    for (const platform of inkPlatforms) {
      if (state.inkOpacity >= .25) {
        ctx.save();
        ctx.globalAlpha = state.inkOpacity;
        ctx.fillStyle = "#39251e";
        ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
        ctx.strokeStyle = "#211813";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(platform.x, platform.y);
        ctx.lineTo(platform.x + platform.width, platform.y);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(57,37,30,.6)";
        for (let i = 0; i < 10; i++) {
          const progress = (time / 90 + i * 19) % platform.width;
          ctx.fillRect(platform.x + progress, platform.y + (i % 3) * 4, 3, 3);
        }
      }
    }
  }

  function drawInkGauge() {
    if (state.level < 2) return;
    ctx.save();
    ctx.translate(170, 114);
    ctx.strokeStyle = "rgba(44,30,22,.55)";
    ctx.fillStyle = "rgba(244,235,208,.72)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-75, -24, 150, 48, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2c1e16";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("INK SATURATION", 0, -6);
    ctx.fillStyle = "rgba(44,30,22,.18)";
    ctx.fillRect(-53, 5, 106, 7);
    ctx.fillStyle = "#39251e";
    ctx.fillRect(-53, 5, 106 * state.inkOpacity, 7);
    if (state.level >= 7 && state.inkOpacity < .35) {
      ctx.globalAlpha = .55 + (Math.sin(performance.now() / 90) + 1) * .22;
      ctx.fillStyle = "#974129";
      ctx.font = "bold 18px 'DM Mono', monospace";
      ctx.fillText("!", 64, 10);
    }
    ctx.restore();
  }

  function drawLevelHUD() {
    if (state.level < 8) return;
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 11px 'DM Mono', monospace";
    ctx.shadowColor = "rgba(244,235,208,.95)";
    ctx.shadowBlur = 5;
    ctx.fillStyle = "#2c1e16";
    ctx.fillText(`FOLIO ${String(state.level).padStart(2, "0")} / 10`, 640, 151);
    ctx.fillStyle = "#6e5126";
    ctx.fillText(`MOVES TO REVERSAL  ${3 - state.activationCount}`, 640, 170);
    ctx.restore();
  }

  function drawMilestone() {
    if (state.level !== 5 || state.gameState !== "won") return;
    ctx.save();
    ctx.translate(1110, 180);
    ctx.fillStyle = "rgba(244,235,208,.88)";
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2C1E16";
    ctx.textAlign = "center";
    ctx.font = "bold 9px 'DM Mono', monospace";
    ctx.fillText("FOLIO V", 0, -4);
    ctx.fillText("CLEARED", 0, 10);
    ctx.restore();
  }

  function drawEscapement() {
    ctx.save();
    ctx.translate(1110, 112);
    ctx.fillStyle = "rgba(244,235,208,.7)";
    ctx.strokeStyle = "rgba(44,30,22,.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-91, -28, 182, 56, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(44,30,22,.6)";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("RULE OF THREE", 0, -9);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc((i - 1) * 28, 10, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < state.activationCount ? "#D4AF37" : "rgba(44,30,22,.15)";
      ctx.fill();
      ctx.strokeStyle = "#8b6a2a";
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(70, 0);
    ctx.rotate(state.gearRotation);
    ctx.strokeStyle = "#8b6a2a";
    ctx.fillStyle = "rgba(212,175,55,.24)";
    ctx.lineWidth = 2;
    for (let tooth = 0; tooth < 8; tooth++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -17, 6, 8);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawTitlePage() {
    drawPaper();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(44,30,22,.45)";
    ctx.font = "500 18px 'DM Mono', monospace";
    ctx.fillText(`FIELD NOTE 0${state.level}  /  ${fieldTitle.toUpperCase()}`, WIDTH / 2, 114);
    ctx.strokeStyle = "rgba(44,30,22,.28)";
    ctx.beginPath();
    ctx.moveTo(418, 134);
    ctx.lineTo(862, 134);
    ctx.stroke();
    ctx.fillStyle = "#2C1E16";
    ctx.font = "600 38px 'Playfair Display', Georgia, serif";
    ctx.fillText("A measure is a promise.", WIDTH / 2, 207);
    ctx.fillStyle = "rgba(44,30,22,.68)";
    ctx.font = "16px 'DM Mono', monospace";
    ctx.fillText("Turn the brass. Bridge the impossible.", WIDTH / 2, 245);

    ctx.strokeStyle = "rgba(44,30,22,.12)";
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.moveTo(100, 495);
    ctx.lineTo(1180, 495);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(44,30,22,.52)";
    ctx.font = "14px 'DM Mono', monospace";
    ctx.fillText("THE CHRONICLE IS OPEN", WIDTH / 2, 616);
    ctx.textAlign = "left";
  }

  function drawAstrolabe(seal, time) {
    const pulse = 1 + Math.sin(time / 430) * 0.06;
    ctx.save();
    ctx.translate(seal.x, seal.y);
    ctx.scale(pulse, pulse);
    if (state.level === 10 && state.gameState === "won" && seal.kind === "target") {
      ctx.shadowColor = "#D4AF37";
      ctx.shadowBlur = 24;
      ctx.fillStyle = "rgba(212,175,55,.24)";
      ctx.beginPath();
      ctx.arc(0, 0, seal.radius + 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = seal.kind === "relay" && state.level === 3 ? "#1D4E89" : "#D4AF37";
    ctx.lineWidth = 3;
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      ctx.arc(0, 0, seal.radius - ring * 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-seal.radius - 9, 0);
    ctx.lineTo(seal.radius + 9, 0);
    ctx.moveTo(0, -seal.radius - 9);
    ctx.lineTo(0, seal.radius + 9);
    ctx.stroke();
    ctx.fillStyle = "rgba(212,175,55,.2)";
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTheodolite(instrument) {
    const hovered = Math.hypot(pointer.x - instrument.x, pointer.y - instrument.y) < 70;
    ctx.save();
    ctx.translate(instrument.x, instrument.y);
    ctx.strokeStyle = instrument.active ? (state.level === 3 ? "#1D4E89" : "#D4AF37") : "#8a642c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, 32);
    ctx.lineTo(0, -4);
    ctx.lineTo(20, 32);
    ctx.moveTo(-27, 32);
    ctx.lineTo(27, 32);
    ctx.stroke();
    ctx.fillStyle = "#b88b43";
    ctx.beginPath();
    ctx.arc(0, -2, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5f4526";
    ctx.lineWidth = 4;
    ctx.rotate(instrument.angle);
    ctx.fillStyle = "#8d6935";
    ctx.fillRect(0, -8, 54, 16);
    ctx.fillStyle = "#2c1e16";
    ctx.fillRect(38, -4, 17, 8);
    ctx.strokeStyle = "#e3c36c";
    ctx.lineWidth = 2;
    ctx.strokeRect(4, -5, 28, 10);
    ctx.restore();
    if (instrument.isLocked) {
      ctx.strokeStyle = "rgba(212,175,55,.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(instrument.x, instrument.y, 43, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (hovered || draggedTheodolite === instrument) {
      ctx.strokeStyle = "rgba(212,175,55,.62)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(instrument.x, instrument.y, 47, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const pointer = { x: -1000, y: -1000 };

  function raycast(instrument) {
    const origin = {
      x: instrument.x + Math.cos(instrument.angle) * 55,
      y: instrument.y + Math.sin(instrument.angle) * 55
    };
    const length = 1100;
    const dx = Math.cos(instrument.angle);
    const dy = Math.sin(instrument.angle);
    let hit = null;
    for (const seal of astrolabes) {
      const vx = seal.x - origin.x;
      const vy = seal.y - origin.y;
      const along = vx * dx + vy * dy;
      const across = Math.abs(vx * dy - vy * dx);
      if (along > 0 && along < length && across <= seal.radius * 0.72 && (!hit || along < hit.distance)) {
        hit = { seal, distance: along, prism: prisms.find((node) => node.x === seal.x && node.y === seal.y) || null };
      }
    }
    let obstacle = null;
    if (state.level >= 2 && state.inkOpacity >= .25) {
      for (const mark of marginalia) {
        const vx = mark.x - origin.x;
        const vy = mark.y - origin.y;
        const along = vx * dx + vy * dy;
        const across = Math.abs(vx * dy - vy * dx);
        const radius = marginaliaRadius(mark);
        if (along > 0 && along < length && across < radius) {
          const entry = along - Math.sqrt(radius * radius - across * across);
          if (entry > 0 && (!obstacle || entry < obstacle.distance)) {
            obstacle = { x: origin.x + dx * entry, y: origin.y + dy * entry, distance: entry };
          }
        }
      }
    }
    let doodleObstacle = null;
    if (state.level >= 4) {
      for (const doodle of doodles) {
        const vx = doodle.x - origin.x;
        const vy = doodleY(doodle) - origin.y;
        const along = vx * dx + vy * dy;
        const across = Math.abs(vx * dy - vy * dx);
        if (along > 0 && along < length && across <= (doodle.radius || 18) &&
          (!doodleObstacle || along < doodleObstacle.distance)) {
          doodleObstacle = { x: origin.x + dx * along, y: origin.y + dy * along, distance: along };
        }
      }
    }
    let shutterObstacle = null;
    for (const shutter of shutters) {
      if (!shutter.closed) continue;
      const distance = rayRectEntry(origin, dx, dy, length, shutter);
      if (distance !== null && (!shutterObstacle || distance < shutterObstacle.distance)) {
        shutterObstacle = {
          x: origin.x + dx * distance,
          y: origin.y + dy * distance,
          distance
        };
      }
    }
    const inkBlocked = obstacle && (!hit || obstacle.distance < hit.distance);
    const shutterBlocked = shutterObstacle && (!hit || shutterObstacle.distance < hit.distance);
    const doodleHit = doodleObstacle && (!hit || doodleObstacle.distance < hit.distance) ? doodleObstacle : null;
    const doodleBlocked = Boolean(doodleHit);
    const blocked = Boolean(inkBlocked || shutterBlocked || doodleBlocked);
    const distance = inkBlocked ? obstacle.distance :
      shutterBlocked ? shutterObstacle.distance : doodleBlocked ? doodleHit.distance : hit ? hit.distance : length;
    let reflected = null;
    if (!blocked && hit && hit.prism && instrument.active) {
      const prism = hit.prism;
      reflected = {
        x1: prism.x + Math.cos(prism.reflectAngle) * prism.radius,
        y1: prism.y + Math.sin(prism.reflectAngle) * prism.radius,
        x2: prism.x + Math.cos(prism.reflectAngle) * (prism.radius + prism.outputLength),
        y2: prism.y + Math.sin(prism.reflectAngle) * (prism.radius + prism.outputLength)
      };
    }
    let relayFed = true;
    if (instrument.requiresRelay) {
      const source = theodolites[0];
      const sourceRay = source ? raycast(source) : null;
      relayFed = Boolean(source && source.active && sourceRay && sourceRay.hit && sourceRay.hit.seal.kind === "relay");
    }
    return {
      x1: origin.x, y1: origin.y,
      x2: origin.x + dx * distance, y2: origin.y + dy * distance,
      hit: blocked ? null : hit,
      obstacle: inkBlocked ? obstacle : null,
      shutterObstacle: shutterBlocked ? shutterObstacle : null,
      doodleHit,
      reflected,
      bridge: instrument.active && (hit || inkBlocked || shutterBlocked) && !doodleBlocked && relayFed ? {
        x1: origin.x, y1: origin.y,
        x2: origin.x + dx * distance, y2: origin.y + dy * distance
      } : null
    };
  }

  function marginaliaRadius(mark) {
    return state.level === 9 ? mark.radius : mark.radius * state.inkOpacity;
  }

  function rayRectEntry(origin, dx, dy, length, rect) {
    let near = 0;
    let far = length;
    for (const [position, direction, min, max] of [
      [origin.x, dx, rect.x, rect.x + rect.width],
      [origin.y, dy, rect.y, rect.y + rect.height]
    ]) {
      if (Math.abs(direction) < 1e-8) {
        if (position < min || position > max) return null;
        continue;
      }
      const first = (min - position) / direction;
      const second = (max - position) / direction;
      near = Math.max(near, Math.min(first, second));
      far = Math.min(far, Math.max(first, second));
      if (near > far) return null;
    }
    return near >= 0 && near <= length ? near : null;
  }

  function drawBeam(beam, active) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = active ? "rgba(212,175,55,.98)" : "rgba(212,175,55,.24)";
    ctx.shadowColor = active ? "rgba(212,175,55,.8)" : "transparent";
    ctx.shadowBlur = active ? 16 : 0;
    ctx.lineWidth = active ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawInkSmudge(impact, time) {
    ctx.save();
    ctx.globalAlpha = .55 + Math.sin(time / 95) * .12;
    ctx.fillStyle = "#39251e";
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4 + time / 700;
      const radius = 4 + (i % 3) * 3;
      ctx.beginPath();
      ctx.arc(impact.x + Math.cos(angle) * radius, impact.y + Math.sin(angle) * radius, 3 + i % 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDoodleFlare(impact, time) {
    ctx.save();
    ctx.strokeStyle = `rgba(212,175,55,${.55 + Math.sin(time / 55) * .35})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(impact.x, impact.y, 13 + Math.sin(time / 70) * 3, 0, Math.PI * 2);
    ctx.moveTo(impact.x - 20, impact.y);
    ctx.lineTo(impact.x + 20, impact.y);
    ctx.moveTo(impact.x, impact.y - 20);
    ctx.lineTo(impact.x, impact.y + 20);
    ctx.stroke();
    ctx.restore();
  }

  function circleRectCollision(token, platform) {
    const closestX = Math.max(platform.x, Math.min(token.x, platform.x + platform.width));
    const closestY = Math.max(platform.y, Math.min(token.y, platform.y + platform.height));
    return Math.hypot(token.x - closestX, token.y - closestY) <= token.radius;
  }

  function pointSegmentDistance(px, py, segment) {
    const dx = segment.x2 - segment.x1;
    const dy = segment.y2 - segment.y1;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - segment.x1) * dx + (py - segment.y1) * dy) / lengthSq));
    return Math.hypot(px - (segment.x1 + t * dx), py - (segment.y1 + t * dy));
  }

  function segmentIntersection(first, second) {
    const rX = first.x2 - first.x1;
    const rY = first.y2 - first.y1;
    const sX = second.x2 - second.x1;
    const sY = second.y2 - second.y1;
    const denominator = rX * sY - rY * sX;
    if (Math.abs(denominator) < 1e-8) return null;
    const qX = second.x1 - first.x1;
    const qY = second.y1 - first.y1;
    const alongFirst = (qX * sY - qY * sX) / denominator;
    const alongSecond = (qX * rY - qY * rX) / denominator;
    if (alongFirst < 0 || alongFirst > 1 || alongSecond < 0 || alongSecond > 1) return null;
    return { x: first.x1 + alongFirst * rX, y: first.y1 + alongFirst * rY };
  }

  function drawBeamCrossings(beams, time) {
    for (let first = 0; first < beams.length; first++) {
      for (let second = first + 1; second < beams.length; second++) {
        const crossing = segmentIntersection(beams[first], beams[second]);
        if (!crossing) continue;
        const pulse = 4 + Math.sin(time / 55) * 1.5;
        ctx.save();
        ctx.strokeStyle = "#fff0a8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(crossing.x, crossing.y, pulse, 0, Math.PI * 2);
        ctx.moveTo(crossing.x - 8, crossing.y);
        ctx.lineTo(crossing.x + 8, crossing.y);
        ctx.moveTo(crossing.x, crossing.y - 8);
        ctx.lineTo(crossing.x, crossing.y + 8);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function isAdjacent(instrument, belt) {
    const horizontalGap = Math.max(belt.x - instrument.x, instrument.x - (belt.x + belt.width), 0);
    return horizontalGap < 250 && Math.abs(instrument.y - belt.y) < 150;
  }

  function updateTokens(delta) {
    for (const token of tokens) {
      if (token.state !== "won" && token.x > 1150 && token.y > 440 && token.y < 510) {
        token.state = "won";
      }
    }
    if (tokens.length > 0 && tokens.every((token) => token.state === "won")) {
      completeLevel();
      return;
    }
    if (state.level >= 2 && state.inkOpacity > 0) {
      const fadeRate = state.level === 2 || state.level === 5 ? .1 :
        state.level === 7 ? .18 : state.level === 9 ? .035 : state.level === 10 ? .022 : .008;
      state.inkOpacity = Math.max(0, state.inkOpacity - delta * fadeRate);
    }
    if (state.level === 9) {
      for (const mark of marginalia) {
        mark.radius = mark.baseRadius * (1 + (1 - state.inkOpacity) * .45);
      }
    }
    for (const token of tokens) {
      if (token.state === "waiting") {
        token.spawnDelay -= delta;
        if (token.spawnDelay <= 0) token.state = "walking";
        continue;
      }
      if (token.state === "won") continue;
      if (token.state !== "walking" && token.state !== "falling") continue;
      token.stun = Math.max(0, (token.stun || 0) - delta);
      const previousY = token.y;
      token.vy += 560 * delta;
      token.x += token.vx * delta;
      token.y += token.vy * delta;
      token.state = "falling";
      token.support = null;
      let supported = false;
      let desiredSpeed = token.baseSpeed || 72;

      for (const platform of platforms) {
        if (circleRectCollision(token, platform) && previousY + token.radius <= platform.y + 8 && token.vy >= 0) {
          token.y = platform.y - token.radius;
          token.vy = 0;
          token.state = "walking";
          token.support = "platform";
          supported = true;
        }
      }
      for (const belt of conveyors) {
        if (token.x + token.radius >= belt.x && token.x - token.radius <= belt.x + belt.width &&
          token.y + token.radius >= belt.y && previousY + token.radius <= belt.y + 8 && token.vy >= 0) {
          token.y = belt.y - token.radius;
          token.vy = 0;
          token.state = "walking";
          token.support = "conveyor";
          supported = true;
          desiredSpeed = (token.baseSpeed || 72) + belt.dir * belt.speed;
        }
      }
      if (state.inkOpacity >= .25) {
        for (const platform of inkPlatforms) {
          if (circleRectCollision(token, platform) && previousY + token.radius <= platform.y + 8 && token.vy >= 0) {
            token.y = platform.y - token.radius;
            token.vy = 0;
            token.state = "walking";
            token.support = "ink";
            supported = true;
          }
        }
      }
      if (supported) token.vx += (desiredSpeed - token.vx) * Math.min(1, delta * 8);
      if (token.stun === 0) {
        const marginaliaHit = marginalia.find((mark) =>
          state.inkOpacity > 0 && Math.hypot(token.x - mark.x, token.y - mark.y) < token.radius + marginaliaRadius(mark)
        );
        if (marginaliaHit) {
          token.vy = -80;
          token.vx = Math.max(40, token.vx * .6);
          token.stun = 1.1;
          token.state = "falling";
          emitParticles(marginaliaHit.x, marginaliaHit.y, "#39251e", 8);
        }
        const doodle = doodles.find((creature) =>
          Math.hypot(token.x - creature.x, token.y - doodleY(creature)) < token.radius + (creature.radius || 18)
        );
        if (doodle) {
          token.vy = -80;
          token.vx = Math.max(48, token.vx * .65);
          token.stun = 1.25;
          token.state = "falling";
          emitParticles(doodle.x, doodleY(doodle), "#39251e", 8);
        }
      }

      for (const instrument of theodolites) {
        const beam = raycast(instrument);
        for (const segment of [beam.bridge, beam.reflected]) {
          if (!segment || Math.abs(segment.y2 - segment.y1) > 24) continue;
          const within = token.x >= Math.min(segment.x1, segment.x2) - token.radius &&
            token.x <= Math.max(segment.x1, segment.x2) + token.radius;
          const surfaceY = (segment.y1 + segment.y2) / 2;
          if (within && token.y >= surfaceY - token.radius - 3 &&
            token.y <= surfaceY + token.radius + 3 && token.vy >= 0) {
            token.y = surfaceY - token.radius;
            token.vy = 0;
            token.state = "walking";
            token.support = "viaduct";
            token.vx += ((token.baseSpeed || 72) - token.vx) * Math.min(1, delta * 6);
          }
        }
      }

      if (token.x > 1150 && token.y < 510 && token.y > 440) {
        token.state = "won";
        if (tokens.every((scribe) => scribe.state === "won")) completeLevel();
      } else if (token.y > 690) {
        token.state = "lost";
        state.gameState = "failed";
        statusLine.textContent = "The token sinks into the chasm. Press R to begin again.";
      }
    }
  }

  function drawToken(token, time) {
    if (token.state === "lost" || token.state === "waiting") return;
    const bob = token.state === "walking" ? Math.sin(time / 95) * 2 : 0;
    ctx.save();
    ctx.translate(token.x, token.y + bob);
    ctx.fillStyle = "rgba(44,30,22,.18)";
    ctx.beginPath();
    ctx.ellipse(2, token.radius + 3, token.radius * 1.1, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7b482b";
    ctx.beginPath();
    ctx.arc(0, 0, token.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e7c77a";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#f4ebd0";
    ctx.font = "bold 13px 'Playfair Display', Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("s", 0, 5);
    ctx.restore();
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * WIDTH / rect.width,
      y: (event.clientY - rect.top) * HEIGHT / rect.height
    };
  }

  function activateTheodolite(instrument, rotate, toggle) {
    if (rotate) instrument.angle += Math.PI / 12;
    instrument.active = toggle ? !instrument.active : true;
    activeTheodolite = instrument;
    state.activationCount++;
    state.gearRotation += Math.PI / 3;
    let shuttersChanged = false;
    for (const shutter of shutters) {
      if (shutter.toggleEvery === 1 || state.activationCount === 3) {
        shutter.closed = !shutter.closed;
        shuttersChanged = true;
      }
    }
    if (shuttersChanged) addCallout("SHUTTERS TURN", instrument.x, instrument.y - 96, "#1D4E89");
    if (state.activationCount === 3) {
      state.activationCount = 0;
      for (const belt of conveyors) {
        if (isAdjacent(instrument, belt)) belt.dir *= -1;
      }
      statusLine.textContent = "The third measure reverses the nearby conveyor.";
      shakeRemaining = .32;
      shakeStrength = 4;
      addCallout("REVERSED!", instrument.x, instrument.y - 78, "#974129");
    } else {
      statusLine.textContent = `Activation ${state.activationCount} of 3.`;
    }
    const beam = raycast(instrument);
    if (instrument.active && beam.bridge) {
      shakeRemaining = .22;
      shakeStrength = 2.5;
      addCallout("LOCKED!", beam.x2, beam.y2 - 22, "#8b6a2a");
    }
  }

  canvas.addEventListener("pointermove", (event) => {
    Object.assign(pointer, pointerPosition(event));
    if (draggedTheodolite) {
      if (pointerDown && Math.hypot(pointer.x - pointerDown.x, pointer.y - pointerDown.y) > 5) dragMoved = true;
      draggedTheodolite.angle = Math.atan2(pointer.y - draggedTheodolite.y, pointer.x - draggedTheodolite.x);
      draggedTheodolite.isLocked = false;
    }
  });
  canvas.addEventListener("pointerdown", (event) => {
    Object.assign(pointer, pointerPosition(event));
    pointerDown = { x: pointer.x, y: pointer.y };
    dragMoved = false;
    draggedTheodolite = [...theodolites].reverse().find((instrument) =>
      Math.hypot(pointer.x - instrument.x, pointer.y - instrument.y) < 60
    ) || null;
    if (draggedTheodolite) activeTheodolite = draggedTheodolite;
    if (draggedTheodolite) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (draggedTheodolite) {
      const instrument = draggedTheodolite;
      if (dragMoved) activateTheodolite(instrument, false, false);
      draggedTheodolite = null;
      canvas.releasePointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener("click", (event) => {
    if (dragMoved) return;
    const point = pointerPosition(event);
    const instrument = [...theodolites].reverse().find((item) =>
      Math.hypot(point.x - item.x, point.y - item.y) < 60
    );
    if (instrument) activateTheodolite(instrument, true, true);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "r") {
      loadLevel(state.level);
      return;
    }
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && theodolites.length > 0) {
      event.preventDefault();
      activeTheodolite = activeTheodolite || theodolites[0];
      activeTheodolite.angle += event.key === "ArrowLeft" ? -Math.PI / 180 : Math.PI / 180;
      activeTheodolite.isLocked = false;
      statusLine.textContent = "Fine aim adjusted by one degree.";
    }
  });
  restartButton.addEventListener("click", () => loadLevel(state.level));
  levelSelectToggle.addEventListener("click", () => {
    levelSelect.hidden = !levelSelect.hidden;
    levelSelectToggle.setAttribute("aria-expanded", String(!levelSelect.hidden));
  });

  let lastFrame = 0;
  function render(now = 0) {
    const delta = Math.min((now - lastFrame) / 1000 || 0, 0.04);
    lastFrame = now;
    updateEffects(delta);
    updateParticles(delta);
    if (state.gameState === "playing") {
      updateTokens(delta);
      updateDoodles(delta);
      updateInkwells(delta);
    }
    updateConveyors(delta);
    drawTitlePage();
    drawPalimpsest();
    ctx.save();
    if (shakeRemaining > 0) {
      ctx.translate(Math.sin(now * .11) * shakeStrength, Math.cos(now * .14) * shakeStrength);
    }
    drawStage();
    drawShutters();
    const time = performance.now();
    drawConveyors(time);
    drawMarginalia();
    drawInkPlatforms(time);
    drawDoodles(time);
    drawInkwells(time);
    const activeBeams = [];
    theodolites.forEach((instrument) => {
      const beam = raycast(instrument);
      if (instrument.active && beam.bridge && beam.hit && !beam.obstacle && !beam.shutterObstacle && !beam.doodleHit) {
        instrument.isLocked = true;
      } else if (instrument.active && (!beam.bridge || beam.obstacle || beam.shutterObstacle || beam.doodleHit)) {
        instrument.isLocked = false;
      }
      drawBeam(beam, Boolean(beam.bridge || (instrument.active && (beam.obstacle || beam.doodleHit))));
      if (beam.bridge && time - lastDustSpawn > 70) {
        const distance = Math.random();
        emitParticles(
          beam.bridge.x1 + (beam.bridge.x2 - beam.bridge.x1) * distance,
          beam.bridge.y1 + (beam.bridge.y2 - beam.bridge.y1) * distance,
          "#D4AF37",
          1
        );
        lastDustSpawn = time;
      }
      if (beam.bridge) activeBeams.push(beam.bridge);
      if (beam.reflected) {
        drawBeam(beam.reflected, true);
        activeBeams.push(beam.reflected);
      }
      if (beam.obstacle) drawInkSmudge(beam.obstacle, time);
      if (beam.doodleHit) drawDoodleFlare(beam.doodleHit, time);
    });
    drawBeamCrossings(activeBeams, time);
    drawParticles();
    astrolabes.forEach((seal) => drawAstrolabe(seal, time));
    prisms.forEach(drawPrism);
    theodolites.forEach(drawTheodolite);
    drawMovePreview();
    tokens.forEach((token) => drawToken(token, time));
    drawEscapement();
    drawLevelHUD();
    drawInkGauge();
    drawMilestone();
    drawCallouts(time);
    ctx.restore();
    drawBanner();
    requestAnimationFrame(render);
  }

  loadLevel(1);
  renderLevelSelector();
  window.chronicle = {
    state, theodolites, astrolabes, tokens, conveyors, prisms, doodles, inkwells,
    isAdjacent, circleRectCollision, raycast, loadLevel
  };
  render();
})();
