// =====================================================================
// MULTIVERSE PIXEL BATTLE — Giai đoạn 1
// Bảng màu Sunset Twilight | Parallax MENU | Cài đặt Audio + Rung
// Chọn chế độ | Chọn 4 nhân vật (4 vũ trụ) + Mini-canvas Preview Skill
// =====================================================================

(() => {
  "use strict";

  // === Bảng màu chủ đạo (Sunset Twilight Pixel Palette) ===
  const PALETTE = {
    deep: "#414A6B",
    plum: "#6B4479",
    skyDark: "#593E9D",
    skyMid: "#6F409C",
    skyIndigo: "#7259C1",
    skyViolet: "#8356BB",
    pastel: "#9E74B6",
    orchid: "#AE6FB6",
    coral: "#F1848A",
    peach: "#F88D85",
    gold: "#F7D284",
    light: "#D8B4E4",
    shadow: "#27233f",
  };

  // === Kích thước logic (virtual resolution giữ pixel sắc nét) ===
  const LOGIC_W = 480;
  const LOGIC_H = 270;
  const PREVIEW_W = 320;
  const PREVIEW_H = 168;
  const GROUND_Y = 224;
  const SAVE_KEY = "multiverse_pixel_save_v1";

  // === 4 trạng thái cốt lõi theo rules.md ===
  const GAME_STATE = {
    MENU: "menu",
    PLAYING: "playing",
    PAUSED: "paused",
    GAME_OVER: "gameover",
  };

  // === Màn hình phụ khi ở MENU ===
  const MENU_VIEW = {
    HOME: "home",
    MODE: "mode",
    SELECT: "select",
    SHOP: "shop",
    SETTINGS: "settings",
  };

  // === Dữ liệu lưu trữ (localStorage) ===
  const defaultSave = {
    coins: 250,
    settings: {
      bgmVolume: 60,
      sfxVolume: 80,
      shakeEnabled: true,
    },
    unlockedChars: ["kael", "vex", "bit", "nyx"],
    unlockedArenas: ["sunset_peak"],
    equippedSkins: {},
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return structuredClone(defaultSave);
      const parsed = JSON.parse(raw);
      return {
        coins: typeof parsed.coins === "number" ? parsed.coins : defaultSave.coins,
        settings: {
          bgmVolume: clamp(parsed.settings?.bgmVolume ?? 60, 0, 100),
          sfxVolume: clamp(parsed.settings?.sfxVolume ?? 80, 0, 100),
          shakeEnabled: parsed.settings?.shakeEnabled !== false,
        },
        unlockedChars: Array.isArray(parsed.unlockedChars) ? parsed.unlockedChars : [...defaultSave.unlockedChars],
        unlockedArenas: Array.isArray(parsed.unlockedArenas) ? parsed.unlockedArenas : [...defaultSave.unlockedArenas],
        equippedSkins: parsed.equippedSkins && typeof parsed.equippedSkins === "object" ? parsed.equippedSkins : {},
      };
    } catch {
      return structuredClone(defaultSave);
    }
  }

  function persistSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }

  const saveData = loadSave();

  // === Helper toán học ===
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // === Web Audio API (SFX nhẹ không cần file ngoài) ===
  const AudioFX = {
    ctx: null,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freqStart, freqEnd, duration, type = "square", gainScale = 0.14) {
      const vol = saveData.settings.sfxVolume / 100;
      if (vol <= 0) return;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      gain.gain.setValueAtTime(vol * gainScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    },
    uiClick() {
      this.tone(520, 740, 0.07, "square", 0.09);
    },
    uiBack() {
      this.tone(420, 260, 0.08, "triangle", 0.1);
    },
    select() {
      this.tone(440, 880, 0.11, "square", 0.1);
    },
    slash() {
      this.tone(680, 180, 0.11, "sawtooth", 0.12);
    },
    beam() {
      this.tone(360, 920, 0.2, "square", 0.11);
      setTimeout(() => this.tone(860, 280, 0.16, "sawtooth", 0.09), 90);
    },
    ultimate() {
      this.tone(240, 620, 0.16, "square", 0.12);
      setTimeout(() => this.tone(720, 110, 0.34, "sawtooth", 0.16), 120);
      setTimeout(() => this.tone(180, 65, 0.28, "triangle", 0.14), 220);
    },
    jump() {
      this.tone(260, 520, 0.09, "square", 0.08);
    },
  };

  // === Dữ liệu 4 nhân vật đại diện 4 vũ trụ + ma trận pixel ===
  // Ký hiệu màu: . = trong suốt, k = viền tối, s = da/mặt sáng, a = màu chính, b = màu phụ, g = vàng, w = sáng
  const CHARACTERS = [
    {
      id: "kael",
      name: "Kael",
      universe: "Anime",
      role: "Kiếm Sĩ Hoàng Hôn",
      colors: {
        k: "#27233f",
        h: "#F1848A",
        s: "#F8D9C4",
        a: "#7259C1",
        b: "#F7D284",
        c: "#D8B4E4",
        w: "#FFFFFF",
      },
      accent: PALETTE.coral,
      speed: 148,
      jumpPower: 255,
      skills: {
        basic: {
          name: "Liên Trảm Chớp",
          desc: "Chém nhanh 2 nhịp về phía trước bằng kiếm ánh sáng tím.",
          color: PALETTE.peach,
          damage: 12,
          type: "slash",
        },
        special: {
          name: "Sóng Kiếm Tím",
          desc: "Phóng luồng kiếm khí hình trăng khuyết bay xuyên không trung.",
          color: PALETTE.skyViolet,
          damage: 20,
          type: "wave",
        },
        ultimate: {
          name: "Thiên Lôi Trảm",
          desc: "Triệu hồi 3 cột sét hoàng hôn giáng xuống tạo nổ lớn.",
          color: PALETTE.gold,
          damage: 36,
          type: "pillar",
        },
      },
      frames: {
        idle0: [
          "......hhhh......",
          ".....hkkkkh.....",
          "....hhksskhh....",
          "....h.kssk.h....",
          ".....kkbbkk.....",
          "....kbaaaabk..c.",
          "...kbaawwaabk.c.",
          "...k.kaaaak.k.c.",
          ".....kabbak..b..",
          ".....ka..ak.....",
          "....ka....ak....",
          "....kk....kk....",
        ],
        idle1: [
          "................",
          "......hhhh......",
          ".....hkkkkh.....",
          "....hhksskhh....",
          "....h.kssk.h....",
          ".....kkbbkk...c.",
          "....kbaaaabk..c.",
          "...kbaawwaabk.c.",
          "...k.kaaaak.kb..",
          ".....kabbak.....",
          "....ka....ak....",
          "....kk....kk....",
        ],
        attack: [
          "......hhhh......",
          ".....hkkkkh.....",
          "....hhksskhh....",
          "....h.kssk.h....",
          ".....kkbbkk.....",
          "....kbaaaabk....",
          "...kbaawwaabbbbb",
          "....kkaaaak.cccc",
          ".....kabbak.wwww",
          "....ka...ak.....",
          "...kk.....kk....",
          "................",
        ],
      },
    },
    {
      id: "vex",
      name: "Vex",
      universe: "Truyện tranh",
      role: "Vệ Binh Sao",
      colors: {
        k: "#27233f",
        h: "#F7D284",
        s: "#E8C5B8",
        a: "#8356BB",
        b: "#F1848A",
        c: "#D8B4E4",
        w: "#FFFFFF",
      },
      accent: PALETTE.gold,
      speed: 136,
      jumpPower: 245,
      skills: {
        basic: {
          name: "Nắm Đấm Nova",
          desc: "Cú đấm bọc năng lượng vàng rực gây đẩy lùi nhẹ.",
          color: PALETTE.gold,
          damage: 13,
          type: "punch",
        },
        special: {
          name: "Tia Phản Xạ",
          desc: "Bắn tia laser năng lượng thẳng tầm xa từ giáp ngực.",
          color: PALETTE.peach,
          damage: 21,
          type: "beam",
        },
        ultimate: {
          name: "Siêu Tân Tinh",
          desc: "Tụ năng lượng rồi giải phóng vòng nổ đa vũ trụ.",
          color: PALETTE.coral,
          damage: 38,
          type: "burst",
        },
      },
      frames: {
        idle0: [
          ".....kkkkkk.....",
          "....kaaaaaak....",
          "....kawwwwak....",
          "....kassssak....",
          "...kbbggggbbk...",
          "..kbbabbbbabbk..",
          "..k.kaaggak.k...",
          "....kbb..bbk....",
          "....ka....ak....",
          "....kb....bk....",
          "...kbb....bbk...",
          "...kk......kk...",
        ],
        idle1: [
          "................",
          ".....kkkkkk.....",
          "....kaaaaaak....",
          "....kawwwwak....",
          "....kassssak....",
          "...kbbggggbbk...",
          "..kbbabbbbabbk..",
          "..k.kaaggak.k...",
          "....kbb..bbk....",
          "....ka....ak....",
          "...kbb....bbk...",
          "...kk......kk...",
        ],
        attack: [
          ".....kkkkkk.....",
          "....kaaaaaak....",
          "....kawwwwak....",
          "....kassssak....",
          "...kbbggggbbkk..",
          "...kbabbbbabbgg.",
          "....kaaggak.gwwg",
          "....kbb..bbk.gg.",
          "...ka.....ak....",
          "...kb.....bk....",
          "..kbb.....bbk...",
          "..kk.......kk...",
        ],
      },
    },
    {
      id: "bit",
      name: "Bit",
      universe: "Game Retro",
      role: "Hiệp Sĩ 8-Bit",
      colors: {
        k: "#27233f",
        h: "#9E74B6",
        s: "#F7D284",
        a: "#6F409C",
        b: "#F88D85",
        c: "#D8B4E4",
        w: "#FFFFFF",
      },
      accent: PALETTE.pastel,
      speed: 142,
      jumpPower: 270,
      skills: {
        basic: {
          name: "Đấm Pixel",
          desc: "Găng tay 8-bit khổng lồ tung đòn nhanh gọn.",
          color: PALETTE.light,
          damage: 11,
          type: "punch",
        },
        special: {
          name: "Phi Tiêu Retro",
          desc: "Ném khối shuriken pixel xoay tròn về phía đối thủ.",
          color: PALETTE.gold,
          damage: 19,
          type: "shuriken",
        },
        ultimate: {
          name: "Mưa Khối Arcade",
          desc: "Gọi hàng loạt khối pixel vàng-hồng rơi xuống đấu trường.",
          color: PALETTE.peach,
          damage: 34,
          type: "meteor",
        },
      },
      frames: {
        idle0: [
          "....kkkkkkkk....",
          "...khhhhhhhhk...",
          "..khhsssssshhk..",
          "..khskwsswkshk..",
          "..khhsssssshhk..",
          "...kbbbbbbbbk...",
          "..kbaassssaabk..",
          "..kb.kaaaak.bk..",
          ".....kabbak.....",
          "....kaa..aak....",
          "...kbb....bbk...",
          "...kkk....kkk...",
        ],
        idle1: [
          "................",
          "....kkkkkkkk....",
          "...khhhhhhhhk...",
          "..khhsssssshhk..",
          "..khskwsswkshk..",
          "..khhsssssshhk..",
          "...kbbbbbbbbk...",
          "..kbaassssaabk..",
          "..kb.kaaaak.bk..",
          ".....kabbak.....",
          "...kaa....aak...",
          "...kkk....kkk...",
        ],
        attack: [
          "....kkkkkkkk....",
          "...khhhhhhhhk...",
          "..khhsssssshhk..",
          "..khskwsswkshk..",
          "..khhsssssshhk..",
          "...kbbbbbbbbk...",
          "..kbaassssaabbbb",
          "...k.kaaaak.bwwb",
          ".....kabbak.bbbb",
          "...kaa...aak....",
          "..kbb.....bbk...",
          "..kkk.....kkk...",
        ],
      },
    },
    {
      id: "nyx",
      name: "Nyx",
      universe: "Dark Fantasy",
      role: "Ma Pháp Hắc Ám",
      colors: {
        k: "#27233f",
        h: "#6B4479",
        s: "#D8B4E4",
        a: "#414A6B",
        b: "#AE6FB6",
        c: "#F1848A",
        w: "#F7D284",
      },
      accent: PALETTE.orchid,
      speed: 132,
      jumpPower: 250,
      skills: {
        basic: {
          name: "Vuốt Bóng Đêm",
          desc: "Tạo vệt móng vuốt tím sắc lẹm phía trước mặt.",
          color: PALETTE.orchid,
          damage: 12,
          type: "slash",
        },
        special: {
          name: "Cầu Hư Không",
          desc: "Phóng quả cầu bóng tối phát nổ khi chạm mục tiêu.",
          color: PALETTE.coral,
          damage: 22,
          type: "orb",
        },
        ultimate: {
          name: "Nhật Thực Phán Quyết",
          desc: "Mặt trăng tím giáng xuống thiêu đốt toàn bộ vùng phía trước.",
          color: PALETTE.orchid,
          damage: 40,
          type: "pillar",
        },
      },
      frames: {
        idle0: [
          ".....kkkkkk.....",
          "...kkhhhhhhkk...",
          "..khhbbbbbbhhk..",
          "...kksssssskk...",
          "...kskwsswksk...",
          "....kaaaaaak..w.",
          "...kaabbbbaak.b.",
          "..kaabccccbaakb.",
          "..k.kaaaaaak..b.",
          "...kaabbbbaak...",
          "..kkaa....aakk..",
          "..kkk......kkk..",
        ],
        idle1: [
          "................",
          ".....kkkkkk.....",
          "...kkhhhhhhkk...",
          "..khhbbbbbbhhk..",
          "...kksssssskk...",
          "...kskwsswksk.w.",
          "....kaaaaaak..b.",
          "...kaabbbbaak.b.",
          "..kaabccccbaakb.",
          "..k.kaaaaaak....",
          "...kaabbbbaak...",
          "..kkaa....aakk..",
        ],
        attack: [
          ".....kkkkkk.....",
          "...kkhhhhhhkk...",
          "..khhbbbbbbhhk..",
          "...kksssssskk...",
          "...kskwsswksk...",
          "....kaaaaaak..cc",
          "...kaabbbbaakcwc",
          "..kaabccccbaakcc",
          "...kaaaaaak...b.",
          "...kaabbbbaak...",
          "..kkaa...aakk...",
          "..kkk.....kkk...",
        ],
      },
    },
  ];

  // Fix tiny color key alias for Vex's 'g' -> gold
  CHARACTERS[1].colors.g = "#F7D284";

  const ARENAS = [
    { id: "sunset_peak", name: "Đỉnh Hoàng Hôn Tím", unlocked: true },
    { id: "clock_tower", name: "Tháp Đồng Hồ Tím", unlocked: false },
    { id: "retro_island", name: "Đảo Pixel Retro", unlocked: false },
    { id: "shadow_forest", name: "Rừng Bóng Đêm", unlocked: false },
  ];

  // === Bộ nhớ đệm sprite optional từ assets/ (fallback sang ma trận pixel) ===
  const externalSprites = new Map();
  function tryLoadOptionalAsset(charId) {
    if (externalSprites.has(charId)) return;
    externalSprites.set(charId, { img: null, ready: false });
    const img = new Image();
    img.onload = () => {
      externalSprites.set(charId, { img, ready: true });
    };
    img.onerror = () => {
      // Giữ procedural pixel sprite fallback, không crash
      externalSprites.set(charId, { img: null, ready: false });
    };
    img.src = `assets/${charId}.png`;
  }
  CHARACTERS.forEach((c) => tryLoadOptionalAsset(c.id));

  function getChar(id) {
    return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  }

  function drawPixelSprite(targetCtx, char, frameKey, x, y, scale, flipX = false) {
    const ext = externalSprites.get(char.id);
    if (ext && ext.ready && ext.img) {
      targetCtx.save();
      targetCtx.imageSmoothingEnabled = false;
      const w = 16 * scale;
      const h = 12 * scale;
      if (flipX) {
        targetCtx.translate(Math.round(x + w), Math.round(y));
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(ext.img, 0, 0, w, h);
      } else {
        targetCtx.drawImage(ext.img, Math.round(x), Math.round(y), w, h);
      }
      targetCtx.restore();
      return;
    }

    const matrix = char.frames[frameKey] || char.frames.idle0;
    const rows = matrix.length;
    const cols = matrix[0].length;
    targetCtx.save();
    for (let r = 0; r < rows; r++) {
      const rowStr = matrix[r];
      for (let c = 0; c < cols; c++) {
        const ch = rowStr[c];
        if (ch === "." || ch === " ") continue;
        const color = char.colors[ch];
        if (!color) continue;
        targetCtx.fillStyle = color;
        const drawCol = flipX ? cols - 1 - c : c;
        targetCtx.fillRect(
          Math.round(x + drawCol * scale),
          Math.round(y + r * scale),
          scale,
          scale
        );
      }
    }
    targetCtx.restore();
  }

  // === DOM References ===
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const previewCanvas = document.getElementById("previewCanvas");
  const pCtx = previewCanvas.getContext("2d");

  const battleHud = document.getElementById("battleHud");
  const hudP1Name = document.getElementById("hudP1Name");
  const hudP1Tag = document.getElementById("hudP1Tag");
  const hudP2Name = document.getElementById("hudP2Name");
  const hudP2Tag = document.getElementById("hudP2Tag");
  const hudTimer = document.getElementById("hudTimer");
  const stageHint = document.getElementById("stageHint");

  const menuScreen = document.getElementById("menuScreen");
  const modeScreen = document.getElementById("modeScreen");
  const selectScreen = document.getElementById("selectScreen");
  const shopScreen = document.getElementById("shopScreen");
  const settingsScreen = document.getElementById("settingsScreen");
  const pauseScreen = document.getElementById("pauseScreen");
  const gameOverScreen = document.getElementById("gameOverScreen");

  const menuCoinsEl = document.getElementById("menuCoins");
  const shopCoinsEl = document.getElementById("shopCoins");
  const charGridEl = document.getElementById("charGrid");
  const arenaGridEl = document.getElementById("arenaGrid");
  const selectModeLabel = document.getElementById("selectModeLabel");
  const tabPickP1 = document.getElementById("tabPickP1");
  const tabPickP2 = document.getElementById("tabPickP2");
  const matchP1Name = document.getElementById("matchP1Name");
  const matchP2Name = document.getElementById("matchP2Name");
  const matchP2Lbl = document.getElementById("matchP2Lbl");

  const previewUniverse = document.getElementById("previewUniverse");
  const previewName = document.getElementById("previewName");
  const previewRole = document.getElementById("previewRole");
  const previewSkillToast = document.getElementById("previewSkillToast");
  const previewDesc = document.getElementById("previewSkillDesc");
  const skillNameBasic = document.getElementById("skillNameBasic");
  const skillNameSpecial = document.getElementById("skillNameSpecial");
  const skillNameUltimate = document.getElementById("skillNameUltimate");

  const bgmSlider = document.getElementById("bgmSlider");
  const bgmVal = document.getElementById("bgmVal");
  const sfxSlider = document.getElementById("sfxSlider");
  const sfxVal = document.getElementById("sfxVal");
  const shakeToggle = document.getElementById("shakeToggle");

  // === Biến trạng thái ứng dụng ===
  let state = GAME_STATE.MENU;
  let menuView = MENU_VIEW.HOME;
  let gameMode = "cpu"; // "cpu" | "pvp"
  let aiDifficulty = "normal"; // "easy" | "normal" | "hard"
  let pickTarget = "p1"; // "p1" | "p2"
  let selectedP1Id = "kael";
  let selectedP2Id = "nyx";
  let selectedArenaId = "sunset_peak";
  let previewSkillKey = "basic";

  let lastTime = 0;
  let worldTime = 0;

  // Rung khung hình (screen shake)
  let mainShakeTime = 0;
  let mainShakeMag = 0;

  // Background stars & clouds & particles
  const stars = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 73) % LOGIC_W,
    y: (i * 31) % 130,
    size: i % 5 === 0 ? 2 : 1,
    phase: i * 0.9,
  }));

  const clouds = [
    { x: 30, y: 46, w: 68, h: 12, speed: 6 },
    { x: 190, y: 30, w: 86, h: 14, speed: 4.2 },
    { x: 350, y: 62, w: 58, h: 10, speed: 7.5 },
    { x: 110, y: 86, w: 52, h: 9, speed: 5.1 },
  ];

  const ambientParticles = Array.from({ length: 22 }, (_, i) => ({
    x: (i * 41) % LOGIC_W,
    y: (i * 29) % LOGIC_H,
    vx: -6 - (i % 4) * 3,
    vy: -4 - (i % 3) * 2,
    size: i % 3 === 0 ? 2 : 1,
    color: i % 2 === 0 ? PALETTE.gold : PALETTE.peach,
  }));

  // === Đối tượng sân đấu Stage 1 (sẵn sàng mở rộng chiến đấu ở Giai đoạn 2) ===
  const stageParticles = [];
  const FIGHTER_H = 36;
  const fighters = [
    { id: "p1", x: 120, y: GROUND_Y - FIGHTER_H, vx: 0, vy: 0, facing: 1, grounded: true, charId: "kael", anim: 0 },
    { id: "p2", x: 312, y: GROUND_Y - FIGHTER_H, vx: 0, vy: 0, facing: -1, grounded: true, charId: "nyx", anim: 0 },
  ];
  let matchTimer = 99;

  // === Mini-canvas Preview Skill State ===
  const previewState = {
    animTimer: 0,
    skillTimer: 0,
    activeSkill: null,
    attackerOffsetX: 0,
    dummyShake: 0,
    dummyFlash: 0,
    shakeTime: 0,
    shakeMag: 0,
    projectiles: [],
    particles: [],
    floatingTexts: [],
    pillars: [],
  };

  // === Cấu hình Canvas theo devicePixelRatio ===
  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(LOGIC_W * dpr);
    canvas.height = Math.round(LOGIC_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    previewCanvas.width = Math.round(PREVIEW_W * dpr);
    previewCanvas.height = Math.round(PREVIEW_H * dpr);
    pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pCtx.imageSmoothingEnabled = false;
  }

  window.addEventListener("resize", resizeCanvases);
  resizeCanvases();

  // === Hiệu ứng rung (Screen Shake + Vibrate) ===
  function triggerMainShake(magnitude = 5, duration = 0.16) {
    if (!saveData.settings.shakeEnabled) return;
    mainShakeMag = Math.max(mainShakeMag, magnitude);
    mainShakeTime = Math.max(mainShakeTime, duration);
    if (navigator.vibrate) {
      try {
        navigator.vibrate(Math.round(duration * 1000 * 0.5));
      } catch {}
    }
  }

  function triggerPreviewShake(magnitude = 4, duration = 0.14) {
    if (!saveData.settings.shakeEnabled) return;
    previewState.shakeMag = magnitude;
    previewState.shakeTime = duration;
  }

  // === Chuyển màn hình Overlay ===
  function hideAllScreens() {
    menuScreen.classList.add("hidden");
    modeScreen.classList.add("hidden");
    selectScreen.classList.add("hidden");
    shopScreen.classList.add("hidden");
    settingsScreen.classList.add("hidden");
    pauseScreen.classList.add("hidden");
    gameOverScreen.classList.add("hidden");
  }

  function syncCoinDisplays() {
    menuCoinsEl.textContent = saveData.coins;
    shopCoinsEl.textContent = saveData.coins;
  }

  function setMenuView(view) {
    state = GAME_STATE.MENU;
    menuView = view;
    battleHud.classList.add("hidden");
    stageHint.classList.add("hidden");
    hideAllScreens();
    syncCoinDisplays();

    if (view === MENU_VIEW.HOME) menuScreen.classList.remove("hidden");
    if (view === MENU_VIEW.MODE) modeScreen.classList.remove("hidden");
    if (view === MENU_VIEW.SELECT) {
      selectScreen.classList.remove("hidden");
      renderSelectUI();
      triggerSkillPreview(previewSkillKey, false);
    }
    if (view === MENU_VIEW.SHOP) shopScreen.classList.remove("hidden");
    if (view === MENU_VIEW.SETTINGS) {
      settingsScreen.classList.remove("hidden");
      syncSettingsUI();
    }
  }

  function syncSettingsUI() {
    bgmSlider.value = saveData.settings.bgmVolume;
    bgmVal.textContent = `${saveData.settings.bgmVolume}%`;
    sfxSlider.value = saveData.settings.sfxVolume;
    sfxVal.textContent = `${saveData.settings.sfxVolume}%`;
    const on = saveData.settings.shakeEnabled;
    shakeToggle.textContent = on ? "BẬT" : "TẮT";
    shakeToggle.classList.toggle("active", on);
    shakeToggle.setAttribute("aria-pressed", String(on));
  }

  // === Render UI chọn nhân vật & bản đồ ===
  function renderSelectUI() {
    const modeText = gameMode === "cpu"
      ? `1P vs MÁY · ${aiDifficulty === "easy" ? "DỄ" : aiDifficulty === "hard" ? "KHÓ" : "THƯỜNG"}`
      : "2P PvP · ĐẤU ĐÔI";
    selectModeLabel.textContent = modeText;
    matchP2Lbl.textContent = gameMode === "cpu" ? "CPU" : "P2";
    tabPickP2.textContent = gameMode === "cpu" ? "CHỌN CPU" : "CHỌN P2";

    tabPickP1.classList.toggle("active", pickTarget === "p1");
    tabPickP2.classList.toggle("active", pickTarget === "p2");

    // Vẽ danh sách 4 nhân vật
    charGridEl.innerHTML = "";
    CHARACTERS.forEach((char) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "char-card";
      if (char.id === selectedP1Id) card.classList.add("selected-p1");
      if (char.id === selectedP2Id) card.classList.add("selected-p2");

      const thumb = document.createElement("canvas");
      thumb.width = 48;
      thumb.height = 48;
      thumb.className = "char-thumb";
      const tCtx = thumb.getContext("2d");
      tCtx.imageSmoothingEnabled = false;
      drawPixelSprite(tCtx, char, "idle0", 4, 9, 2.5, false);

      const info = document.createElement("div");
      info.className = "char-info";
      info.innerHTML = `
        <span class="char-uni">${char.universe}</span>
        <span class="char-name">${char.name}</span>
        <span class="char-title">${char.role}</span>
      `;

      const badges = document.createElement("div");
      badges.className = "char-badges";
      if (char.id === selectedP1Id) {
        const b1 = document.createElement("span");
        b1.className = "badge-p1";
        b1.textContent = "P1";
        badges.appendChild(b1);
      }
      if (char.id === selectedP2Id) {
        const b2 = document.createElement("span");
        b2.className = "badge-p2";
        b2.textContent = gameMode === "cpu" ? "CPU" : "P2";
        badges.appendChild(b2);
      }

      card.appendChild(thumb);
      card.appendChild(info);
      card.appendChild(badges);

      card.addEventListener("click", () => {
        AudioFX.select();
        if (pickTarget === "p1") {
          selectedP1Id = char.id;
        } else {
          selectedP2Id = char.id;
        }
        renderSelectUI();
        triggerSkillPreview(previewSkillKey, false);
      });

      charGridEl.appendChild(card);
    });

    // Vẽ danh sách bản đồ
    arenaGridEl.innerHTML = "";
    ARENAS.forEach((arena) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "arena-card";
      if (arena.id === selectedArenaId) btn.classList.add("active");
      if (!arena.unlocked) btn.classList.add("locked");
      btn.innerHTML = `<span>${arena.name}</span><span>${arena.unlocked ? "✓" : "🔒"}</span>`;
      btn.addEventListener("click", () => {
        if (!arena.unlocked) {
          AudioFX.uiBack();
          return;
        }
        AudioFX.uiClick();
        selectedArenaId = arena.id;
        renderSelectUI();
      });
      arenaGridEl.appendChild(btn);
    });

    // Thông tin preview hiện tại
    const activeChar = getChar(pickTarget === "p1" ? selectedP1Id : selectedP2Id);
    previewUniverse.textContent = activeChar.universe.toUpperCase();
    previewName.textContent = activeChar.name;
    previewRole.textContent = activeChar.role;
    skillNameBasic.textContent = activeChar.skills.basic.name;
    skillNameSpecial.textContent = activeChar.skills.special.name;
    skillNameUltimate.textContent = activeChar.skills.ultimate.name;
    previewDesc.textContent = activeChar.skills[previewSkillKey].desc;

    document.querySelectorAll(".skill-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.skill === previewSkillKey);
    });

    matchP1Name.textContent = getChar(selectedP1Id).name;
    matchP2Name.textContent = getChar(selectedP2Id).name;
  }

  // === Trigger Preview Skill trên Mini-Canvas ===
  function spawnPreviewParticles(x, y, color, count, speed = 75) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.5 + Math.random() * 0.8);
      previewState.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        size: Math.random() > 0.45 ? 3 : 2,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
      });
    }
  }

  function triggerSkillPreview(skillKey, playSound = true) {
    previewSkillKey = skillKey;
    const char = getChar(pickTarget === "p1" ? selectedP1Id : selectedP2Id);
    const skill = char.skills[skillKey];

    previewState.activeSkill = { key: skillKey, type: skill.type, color: skill.color, damage: skill.damage };
    previewState.skillTimer = skillKey === "ultimate" ? 0.95 : skillKey === "special" ? 0.7 : 0.45;
    previewState.projectiles = [];
    previewState.pillars = [];
    previewState.attackerOffsetX = 0;

    previewDesc.textContent = skill.desc;
    previewSkillToast.textContent = `${skill.name} · ${skill.damage} DMG`;
    document.querySelectorAll(".skill-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.skill === skillKey);
    });

    if (skill.type === "slash" || skill.type === "punch") {
      if (playSound) AudioFX.slash();
      previewState.attackerOffsetX = 112;
      previewState.dummyShake = 0.22;
      previewState.dummyFlash = 0.14;
      spawnPreviewParticles(232, 108, skill.color, 12, 80);
      previewState.floatingTexts.push({ x: 232, y: 84, text: `-${skill.damage}`, color: PALETTE.gold, life: 0.75 });
      triggerPreviewShake(3.2, 0.12);
    } else if (skill.type === "wave" || skill.type === "beam" || skill.type === "shuriken" || skill.type === "orb") {
      if (playSound) AudioFX.beam();
      previewState.projectiles.push({
        x: 108,
        y: 108,
        vx: skill.type === "beam" ? 310 : 210,
        type: skill.type,
        color: skill.color,
        hit: false,
        damage: skill.damage,
      });
    } else if (skill.type === "pillar") {
      if (playSound) AudioFX.ultimate();
      [182, 214, 246].forEach((px, idx) => {
        previewState.pillars.push({ x: px, delay: idx * 0.1, timer: 0.52, color: skill.color, hit: false, damage: skill.damage });
      });
      triggerPreviewShake(5.5, 0.22);
    } else if (skill.type === "burst") {
      if (playSound) AudioFX.ultimate();
      spawnPreviewParticles(226, 106, PALETTE.coral, 24, 115);
      spawnPreviewParticles(226, 106, PALETTE.gold, 16, 85);
      previewState.dummyShake = 0.35;
      previewState.dummyFlash = 0.2;
      previewState.floatingTexts.push({ x: 226, y: 74, text: `-${skill.damage}!`, color: PALETTE.gold, life: 0.9 });
      triggerPreviewShake(5.5, 0.22);
    } else if (skill.type === "meteor") {
      if (playSound) AudioFX.ultimate();
      [195, 222, 248].forEach((px, idx) => {
        previewState.projectiles.push({
          x: px - 24,
          y: -18 - idx * 24,
          vx: 45,
          vy: 235,
          type: "meteor",
          color: idx % 2 === 0 ? PALETTE.gold : PALETTE.peach,
          hit: false,
          damage: Math.round(skill.damage / 3),
        });
      });
      triggerPreviewShake(4.8, 0.2);
    }
  }

  // === Khởi tạo / Reset trận đấu (sạch sẽ mọi biến) ===
  function resetMatch() {
    const p1Char = getChar(selectedP1Id);
    const p2Char = getChar(selectedP2Id);

    fighters[0] = {
      id: "p1",
      x: 112,
      y: GROUND_Y - FIGHTER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      charId: p1Char.id,
      anim: 0,
    };
    fighters[1] = {
      id: "p2",
      x: 320,
      y: GROUND_Y - FIGHTER_H,
      vx: 0,
      vy: 0,
      facing: -1,
      grounded: true,
      charId: p2Char.id,
      anim: 0,
    };
    stageParticles.length = 0;
    matchTimer = 99;
    mainShakeTime = 0;
    mainShakeMag = 0;

    hudP1Name.textContent = p1Char.name.toUpperCase();
    hudP1Tag.textContent = "P1";
    hudP2Name.textContent = p2Char.name.toUpperCase();
    hudP2Tag.textContent = gameMode === "cpu" ? "CPU" : "P2";
    hudTimer.textContent = String(matchTimer);
  }

  function startMatch() {
    AudioFX.ultimate();
    resetMatch();
    hideAllScreens();
    battleHud.classList.remove("hidden");
    stageHint.classList.remove("hidden");
    state = GAME_STATE.PLAYING;
    lastTime = performance.now();
  }

  function togglePause() {
    if (state === GAME_STATE.PLAYING) {
      state = GAME_STATE.PAUSED;
      AudioFX.uiClick();
      pauseScreen.classList.remove("hidden");
    } else if (state === GAME_STATE.PAUSED) {
      state = GAME_STATE.PLAYING;
      AudioFX.uiClick();
      pauseScreen.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function openGameOver(winnerText) {
    state = GAME_STATE.GAME_OVER;
    document.getElementById("winnerTitle").textContent = winnerText;
    hideAllScreens();
    gameOverScreen.classList.remove("hidden");
    AudioFX.select();
  }

  // === Gắn sự kiện UI ===
  document.getElementById("btnMenuPlay").addEventListener("click", () => {
    AudioFX.uiClick();
    setMenuView(MENU_VIEW.MODE);
  });
  document.getElementById("btnMenuShop").addEventListener("click", () => {
    AudioFX.uiClick();
    setMenuView(MENU_VIEW.SHOP);
  });
  document.getElementById("btnMenuSettings").addEventListener("click", () => {
    AudioFX.uiClick();
    setMenuView(MENU_VIEW.SETTINGS);
  });

  document.getElementById("btnModeBack").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });
  document.getElementById("btnSelectBack").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.MODE);
  });
  document.getElementById("btnShopBack").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });
  document.getElementById("btnSettingsBack").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });

  document.querySelectorAll(".diff-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      AudioFX.uiClick();
      aiDifficulty = btn.dataset.diff;
      document.querySelectorAll(".diff-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  document.getElementById("btnPickCpu").addEventListener("click", () => {
    AudioFX.select();
    gameMode = "cpu";
    pickTarget = "p1";
    setMenuView(MENU_VIEW.SELECT);
  });

  document.getElementById("btnPickPvp").addEventListener("click", () => {
    AudioFX.select();
    gameMode = "pvp";
    pickTarget = "p1";
    setMenuView(MENU_VIEW.SELECT);
  });

  tabPickP1.addEventListener("click", () => {
    AudioFX.uiClick();
    pickTarget = "p1";
    renderSelectUI();
    triggerSkillPreview(previewSkillKey, false);
  });
  tabPickP2.addEventListener("click", () => {
    AudioFX.uiClick();
    pickTarget = "p2";
    renderSelectUI();
    triggerSkillPreview(previewSkillKey, false);
  });

  document.querySelectorAll(".skill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerSkillPreview(btn.dataset.skill, true);
    });
  });

  document.getElementById("btnStartMatch").addEventListener("click", startMatch);

  // Settings events
  bgmSlider.addEventListener("input", () => {
    saveData.settings.bgmVolume = Number(bgmSlider.value);
    bgmVal.textContent = `${saveData.settings.bgmVolume}%`;
    persistSave();
  });
  sfxSlider.addEventListener("input", () => {
    saveData.settings.sfxVolume = Number(sfxSlider.value);
    sfxVal.textContent = `${saveData.settings.sfxVolume}%`;
    persistSave();
  });
  document.getElementById("btnTestSfx").addEventListener("click", () => AudioFX.ultimate());
  shakeToggle.addEventListener("click", () => {
    saveData.settings.shakeEnabled = !saveData.settings.shakeEnabled;
    persistSave();
    syncSettingsUI();
    AudioFX.uiClick();
  });
  document.getElementById("btnTestShake").addEventListener("click", () => {
    AudioFX.slash();
    triggerMainShake(6, 0.18);
  });

  // Pause & Game Over & HUD controls
  document.getElementById("pauseBtn").addEventListener("click", togglePause);
  document.getElementById("restartBtn").addEventListener("click", startMatch);
  document.getElementById("hudMenuBtn").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });
  document.getElementById("btnResume").addEventListener("click", togglePause);
  document.getElementById("btnPauseRestart").addEventListener("click", startMatch);
  document.getElementById("btnPauseSelect").addEventListener("click", () => {
    AudioFX.uiClick();
    setMenuView(MENU_VIEW.SELECT);
  });
  document.getElementById("btnPauseMenu").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });

  document.getElementById("btnGoReplay").addEventListener("click", startMatch);
  document.getElementById("btnGoSelect").addEventListener("click", () => {
    AudioFX.uiClick();
    setMenuView(MENU_VIEW.SELECT);
  });
  document.getElementById("btnGoMenu").addEventListener("click", () => {
    AudioFX.uiBack();
    setMenuView(MENU_VIEW.HOME);
  });

  // === Quản lý bàn phím ===
  const keys = new Set();
  const PREVENT_KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "spacebar"]);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (PREVENT_KEYS.has(k)) e.preventDefault();
    keys.add(k);

    if (k === "p" && (state === GAME_STATE.PLAYING || state === GAME_STATE.PAUSED)) {
      togglePause();
    } else if (k === "r" && (state === GAME_STATE.PLAYING || state === GAME_STATE.GAME_OVER)) {
      startMatch();
    } else if (k === "k" && state === GAME_STATE.PLAYING) {
      openGameOver(`${getChar(selectedP1Id).name.toUpperCase()} CHIẾN THẮNG! (TEST)`);
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  });

  // === Vòng lặp UPDATE (tách riêng logic khỏi vẽ) ===
  function update(dt) {
    worldTime += dt;

    // Cập nhật parallax mây & bụi sáng nền
    for (const c of clouds) {
      c.x -= c.speed * dt;
      if (c.x + c.w < -10) c.x = LOGIC_W + 10;
    }
    for (const p of ambientParticles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0) p.x = LOGIC_W;
      if (p.y < 0) p.y = LOGIC_H;
    }

    if (mainShakeTime > 0) {
      mainShakeTime = Math.max(0, mainShakeTime - dt);
      if (mainShakeTime === 0) mainShakeMag = 0;
    }

    // Cập nhật mini-canvas Preview Skill khi đang ở màn hình chọn nhân vật
    if (state === GAME_STATE.MENU && menuView === MENU_VIEW.SELECT) {
      updatePreview(dt);
    }

    // Tuyệt đối không chạy logic trận đấu khi không ở PLAYING
    if (state !== GAME_STATE.PLAYING) return;

    // Di chuyển thử nghiệm P1 ở Giai đoạn 1 (Giai đoạn 2 bổ sung hitbox, AI & 3 skill đầy đủ)
    const p1 = fighters[0];
    const p1Char = getChar(p1.charId);
    let move = 0;
    if (keys.has("a") || keys.has("arrowleft")) move -= 1;
    if (keys.has("d") || keys.has("arrowright")) move += 1;

    p1.vx = move * p1Char.speed;
    if (move !== 0) p1.facing = move > 0 ? 1 : -1;

    if ((keys.has("w") || keys.has("arrowup") || keys.has(" ")) && p1.grounded) {
      p1.vy = -p1Char.jumpPower;
      p1.grounded = false;
      AudioFX.jump();
      for (let i = 0; i < 6; i++) {
        stageParticles.push({
          x: p1.x + 24,
          y: GROUND_Y - 2,
          vx: (Math.random() - 0.5) * 60,
          vy: -20 - Math.random() * 25,
          life: 0.25 + Math.random() * 0.15,
          color: PALETTE.pastel,
        });
      }
    }

    p1.vy += 640 * dt;
    p1.x += p1.vx * dt;
    p1.y += p1.vy * dt;

    // Giữ nhân vật trong biên sân đấu
    p1.x = clamp(p1.x, 8, LOGIC_W - 56);
    if (p1.y >= GROUND_Y - FIGHTER_H) {
      p1.y = GROUND_Y - FIGHTER_H;
      p1.vy = 0;
      p1.grounded = true;
    }

    // P2 luôn hướng về P1
    const p2 = fighters[1];
    p2.facing = p1.x >= p2.x ? 1 : -1;
    p1.anim += dt;
    p2.anim += dt;

    // Dọn particle hết vòng đời
    for (let i = stageParticles.length - 1; i >= 0; i--) {
      const pt = stageParticles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) stageParticles.splice(i, 1);
    }
  }

  function updatePreview(dt) {
    previewState.animTimer += dt;
    if (previewState.shakeTime > 0) {
      previewState.shakeTime = Math.max(0, previewState.shakeTime - dt);
    }
    if (previewState.skillTimer > 0) {
      previewState.skillTimer = Math.max(0, previewState.skillTimer - dt);
      if (previewState.skillTimer === 0) previewState.activeSkill = null;
    }
    if (previewState.attackerOffsetX > 0) {
      previewState.attackerOffsetX = Math.max(0, previewState.attackerOffsetX - 180 * dt);
    }
    if (previewState.dummyShake > 0) previewState.dummyShake = Math.max(0, previewState.dummyShake - dt);
    if (previewState.dummyFlash > 0) previewState.dummyFlash = Math.max(0, previewState.dummyFlash - dt);

    // Đạn / chiêu bay
    for (let i = previewState.projectiles.length - 1; i >= 0; i--) {
      const pr = previewState.projectiles[i];
      pr.x += pr.vx * dt;
      if (pr.vy) pr.y += pr.vy * dt;

      const hitX = pr.type === "meteor" ? pr.y >= 112 : pr.x >= 220;
      if (!pr.hit && hitX) {
        pr.hit = true;
        previewState.dummyShake = 0.2;
        previewState.dummyFlash = 0.14;
        spawnPreviewParticles(232, 108, pr.color, 12, 85);
        previewState.floatingTexts.push({ x: 228 + (Math.random() - 0.5) * 20, y: 82, text: `-${pr.damage}`, color: PALETTE.gold, life: 0.7 });
        triggerPreviewShake(3.6, 0.12);
        previewState.projectiles.splice(i, 1);
      } else if (pr.x > PREVIEW_W + 20 || pr.y > PREVIEW_H + 20) {
        previewState.projectiles.splice(i, 1);
      }
    }

    // Cột sét / Nhật thực
    for (let i = previewState.pillars.length - 1; i >= 0; i--) {
      const pl = previewState.pillars[i];
      if (pl.delay > 0) {
        pl.delay -= dt;
        continue;
      }
      pl.timer -= dt;
      if (!pl.hit) {
        pl.hit = true;
        previewState.dummyShake = 0.25;
        previewState.dummyFlash = 0.16;
        spawnPreviewParticles(pl.x, 124, pl.color, 10, 80);
        if (i === 1) {
          previewState.floatingTexts.push({ x: 224, y: 72, text: `-${pl.damage}!`, color: PALETTE.gold, life: 0.85 });
        }
      }
      if (pl.timer <= 0) previewState.pillars.splice(i, 1);
    }

    // Hạt particle preview
    for (let i = previewState.particles.length - 1; i >= 0; i--) {
      const pt = previewState.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 120 * dt;
      pt.life -= dt;
      if (pt.life <= 0) previewState.particles.splice(i, 1);
    }

    // Chữ sát thương bay lên
    for (let i = previewState.floatingTexts.length - 1; i >= 0; i--) {
      const ft = previewState.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) previewState.floatingTexts.splice(i, 1);
    }
  }

  // === Vòng lặp DRAW (chỉ vẽ đồ họa pixel) ===
  function drawBackground(targetCtx, w, h, groundY, time) {
    // Bầu trời phân tầng pixel hoàng hôn tím
    const bands = [
      { y: 0, h: h * 0.22, color: PALETTE.skyDark },
      { y: h * 0.22, h: h * 0.18, color: PALETTE.skyMid },
      { y: h * 0.4, h: h * 0.18, color: PALETTE.skyIndigo },
      { y: h * 0.58, h: h * 0.16, color: PALETTE.skyViolet },
      { y: h * 0.74, h: h * 0.26, color: PALETTE.orchid },
    ];
    for (const b of bands) {
      targetCtx.fillStyle = b.color;
      targetCtx.fillRect(0, Math.floor(b.y), w, Math.ceil(b.h) + 1);
    }

    // Sao pixel lấp lánh
    for (const s of stars) {
      const alpha = 0.5 + 0.5 * Math.sin(time * 2.5 + s.phase);
      targetCtx.fillStyle = alpha > 0.65 ? PALETTE.gold : PALETTE.light;
      targetCtx.globalAlpha = 0.45 + alpha * 0.5;
      targetCtx.fillRect(Math.floor((s.x / LOGIC_W) * w), Math.floor((s.y / LOGIC_H) * h), s.size, s.size);
    }
    targetCtx.globalAlpha = 1;

    // Mặt trời hoàng hôn kẻ sọc pixel
    const sunX = Math.floor(w * 0.5);
    const sunY = Math.floor(h * 0.49);
    const sunR = Math.floor(h * 0.18);
    targetCtx.fillStyle = PALETTE.gold;
    targetCtx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, Math.floor(sunR * 0.8));
    targetCtx.fillStyle = PALETTE.peach;
    targetCtx.fillRect(sunX - sunR, sunY - Math.floor(sunR * 0.2), sunR * 2, Math.floor(sunR * 0.55));
    targetCtx.fillStyle = PALETTE.coral;
    targetCtx.fillRect(sunX - sunR, sunY + Math.floor(sunR * 0.35), sunR * 2, Math.floor(sunR * 0.55));

    // Bo góc pixel tròn giả lập cho mặt trời bằng viền trời
    targetCtx.fillStyle = PALETTE.skyMid;
    targetCtx.fillRect(sunX - sunR, sunY - sunR, 8, 8);
    targetCtx.fillRect(sunX + sunR - 8, sunY - sunR, 8, 8);
    targetCtx.fillRect(sunX - sunR, sunY - sunR + 8, 4, 4);
    targetCtx.fillRect(sunX + sunR - 4, sunY - sunR + 8, 4, 4);

    // Mây pixel parallax
    for (const c of clouds) {
      const cx = Math.floor((c.x / LOGIC_W) * w);
      const cy = Math.floor((c.y / LOGIC_H) * h);
      const cw = Math.floor((c.w / LOGIC_W) * w);
      const ch = Math.floor((c.h / LOGIC_H) * h);
      targetCtx.fillStyle = PALETTE.pastel;
      targetCtx.fillRect(cx, cy, cw, ch);
      targetCtx.fillStyle = PALETTE.light;
      targetCtx.fillRect(cx + 6, cy - 3, cw - 16, 4);
    }

    // Dãy núi tím xa (parallax nhẹ)
    targetCtx.fillStyle = PALETTE.plum;
    const mountainPts = [0, 50, 95, 145, 200, 260, 320, 380, 440, 480];
    const mountainHs = [56, 78, 48, 88, 60, 82, 52, 92, 64, 58];
    for (let i = 0; i < mountainPts.length - 1; i++) {
      const x1 = Math.floor((mountainPts[i] / LOGIC_W) * w);
      const x2 = Math.floor((mountainPts[i + 1] / LOGIC_W) * w);
      const mh = Math.floor((mountainHs[i] / LOGIC_H) * h);
      targetCtx.fillRect(x1, groundY - mh, x2 - x1 + 1, mh);
    }

    // Cổng đa vũ trụ nhỏ nhấp nháy ở xa
    const portalX = Math.floor(w * 0.5) - 18;
    const portalY = groundY - 46;
    targetCtx.fillStyle = PALETTE.deep;
    targetCtx.fillRect(portalX - 4, portalY - 4, 44, 46);
    targetCtx.fillStyle = Math.sin(time * 4) > 0 ? PALETTE.skyViolet : PALETTE.coral;
    targetCtx.fillRect(portalX, portalY, 36, 42);
    targetCtx.fillStyle = PALETTE.gold;
    targetCtx.fillRect(portalX + 6, portalY + 6, 24, 30);
    targetCtx.fillStyle = PALETTE.skyDark;
    targetCtx.fillRect(portalX + 10, portalY + 10, 16, 22);

    // Mặt đất Đỉnh Hoàng Hôn Tím
    targetCtx.fillStyle = PALETTE.deep;
    targetCtx.fillRect(0, groundY, w, h - groundY);
    targetCtx.fillStyle = PALETTE.plum;
    targetCtx.fillRect(0, groundY, w, 6);
    targetCtx.fillStyle = PALETTE.pastel;
    for (let x = 0; x < w; x += 16) {
      targetCtx.fillRect(x, groundY, 10, 2);
      targetCtx.fillStyle = x % 32 === 0 ? PALETTE.coral : PALETTE.skyIndigo;
      targetCtx.fillRect(x + 2, groundY + 12, 8, 4);
      targetCtx.fillStyle = PALETTE.pastel;
    }

    // Bụi sáng trôi lơ lửng
    for (const p of ambientParticles) {
      targetCtx.fillStyle = p.color;
      targetCtx.globalAlpha = 0.65;
      targetCtx.fillRect(Math.floor((p.x / LOGIC_W) * w), Math.floor((p.y / LOGIC_H) * h), p.size, p.size);
    }
    targetCtx.globalAlpha = 1;
  }

  function draw(targetCtx) {
    targetCtx.save();
    if (mainShakeTime > 0) {
      const sx = (Math.random() - 0.5) * mainShakeMag * 2;
      const sy = (Math.random() - 0.5) * mainShakeMag * 2;
      targetCtx.translate(Math.round(sx), Math.round(sy));
    }

    drawBackground(targetCtx, LOGIC_W, LOGIC_H, GROUND_Y, worldTime);

    // Chỉ vẽ nhân vật đấu khi đang PLAYING / PAUSED / GAME_OVER
    if (state !== GAME_STATE.MENU) {
      for (const f of fighters) {
        const ch = getChar(f.charId);
        // Bóng dưới chân
        targetCtx.fillStyle = "rgba(39, 35, 63, 0.55)";
        targetCtx.fillRect(Math.round(f.x + 8), GROUND_Y - 2, 32, 4);
        const frame = Math.floor(worldTime * 4) % 2 === 0 ? "idle0" : "idle1";
        drawPixelSprite(targetCtx, ch, frame, f.x, f.y, 3, f.facing < 0);
      }

      for (const pt of stageParticles) {
        targetCtx.fillStyle = pt.color;
        targetCtx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 3);
      }
    }

    targetCtx.restore();
  }

  function drawPreview() {
    pCtx.save();
    if (previewState.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * previewState.shakeMag * 2;
      const sy = (Math.random() - 0.5) * previewState.shakeMag * 2;
      pCtx.translate(Math.round(sx), Math.round(sy));
    }

    const pGroundY = 132;
    drawBackground(pCtx, PREVIEW_W, PREVIEW_H, pGroundY, worldTime);

    const char = getChar(pickTarget === "p1" ? selectedP1Id : selectedP2Id);

    // Dummy tập luyện (pixel wooden/crystal target)
    const dummyX = 224 + (previewState.dummyShake > 0 ? Math.sin(worldTime * 75) * 4 : 0);
    const dummyY = pGroundY - 38;
    pCtx.fillStyle = "rgba(39,35,63,0.5)";
    pCtx.fillRect(dummyX - 2, pGroundY - 2, 24, 4);
    pCtx.fillStyle = previewState.dummyFlash > 0 ? "#FFFFFF" : PALETTE.plum;
    pCtx.fillRect(dummyX + 6, dummyY + 12, 8, 26);
    pCtx.fillStyle = previewState.dummyFlash > 0 ? PALETTE.gold : PALETTE.pastel;
    pCtx.fillRect(dummyX + 1, dummyY, 18, 16);
    pCtx.fillStyle = PALETTE.coral;
    pCtx.fillRect(dummyX + 5, dummyY + 4, 10, 8);
    pCtx.fillStyle = PALETTE.gold;
    pCtx.fillRect(dummyX + 8, dummyY + 7, 4, 2);

    // Nhân vật preview
    const ax = 54 + previewState.attackerOffsetX;
    const ay = pGroundY - 36;
    pCtx.fillStyle = "rgba(39,35,63,0.5)";
    pCtx.fillRect(Math.round(ax + 6), pGroundY - 2, 36, 4);
    const frameKey = previewState.activeSkill ? "attack" : (Math.floor(previewState.animTimer * 3.5) % 2 === 0 ? "idle0" : "idle1");
    drawPixelSprite(pCtx, char, frameKey, ax, ay, 3, false);

    // Cột năng lượng / sét
    for (const pl of previewState.pillars) {
      if (pl.delay > 0) continue;
      pCtx.globalAlpha = clamp(pl.timer * 2.2, 0.2, 0.95);
      pCtx.fillStyle = pl.color;
      pCtx.fillRect(pl.x - 10, 0, 20, pGroundY);
      pCtx.fillStyle = "#FFFFFF";
      pCtx.fillRect(pl.x - 4, 0, 8, pGroundY);
    }
    pCtx.globalAlpha = 1;

    // Chiêu bay
    for (const pr of previewState.projectiles) {
      pCtx.fillStyle = pr.color;
      if (pr.type === "beam") {
        pCtx.fillRect(Math.round(pr.x - 42), Math.round(pr.y - 4), 48, 8);
        pCtx.fillStyle = "#FFFFFF";
        pCtx.fillRect(Math.round(pr.x - 36), Math.round(pr.y - 2), 40, 4);
      } else if (pr.type === "wave") {
        pCtx.fillRect(Math.round(pr.x), Math.round(pr.y - 16), 8, 32);
        pCtx.fillRect(Math.round(pr.x + 6), Math.round(pr.y - 10), 6, 20);
      } else {
        pCtx.fillRect(Math.round(pr.x - 6), Math.round(pr.y - 6), 12, 12);
        pCtx.fillStyle = "#FFFFFF";
        pCtx.fillRect(Math.round(pr.x - 2), Math.round(pr.y - 2), 4, 4);
      }
    }

    // Hạt particle
    for (const pt of previewState.particles) {
      pCtx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      pCtx.fillStyle = pt.color;
      pCtx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    pCtx.globalAlpha = 1;

    // Floating damage text
    pCtx.font = "bold 12px Lucida Console, monospace";
    pCtx.textAlign = "center";
    for (const ft of previewState.floatingTexts) {
      pCtx.globalAlpha = clamp(ft.life * 1.4, 0, 1);
      pCtx.fillStyle = PALETTE.shadow;
      pCtx.fillText(ft.text, Math.round(ft.x + 1), Math.round(ft.y + 1));
      pCtx.fillStyle = ft.color;
      pCtx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    pCtx.globalAlpha = 1;

    pCtx.restore();
  }

  // === Vòng lặp chính (requestAnimationFrame + capped deltaTime) ===
  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    draw(ctx);

    if (state === GAME_STATE.MENU && menuView === MENU_VIEW.SELECT) {
      drawPreview();
    }

    requestAnimationFrame(gameLoop);
  }

  // === Khởi chạy ===
  syncSettingsUI();
  setMenuView(MENU_VIEW.HOME);
  requestAnimationFrame((ts) => {
    lastTime = ts;
    gameLoop(ts);
  });
})();
