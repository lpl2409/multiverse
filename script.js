// =====================================================================
// MULTIVERSE PIXEL BATTLE — Giai đoạn 2
// Hệ thống chiến đấu 2D hoàn chỉnh: Doraemon vs Saitama
// Pixel Art từ assets/ (offscreen pixelate + sprite đa khung hình)
// 100 HP | Hit blink | Cooldown | AI 3 mức độ | 2P PvP | Touch Mobile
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
    // Màu nhận diện phụ từ 4 ảnh thật
    doraBlue: "#009FE3",
    doraRed: "#E63928",
    doorPink: "#F279B3",
    cannonGrey: "#4D4B5D",
    saitamaYellow: "#F5D462",
    saitamaRed: "#C0392B",
  };

  // === Kích thước logic (virtual resolution giữ pixel sắc nét) ===
  const LOGIC_W = 480;
  const LOGIC_H = 270;
  const PREVIEW_W = 320;
  const PREVIEW_H = 168;
  const GROUND_Y = 228;
  const MAX_HP = 100;
  const GRAVITY = 520;
  const JUMP_BUFFER_DURATION = 0.14;
  const SAVE_KEY = "multiverse_pixel_save_v1";

  // === 4 trạng thái cốt lõi theo rules.md ===
  const GAME_STATE = {
    MENU: "menu",
    PLAYING: "playing",
    PAUSED: "paused",
    GAME_OVER: "gameover",
  };

  const MENU_VIEW = {
    HOME: "home",
    MODE: "mode",
    SELECT: "select",
    SHOP: "shop",
    SETTINGS: "settings",
  };

  // === Helper toán học ===
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // === Dữ liệu lưu trữ (localStorage) ===
  const defaultSave = {
    coins: 250,
    starterPicked: false,
    starterChar: "doraemon",
    settings: {
      bgmVolume: 60,
      sfxVolume: 80,
      shakeEnabled: true,
    },
    unlockedChars: ["doraemon", "saitama"],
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
        starterPicked: Boolean(parsed.starterPicked),
        starterChar: parsed.starterChar === "saitama" ? "saitama" : "doraemon",
        settings: {
          bgmVolume: clamp(parsed.settings?.bgmVolume ?? 60, 0, 100),
          sfxVolume: clamp(parsed.settings?.sfxVolume ?? 80, 0, 100),
          shakeEnabled: parsed.settings?.shakeEnabled !== false,
        },
        unlockedChars: Array.isArray(parsed.unlockedChars) && parsed.unlockedChars.length
          ? parsed.unlockedChars
          : [...defaultSave.unlockedChars],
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
    tone(freqStart, freqEnd, duration, type = "square", gainScale = 0.13) {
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
    uiClick() { this.tone(520, 740, 0.07, "square", 0.08); },
    uiBack() { this.tone(420, 260, 0.08, "triangle", 0.09); },
    select() { this.tone(440, 880, 0.1, "square", 0.09); },
    jump() { this.tone(250, 520, 0.09, "square", 0.08); },
    cannon(empowered = false) {
      if (empowered) {
        this.tone(320, 120, 0.22, "sawtooth", 0.16);
        setTimeout(() => this.tone(680, 180, 0.14, "square", 0.12), 40);
      } else {
        this.tone(420, 150, 0.12, "square", 0.11);
      }
    },
    shrink() {
      this.tone(920, 320, 0.24, "sine", 0.12);
      setTimeout(() => this.tone(720, 240, 0.18, "triangle", 0.1), 110);
    },
    doorOpen() {
      this.tone(520, 980, 0.14, "triangle", 0.11);
    },
    teleport() {
      this.tone(860, 360, 0.08, "square", 0.11);
      setTimeout(() => this.tone(420, 1180, 0.16, "triangle", 0.12), 60);
    },
    punch() { this.tone(240, 75, 0.1, "sawtooth", 0.13); },
    giantImpact() {
      this.tone(160, 42, 0.34, "sawtooth", 0.19);
      setTimeout(() => this.tone(95, 38, 0.26, "triangle", 0.16), 70);
    },
    flick() {
      this.tone(1040, 260, 0.16, "square", 0.12);
      setTimeout(() => this.tone(520, 140, 0.2, "sawtooth", 0.11), 65);
    },
    hurt() { this.tone(210, 95, 0.09, "square", 0.1); },
    ultimate() {
      this.tone(240, 620, 0.15, "square", 0.11);
      setTimeout(() => this.tone(720, 110, 0.28, "sawtooth", 0.14), 100);
    },
  };

  // === Tải ảnh từ assets/ & offscreen pixelation lọc nền trắng ===
  const assetPixelCache = new Map();

  function loadAndPixelateAsset(key, src, targetW, targetH, whiteThreshold = 232) {
    assetPixelCache.set(key, { canvas: null, img: null, ready: false, tainted: false });
    const img = new Image();
    img.onload = () => {
      try {
        const off = document.createElement("canvas");
        off.width = targetW;
        off.height = targetH;
        const oCtx = off.getContext("2d");
        oCtx.imageSmoothingEnabled = true;

        // Cắt vừa khung giữ tỷ lệ
        const scale = Math.min(targetW / img.width, targetH / img.height);
        const dw = Math.round(img.width * scale);
        const dh = Math.round(img.height * scale);
        const dx = Math.floor((targetW - dw) / 2);
        const dy = Math.floor((targetH - dh) / 2);
        oCtx.drawImage(img, dx, dy, dw, dh);

        // Lọc nền trắng (bọc try/catch phòng trường hợp chạy file:// bị CORS taint)
        const data = oCtx.getImageData(0, 0, targetW, targetH);
        const px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i], g = px[i + 1], b = px[i + 2];
          if (r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold) {
            px[i + 3] = 0;
          }
        }
        oCtx.putImageData(data, 0, 0);
        assetPixelCache.set(key, { canvas: off, img, ready: true, tainted: false });
      } catch {
        assetPixelCache.set(key, { canvas: null, img, ready: true, tainted: true });
      }
    };
    img.onerror = () => {
      assetPixelCache.set(key, { canvas: null, img: null, ready: false, tainted: false });
    };
    img.src = src;
  }

  loadAndPixelateAsset("doraemon", "assets/doraemon.jpg", 36, 36, 232);
  loadAndPixelateAsset("saitama", "assets/saitama.jpg", 36, 36, 232);
  loadAndPixelateAsset("anywhere-door", "assets/anywhere-door.jpg", 24, 34, 230);
  loadAndPixelateAsset("air-cannon", "assets/air-cannon.jpg", 22, 16, 235);

  // === Ma trận Pixel Art chuẩn theo 4 ảnh thật (fallback an toàn + đa khung hình) ===
  const PROP_MATRICES = {
    door: {
      colors: { k: "#27233f", p: "#F279B3", d: "#D85C9A", l: "#FFB3D6", t: "#87C2C4" },
      rows: [
        ".kkkkkkkkkkkk.",
        "kllllllllllllk",
        "kppppppppppppk",
        ".kdkddddddkdk.",
        ".kdkppppppkdk.",
        ".kdkppppppkdk.",
        ".kdkppppppkdk.",
        ".kdkppppppkdk.",
        ".kdkptppppkdk.",
        ".kdkptppppkdk.",
        ".kdkppppppkdk.",
        ".kdkppppppkdk.",
        ".kdkppppppkdk.",
        ".kdkddddddkdk.",
        "kppppppppppppk",
        "kdd.kkkkkk.ddk",
        "kkk........kkk",
      ],
    },
    cannon: {
      colors: { k: "#1D1C26", g: "#4D4B5D", l: "#7A778C", d: "#323040" },
      rows: [
        "..kkkkkk..",
        ".kllllllk.",
        "kggggggggk",
        "kggggggddk",
        "kddddddddk",
        ".kkkkkkkk.",
      ],
    },
    giantFist: {
      colors: { k: "#27233f", r: "#E03125", h: "#FF786B", d: "#9B1D14", y: "#F5D462" },
      rows: [
        "....kkkkkkkkkkkk..",
        "..kkrrrhrhrhrhrrk.",
        ".krrhhhkhhhkhhhkdk",
        "krrrhhhkhhhkhhhkdk",
        "krrryrrkrrrkrrrkdk",
        "krrrrddkdddkdddkdk",
        "krrkrrrrrrrrrrrrk.",
        "krrkddhhhhhrrddrk.",
        "krrkrrrrrrrrrrrdk.",
        ".krrkddddddddddk..",
        "..krrrrrrrrrrrrk..",
        "..kkddddddddddkk..",
        "...kyyyyyyyyyyk...",
        "....kkkkkkkkkk....",
      ],
    },
  };

  function drawMatrix(targetCtx, matrixObj, x, y, scale, flipX = false, alpha = 1) {
    const rows = matrixObj.rows;
    const cols = rows[0].length;
    targetCtx.save();
    targetCtx.globalAlpha = alpha;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < cols; c++) {
        const ch = row[c];
        if (ch === "." || ch === " ") continue;
        const color = matrixObj.colors[ch];
        if (!color) continue;
        targetCtx.fillStyle = color;
        const dc = flipX ? cols - 1 - c : c;
        targetCtx.fillRect(Math.round(x + dc * scale), Math.round(y + r * scale), scale, scale);
      }
    }
    targetCtx.restore();
  }

  // === Dữ liệu 2 nhân vật mặc định: Doraemon & Saitama ===
  const CHARACTERS = [
    {
      id: "doraemon",
      name: "Doraemon",
      universe: "Doraemon",
      role: "Mèo Máy Đa Năng",
      accent: PALETTE.doraBlue,
      speed: 118,
      jumpPower: 295,
      baseScale: 2.8,
      colors: {
        k: "#27233f", // viền
        b: "#009FE3", // xanh Doraemon
        l: "#4FC3F7", // highlight xanh
        w: "#FFFFFF", // trắng mặt/bụng/tay/chân
        r: "#E63928", // đỏ mũi/vòng cổ
        m: "#EC5830", // đỏ cam miệng
        t: "#F59B6A", // lưỡi
        g: "#F7D284", // chuông vàng
        c: "#4D4B5D", // pháo đại bác xám
        s: "#7A778C", // highlight pháo
      },
      skills: {
        basic: {
          name: "Pháo Đại Bác",
          key: "V",
          cooldown: 0.38,
          damage: 7,
          desc: "Không hồi chiêu (nhịp 0.38s). Bắn đạn khí nén tầm xa gây 7 máu (14 máu nếu có Buff x2 từ Cánh cửa thần kỳ).",
          color: PALETTE.light,
          type: "cannon",
        },
        special: {
          name: "Đèn Pin Thu Nhỏ",
          key: "B",
          cooldown: 4.0,
          damage: 0,
          desc: "Hồi 4s. Chiếu tia thu nhỏ làm đối thủ nhỏ lại (~60%) và giảm 50% sức mạnh mọi đòn đánh trong 5s.",
          color: PALETTE.gold,
          type: "shrink",
        },
        ultimate: {
          name: "Cánh Cửa Thần Kỳ",
          key: "N",
          cooldown: 4.5,
          damage: 0,
          desc: "Hồi 4.5s. Bấm 2 lần: Lần 1 tạo cửa hồng mờ di chuyển ngẫu nhiên. Lần 2 dịch chuyển tới cửa & x2 sát thương đòn Pháo kế tiếp (14 máu).",
          color: PALETTE.doorPink,
          type: "door",
        },
      },
      frames: {
        idle0: [
          ".....kkkkkk.....",
          "...kkbbbbbbkk...",
          "..kbblbwwbwwbk..",
          "..kbbwwkwwkwwk..",
          "..kbbwwwrrwwwk..",
          "..kbbwwwwwwwwk..",
          "...kbwwwwwwwwk..",
          "...kkrrrrrrrrk..",
          "..kbbwwwggwwwk..",
          ".kwwbwwwwwwwwbk.",
          ".kwwkbbwwwwbbkk.",
          "..kk.kbb..bbk...",
          ".....kww..wwk...",
          ".....kkk..kkk...",
        ],
        idle1: [
          "................",
          ".....kkkkkk.....",
          "...kkbbbbbbkk...",
          "..kbblbwwbwwbk..",
          "..kbbwwkwwkwwk..",
          "..kbbwwwrrwwwk..",
          "..kbbwwwwwwwwk..",
          "...kbwwwwwwwwk..",
          "...kkrrrrrrrrk..",
          "..kbbwwwggwwwk..",
          ".kwwbwwwwwwwwbk.",
          ".kwwkbbwwwwbbkk.",
          ".....kww..wwk...",
          ".....kkk..kkk...",
        ],
        walk0: [
          ".....kkkkkk.....",
          "...kkbbbbbbkk...",
          "..kbblbwwbwwbk..",
          "..kbbwwkwwkwwk..",
          "..kbbwwwrrwwwk..",
          "..kbbwwwwwwwwk..",
          "...kbwwwwwwwwk..",
          "...kkrrrrrrrrk..",
          "..kbbwwwggwwwk..",
          ".kwwbwwwwwwwwbk.",
          "..kk.kbbwwwwbk..",
          "....kww...bbk...",
          "....kkk...kwwk..",
          "..........kkkk..",
        ],
        walk1: [
          ".....kkkkkk.....",
          "...kkbbbbbbkk...",
          "..kbblbwwbwwbk..",
          "..kbbwwkwwkwwk..",
          "..kbbwwwrrwwwk..",
          "..kbbwwwwwwwwk..",
          "...kbwwwwwwwwk..",
          "...kkrrrrrrrrk..",
          "..kbbwwwggwwwk..",
          ".kwwbwwwwwwwwbk.",
          "..kk.kbbwwwwbk..",
          ".....kbb..kwwk..",
          "....kww...kkk...",
          "....kkk.........",
        ],
        attack: [
          ".....kkkkkk.....",
          "...kkbbbbbbkk...",
          "..kbblbwwbwwbk..",
          "..kbbwwkwwkwwk..",
          "..kbbwwwrrwwwk..",
          "..kbbwwwwwwwwk..",
          "...kbwwwwwwwwk..",
          "...kkrrrrrrrrk..",
          "..kbbwwwggwwwkk.",
          ".kwwbwwwwwwwwsck",
          "..kk.kbbwwwwkcck",
          ".....kbb..bbk...",
          ".....kww..wwk...",
          ".....kkk..kkk...",
        ],
        hurt: [
          "................",
          "....kkkkkk......",
          "..kkbbbbbbkk....",
          ".kbblbwwbwwbk...",
          ".kbbwwkwwkwwk...",
          ".kbbwwwrrwwwk...",
          ".kbbwwwwwwwwk...",
          "..kbwwwwwwwwk...",
          "..kkrrrrrrrrk...",
          ".kbbwwwggwwwk...",
          "kwwbwwwwwwwwbk..",
          ".kk.kbb..bbkww..",
          "....kww..wwk....",
          "....kkk..kkk....",
        ],
      },
    },
    {
      id: "saitama",
      name: "Saitama",
      universe: "One Punch Man",
      role: "Áo Choàng Hói",
      accent: PALETTE.saitamaYellow,
      speed: 124,
      jumpPower: 302,
      baseScale: 2.8,
      colors: {
        k: "#27233f", // viền
        p: "#F2CCB4", // da đầu hói
        h: "#FFE4D1", // bóng đầu trọc
        y: "#F5D462", // áo vàng
        d: "#D4AE3D", // bóng áo vàng
        w: "#EEF3F8", // cổ áo choàng trắng
        s: "#CBD4E0", // bóng cổ áo choàng
        r: "#E03125", // cánh tay găng đỏ & bốt đỏ nổi bật
        g: "#C8A23E", // khóa thắt lưng vàng đồng
        b: "#2B303A", // thắt lưng & nút áo choàng
      },
      skills: {
        basic: {
          name: "Đấm",
          key: "V",
          cooldown: 0.36,
          damage: 7,
          desc: "Không hồi chiêu (nhịp 0.36s). Cú đấm cận chiến nhanh, trúng đối thủ mất 7 máu.",
          color: PALETTE.saitamaRed,
          type: "punch",
        },
        special: {
          name: "Phình To",
          key: "B",
          cooldown: 3.5,
          damage: 14,
          desc: "Hồi 3.5s. Cánh tay kéo dài & nắm đấm phình to x5 vung lên rồi nện vòng cung xuống đất, rung mạnh & gây 14 máu.",
          color: PALETTE.coral,
          type: "giantFist",
        },
        ultimate: {
          name: "Búng Tay",
          key: "N",
          cooldown: 4.5,
          damage: 4,
          desc: "Hồi 4.5s. Tạo sóng âm cực mạnh khiến đối thủ văng xa, mất 4 máu và bị CHOÁNG không thể ra chiêu trong 1.5s.",
          color: PALETTE.gold,
          type: "flick",
        },
      },
      frames: {
        idle0: [
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          "..yybyyyyyybyy..",
          "..ydryyggyyryd..",
          "..rrryyyyyyrrr..",
          "..rr.kbbgbbk.r..",
          "..r..kyy.yyk.r..",
          ".....kdy.ydk....",
          ".....krr.rrk....",
          ".....krr.rrk....",
          ".....kkk.kkk....",
        ],
        idle1: [
          "................",
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          "..yybyyyyyybyy..",
          "..ydryyggyyryd..",
          "..rrryyyyyyrrr..",
          "..rr.kbbgbbk.r..",
          "..r..kyy.yyk.r..",
          ".....krr.rrk....",
          ".....krr.rrk....",
          ".....kkk.kkk....",
        ],
        walk0: [
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          ".yyybyyyyyyby...",
          ".yd.ryyyyyyr....",
          ".r...kbbgbbk....",
          "....kyy..yyk....",
          "...kdy....ydk...",
          "...krr....rrk...",
          "...kkk....rrk...",
          "..........kkk...",
          "................",
        ],
        walk1: [
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          ".yyybyyyyyyby...",
          ".yd.ryyyyyyr....",
          ".r...kbbgbbk....",
          ".....kyy.yyk....",
          "....krr...kdy...",
          "....kkk...krrk..",
          "..........kkkk..",
          "................",
          "................",
        ],
        attack: [
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          ".yyybyyyyyyykk..",
          ".yd.ryyyyyyrrrkk",
          ".r..kbbgbbkrrrrk",
          "....kyy..yykrrk.",
          "....kdy..ydkkk..",
          "...krr....rrk...",
          "...kkk....kkk...",
          "................",
          "................",
        ],
        armCast: [
          ".....kkkkkk.....",
          "....kpphhppk....",
          "....kpkppkpk....",
          "....kppppppk....",
          "...kbwwwwwwbk...",
          "..yybyyyyyyb....",
          "..ydryyggyyk....",
          "..rrryyyyyyk....",
          "..rr.kbbgbbk....",
          "..r..kyy.yyk....",
          ".....kdy.ydk....",
          ".....krr.rrk....",
          ".....krr.rrk....",
          ".....kkk.kkk....",
        ],
        hurt: [
          "................",
          "....kkkkkk......",
          "...kpphhppk.....",
          "...kpkppkpk.....",
          "...kppppppk.....",
          "..kbwwwwwwbk....",
          ".yyybyyyyyybyy..",
          ".yd.ryyyyyyrs...",
          "..r.kbbgbbk.....",
          "....kyy.yyk.....",
          "....krr.rrk.....",
          "...krr...rrk....",
          "...kkk...kkk....",
          "................",
        ],
      },
    },
  ];

  const ARENAS = [
    { id: "sunset_peak", name: "Đỉnh Hoàng Hôn Tím", unlocked: true },
    { id: "clock_tower", name: "Tháp Đồng Hồ Tím", unlocked: false },
    { id: "retro_island", name: "Đảo Pixel Retro", unlocked: false },
    { id: "shadow_forest", name: "Rừng Bóng Đêm", unlocked: false },
  ];

  function getChar(id) {
    return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  }

  function drawFighterSprite(targetCtx, char, frameKey, x, y, scale, flipX = false, flashWhite = false) {
    const matrix = char.frames[frameKey] || char.frames.idle0;
    const rows = matrix.length;
    const cols = matrix[0].length;
    targetCtx.save();
    for (let r = 0; r < rows; r++) {
      const rowStr = matrix[r];
      for (let c = 0; c < cols; c++) {
        const ch = rowStr[c];
        if (ch === "." || ch === " ") continue;
        const color = flashWhite ? "#FFFFFF" : char.colors[ch];
        if (!color) continue;
        targetCtx.fillStyle = color;
        const drawCol = flipX ? cols - 1 - c : c;
        targetCtx.fillRect(
          Math.round(x + drawCol * scale),
          Math.round(y + r * scale),
          Math.ceil(scale),
          Math.ceil(scale)
        );
      }
    }
    targetCtx.restore();
  }

  function drawPixelPortrait(targetCanvas, charId) {
    const tCtx = targetCanvas.getContext("2d");
    tCtx.imageSmoothingEnabled = false;
    tCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

    // Vẽ trực tiếp sprite pixel của nhân vật, căn giữa theo tỉ lệ nguyên sắc nét
    const char = getChar(charId);
    const matrix = char.frames.idle0;
    const rows = matrix.length;
    const cols = matrix[0].length;
    const scale = Math.max(2, Math.floor(Math.min(targetCanvas.width / cols, targetCanvas.height / rows) * 0.88));
    const offsetX = Math.floor((targetCanvas.width - cols * scale) / 2);
    const offsetY = Math.floor((targetCanvas.height - rows * scale) / 2);
    drawFighterSprite(tCtx, char, "idle0", offsetX, offsetY, scale, false, false);
  }

  // === DOM References ===
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const previewCanvas = document.getElementById("previewCanvas");
  const pCtx = previewCanvas.getContext("2d");

  const battleHud = document.getElementById("battleHud");
  const hudP1Name = document.getElementById("hudP1Name");
  const hudP1Tag = document.getElementById("hudP1Tag");
  const hudP1Hp = document.getElementById("hudP1Hp");
  const hudP1HpText = document.getElementById("hudP1HpText");
  const hudP1Cd1 = document.getElementById("hudP1Cd1");
  const hudP1Cd2 = document.getElementById("hudP1Cd2");
  const hudP1Statuses = document.getElementById("hudP1Statuses");

  const hudP2Name = document.getElementById("hudP2Name");
  const hudP2Tag = document.getElementById("hudP2Tag");
  const hudP2Hp = document.getElementById("hudP2Hp");
  const hudP2HpText = document.getElementById("hudP2HpText");
  const hudP2Cd1 = document.getElementById("hudP2Cd1");
  const hudP2Cd2 = document.getElementById("hudP2Cd2");
  const hudP2Statuses = document.getElementById("hudP2Statuses");

  const hudTimer = document.getElementById("hudTimer");
  const stageHint = document.getElementById("stageHint");
  const touchControls = document.getElementById("touchControls");

  const menuScreen = document.getElementById("menuScreen");
  const modeScreen = document.getElementById("modeScreen");
  const selectScreen = document.getElementById("selectScreen");
  const shopScreen = document.getElementById("shopScreen");
  const settingsScreen = document.getElementById("settingsScreen");
  const starterScreen = document.getElementById("starterScreen");
  const starterGrid = document.getElementById("starterGrid");
  const pauseScreen = document.getElementById("pauseScreen");
  const gameOverScreen = document.getElementById("gameOverScreen");
  const gameOverStats = document.getElementById("gameOverStats");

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
  let pickTarget = "p1";
  let selectedP1Id = saveData.starterChar || "doraemon";
  let selectedP2Id = selectedP1Id === "doraemon" ? "saitama" : "doraemon";
  let selectedArenaId = "sunset_peak";
  let previewSkillKey = "basic";

  let lastTime = 0;
  let worldTime = 0;
  let mainShakeTime = 0;
  let mainShakeMag = 0;

  // Background parallax
  const stars = Array.from({ length: 44 }, (_, i) => ({
    x: (i * 73) % LOGIC_W,
    y: (i * 31) % 130,
    size: i % 5 === 0 ? 2 : 1,
    phase: i * 0.9,
  }));
  const clouds = [
    { x: 30, y: 44, w: 68, h: 12, speed: 6 },
    { x: 190, y: 28, w: 86, h: 14, speed: 4.2 },
    { x: 350, y: 60, w: 58, h: 10, speed: 7.5 },
    { x: 110, y: 84, w: 52, h: 9, speed: 5.1 },
  ];
  const ambientParticles = Array.from({ length: 20 }, (_, i) => ({
    x: (i * 41) % LOGIC_W,
    y: (i * 29) % LOGIC_H,
    vx: -6 - (i % 4) * 3,
    vy: -4 - (i % 3) * 2,
    size: i % 3 === 0 ? 2 : 1,
    color: i % 2 === 0 ? PALETTE.gold : PALETTE.peach,
  }));

  // === Biến trận đấu (reset sạch 100% mỗi trận) ===
  let fighters = [];
  let projectiles = [];
  let beams = [];
  let giantFists = [];
  let sonicWaves = [];
  let anywhereDoors = [];
  let meleeEffects = [];
  let particles = [];
  let floatingTexts = [];
  let matchTimer = 99;
  let aiThinkTimer = 0;
  let aiDoorDelay = 0;
  let aiAction = { move: 0, jump: false };

  // === Mini-canvas Preview Skill State ===
  const previewState = {
    animTimer: 0,
    skillTimer: 0,
    activeSkill: null,
    attackerOffsetX: 0,
    dummyScale: 1,
    dummyShrinkTimer: 0,
    dummyStunTimer: 0,
    dummyShake: 0,
    dummyFlash: 0,
    dummyOffsetX: 0,
    shakeTime: 0,
    shakeMag: 0,
    door: null,
    buffDouble: false,
    giantFist: null,
    projectiles: [],
    beams: [],
    sonicWaves: [],
    particles: [],
    floatingTexts: [],
  };

  // === Resize Canvas theo devicePixelRatio ===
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

  // === Rung màn hình (tôn trọng Cài đặt) ===
  function triggerMainShake(magnitude = 5, duration = 0.16) {
    if (!saveData.settings.shakeEnabled) return;
    mainShakeMag = Math.max(mainShakeMag, magnitude);
    mainShakeTime = Math.max(mainShakeTime, duration);
    if (navigator.vibrate) {
      try { navigator.vibrate(Math.round(duration * 1000 * 0.5)); } catch {}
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
    starterScreen.classList.add("hidden");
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
    touchControls.classList.add("hidden");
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

  function showStarterPicker() {
    hideAllScreens();
    starterGrid.innerHTML = "";

    ["doraemon", "saitama"].forEach((charId) => {
      const char = getChar(charId);
      const card = document.createElement("div");
      card.className = "starter-card";

      const portrait = document.createElement("canvas");
      portrait.width = 84;
      portrait.height = 84;
      portrait.className = "starter-portrait";
      drawPixelPortrait(portrait, charId);

      const title = document.createElement("h3");
      title.textContent = char.name.toUpperCase();

      const skillsBox = document.createElement("div");
      skillsBox.className = "starter-skills";
      skillsBox.innerHTML = `
        <div><strong>V:</strong> ${char.skills.basic.name} (${char.skills.basic.damage} HP)</div>
        <div><strong>B:</strong> ${char.skills.special.name}</div>
        <div><strong>N:</strong> ${char.skills.ultimate.name}</div>
      `;

      const pickBtn = document.createElement("button");
      pickBtn.type = "button";
      pickBtn.className = charId === "doraemon" ? "px-btn px-btn-primary" : "px-btn px-btn-gold";
      pickBtn.textContent = `CHỌN ${char.name.toUpperCase()}`;
      pickBtn.addEventListener("click", () => {
        AudioFX.ultimate();
        saveData.starterPicked = true;
        saveData.starterChar = charId;
        selectedP1Id = charId;
        selectedP2Id = charId === "doraemon" ? "saitama" : "doraemon";
        persistSave();
        setMenuView(MENU_VIEW.HOME);
      });

      card.appendChild(portrait);
      card.appendChild(title);
      card.appendChild(skillsBox);
      card.appendChild(pickBtn);
      starterGrid.appendChild(card);
    });

    starterScreen.classList.remove("hidden");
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
      drawPixelPortrait(thumb, char.id);

      const info = document.createElement("div");
      info.className = "char-info";
      info.innerHTML = `
        <span class="char-uni">${char.universe}</span>
        <span class="char-name">${char.name}</span>
        <span class="char-title">${char.role} · 100 HP</span>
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
        if (pickTarget === "p1") selectedP1Id = char.id;
        else selectedP2Id = char.id;
        renderSelectUI();
        triggerSkillPreview(previewSkillKey, false);
      });
      charGridEl.appendChild(card);
    });

    arenaGridEl.innerHTML = "";
    ARENAS.forEach((arena) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "arena-card";
      if (arena.id === selectedArenaId) btn.classList.add("active");
      if (!arena.unlocked) btn.classList.add("locked");
      btn.innerHTML = `<span>${arena.name}</span><span>${arena.unlocked ? "✓" : "🔒"}</span>`;
      btn.addEventListener("click", () => {
        if (!arena.unlocked) { AudioFX.uiBack(); return; }
        AudioFX.uiClick();
        selectedArenaId = arena.id;
        renderSelectUI();
      });
      arenaGridEl.appendChild(btn);
    });

    const activeChar = getChar(pickTarget === "p1" ? selectedP1Id : selectedP2Id);
    previewUniverse.textContent = activeChar.universe.toUpperCase();
    previewName.textContent = activeChar.name;
    previewRole.textContent = `${activeChar.role} · 100 HP`;
    skillNameBasic.textContent = `${activeChar.skills.basic.name}`;
    skillNameSpecial.textContent = `${activeChar.skills.special.name}`;
    skillNameUltimate.textContent = `${activeChar.skills.ultimate.name}`;
    previewDesc.textContent = activeChar.skills[previewSkillKey].desc;

    document.querySelectorAll(".skill-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.skill === previewSkillKey);
    });

    matchP1Name.textContent = getChar(selectedP1Id).name;
    matchP2Name.textContent = getChar(selectedP2Id).name;
  }

  // === Preview Skill trên mini-canvas (sát 100% chiêu thật) ===
  function spawnPreviewParticles(x, y, color, count, speed = 75) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      previewState.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        size: Math.random() > 0.4 ? 3 : 2,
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

    previewState.activeSkill = { key: skillKey, type: skill.type };
    previewState.skillTimer = skillKey === "ultimate" ? 1.15 : 0.75;
    previewState.projectiles = [];
    previewState.beams = [];
    previewState.sonicWaves = [];
    previewState.giantFist = null;
    previewState.attackerOffsetX = 0;

    previewDesc.textContent = skill.desc;
    previewSkillToast.textContent = `${skill.name}${skill.damage ? ` · ${skill.damage} HP` : ""}`;
    document.querySelectorAll(".skill-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.skill === skillKey);
    });

    if (skill.type === "cannon") {
      const empowered = previewState.buffDouble;
      previewState.buffDouble = false;
      if (playSound) AudioFX.cannon(empowered);
      previewState.projectiles.push({
        x: 98, y: 108, vx: empowered ? 245 : 210,
        r: empowered ? 10 : 6,
        empowered,
        dmg: empowered ? 14 : 7,
      });
    } else if (skill.type === "shrink") {
      if (playSound) AudioFX.shrink();
      previewState.beams.push({ x: 96, y: 106, w: 150, timer: 0.36, hit: false });
    } else if (skill.type === "door") {
      if (!previewState.door) {
        if (playSound) AudioFX.doorOpen();
        previewState.door = { x: 145, y: 92, vx: 72, vy: 28, timer: 4.5 };
        previewState.floatingTexts.push({ x: 150, y: 78, text: "BẤM N LẦN 2!", color: PALETTE.doorPink, life: 1.0 });
      } else {
        if (playSound) AudioFX.teleport();
        spawnPreviewParticles(previewState.door.x + 12, previewState.door.y + 18, PALETTE.doorPink, 14, 80);
        previewState.attackerOffsetX = Math.max(0, previewState.door.x - 54);
        previewState.door = null;
        previewState.buffDouble = true;
        previewState.floatingTexts.push({ x: 120, y: 74, text: "BUFF x2 (14 HP)!", color: PALETTE.gold, life: 1.05 });
        triggerPreviewShake(3.2, 0.12);
      }
    } else if (skill.type === "punch") {
      if (playSound) AudioFX.punch();
      previewState.attackerOffsetX = 114;
      previewState.dummyShake = 0.2;
      previewState.dummyFlash = 0.15;
      spawnPreviewParticles(230, 108, PALETTE.saitamaRed, 12, 85);
      previewState.floatingTexts.push({ x: 230, y: 80, text: "-7", color: PALETTE.gold, life: 0.75 });
      triggerPreviewShake(3.4, 0.12);
    } else if (skill.type === "giantFist") {
      if (playSound) AudioFX.ultimate();
      const sxPreview = 50 + previewState.attackerOffsetX + 44.8 * 0.78;
      const distPreview = Math.abs(232 - sxPreview);
      previewState.giantFist = {
        elapsed: 0,
        slamDur: 0.95,
        impactDur: 0.35,
        facing: 1,
        dynamicReach: clamp(distPreview, 48, 220),
        hasHit: false,
        landed: false,
      };
    } else if (skill.type === "flick") {
      if (playSound) AudioFX.flick();
      previewState.sonicWaves.push({ originX: 96, x: 96, y: 106, vx: 225, dir: 1, r: 8, hit: false });
    }
  }

  // === Tạo Fighter & Reset trận đấu sạch sẽ 100% ===
  function createFighter(id, charId, x, facing) {
    const ch = getChar(charId);
    return {
      id,
      charId: ch.id,
      x,
      y: GROUND_Y - 40,
      vx: 0,
      vy: 0,
      baseW: 40,
      baseH: 40,
      facing,
      grounded: true,
      hp: MAX_HP,
      maxHp: MAX_HP,
      basicCd: 0,
      skill1Cd: 0,
      skill2Cd: 0,
      attackAnimTimer: 0,
      hurtTimer: 0,
      blinkTimer: 0,
      stunTimer: 0,
      shrinkTimer: 0,
      jumpBufferTimer: 0,
      buffDoubleShot: false,
      animTime: 0,
      // Thống kê
      damageDealt: 0,
      hitsLanded: 0,
    };
  }

  function getFighterRect(f) {
    const scale = f.shrinkTimer > 0 ? 0.6 : 1.0;
    const w = f.baseW * scale;
    const h = f.baseH * scale;
    return {
      x: f.x + (f.baseW - w) / 2,
      y: f.y + (f.baseH - h),
      w,
      h,
      scale,
    };
  }

  function resetMatch() {
    fighters = [
      createFighter("p1", selectedP1Id, 96, 1),
      createFighter("p2", selectedP2Id, LOGIC_W - 136, -1),
    ];
    projectiles = [];
    beams = [];
    giantFists = [];
    sonicWaves = [];
    anywhereDoors = [];
    meleeEffects = [];
    particles = [];
    floatingTexts = [];
    matchTimer = 99;
    aiThinkTimer = 0;
    aiDoorDelay = 0;
    aiAction = { move: 0, jump: false };
    mainShakeTime = 0;
    mainShakeMag = 0;

    hudP1Name.textContent = getChar(selectedP1Id).name.toUpperCase();
    hudP1Tag.textContent = "P1";
    hudP2Name.textContent = getChar(selectedP2Id).name.toUpperCase();
    hudP2Tag.textContent = gameMode === "cpu" ? "CPU" : "P2";
    syncBattleHUD();
  }

  function startMatch() {
    AudioFX.ultimate();
    resetMatch();
    hideAllScreens();
    battleHud.classList.remove("hidden");
    stageHint.classList.remove("hidden");
    touchControls.classList.remove("hidden");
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

  function finishMatch(winnerIndex) {
    if (state === GAME_STATE.GAME_OVER) return;
    state = GAME_STATE.GAME_OVER;
    touchControls.classList.add("hidden");
    const p1 = fighters[0];
    const p2 = fighters[1];
    const p1Name = getChar(p1.charId).name;
    const p2Name = getChar(p2.charId).name;

    let title = "HÒA NHAU!";
    if (winnerIndex === 0) title = `${p1Name.toUpperCase()} (P1) CHIẾN THẮNG!`;
    if (winnerIndex === 1) title = `${p2Name.toUpperCase()} (${gameMode === "cpu" ? "CPU" : "P2"}) CHIẾN THẮNG!`;

    document.getElementById("winnerTitle").textContent = title;
    document.getElementById("gameOverMsg").textContent = `Còn lại ${Math.ceil(matchTimer)}s · Reset sạch 100% khi bấm Chơi lại.`;
    gameOverStats.innerHTML = `
      <div class="go-stat-box"><span>P1 · ${p1Name}</span><strong>${p1.damageDealt} DMG · ${p1.hitsLanded} đòn</strong></div>
      <div class="go-stat-box"><span>${gameMode === "cpu" ? "CPU" : "P2"} · ${p2Name}</span><strong>${p2.damageDealt} DMG · ${p2.hitsLanded} đòn</strong></div>
    `;
    hideAllScreens();
    gameOverScreen.classList.remove("hidden");
    AudioFX.ultimate();
  }

  // === Hệ thống sát thương, hiệu ứng trúng đòn & trạng thái ===
  function spawnParticles(x, y, color, count = 10, speed = 80) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const spd = speed * (0.4 + Math.random() * 0.8);
      particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 24,
        size: Math.random() > 0.45 ? 3 : 2,
        life: 0.28 + Math.random() * 0.26,
        maxLife: 0.54,
        color,
      });
    }
  }

  function addFloatingText(x, y, text, color = PALETTE.gold) {
    floatingTexts.push({ x, y, text, color, life: 0.82, maxLife: 0.82 });
  }

  function applyDamage(attacker, defender, rawDamage, knockX = 0, knockY = -60, labelOverride = null) {
    const dmgScale = attacker.shrinkTimer > 0 ? 0.5 : 1.0;
    const finalDamage = Math.max(1, Math.round(rawDamage * dmgScale));

    defender.hp = Math.max(0, defender.hp - finalDamage);
    defender.hurtTimer = 0.24;
    defender.blinkTimer = 0.46;
    if (knockX !== 0) defender.vx = knockX;
    if (knockY < 0 && defender.grounded) {
      defender.vy = knockY;
      defender.grounded = false;
    } else if (knockY < -110) {
      defender.vy = knockY;
      defender.grounded = false;
    }

    attacker.damageDealt += finalDamage;
    attacker.hitsLanded += 1;

    const dr = getFighterRect(defender);
    const dmgText = labelOverride || (dmgScale < 1 ? `-${finalDamage} (50%)` : `-${finalDamage}`);
    addFloatingText(dr.x + dr.w / 2, dr.y - 6, dmgText, finalDamage >= 14 ? PALETTE.gold : PALETTE.peach);
    spawnParticles(dr.x + dr.w / 2, dr.y + dr.h / 2, PALETTE.coral, finalDamage >= 14 ? 14 : 8, 88);
    AudioFX.hurt();
    triggerMainShake(finalDamage >= 20 ? 7.5 : finalDamage >= 14 ? 4.5 : 2.6, finalDamage >= 20 ? 0.22 : 0.12);

    if (defender.hp <= 0) {
      finishMatch(attacker.id === "p1" ? 0 : 1);
    }
  }

  // === Thực thi 3 kỹ năng thật cho Doraemon & Saitama ===
  function executeBasic(f) {
    if (f.stunTimer > 0 || f.basicCd > 0) return false;
    const char = getChar(f.charId);
    f.basicCd = char.skills.basic.cooldown;
    f.attackAnimTimer = 0.2;

    const rect = getFighterRect(f);
    if (f.charId === "doraemon") {
      // Pháo đại bác (7 dmg, 14 dmg nếu có Buff x2 từ Cánh cửa thần kỳ)
      const empowered = f.buffDoubleShot;
      f.buffDoubleShot = false;
      const dmg = empowered ? 14 : 7;
      AudioFX.cannon(empowered);
      projectiles.push({
        ownerId: f.id,
        x: f.facing > 0 ? rect.x + rect.w + 4 : rect.x - (empowered ? 16 : 10),
        y: rect.y + rect.h * 0.45,
        vx: f.facing * (empowered ? 240 : 205),
        r: empowered ? 9 : 5.5,
        dmg,
        empowered,
        life: 2.0,
        hit: false,
      });
      if (empowered) {
        addFloatingText(rect.x + rect.w / 2, rect.y - 14, "PHÁO x2!", PALETTE.gold);
        triggerMainShake(3.2, 0.11);
      }
      return true;
    } else {
      // Saitama: Đấm cận chiến (11 dmg)
      AudioFX.punch();
      const range = 34 * rect.scale;
      const hitRect = {
        x: f.facing > 0 ? rect.x + rect.w - 4 : rect.x - range + 4,
        y: rect.y + 4,
        w: range,
        h: rect.h - 4,
      };
      meleeEffects.push({
        x: hitRect.x + hitRect.w / 2,
        y: hitRect.y + hitRect.h / 2,
        dir: f.facing,
        color: PALETTE.saitamaRed,
        timer: 0.14,
      });
      const target = fighters[f.id === "p1" ? 1 : 0];
      if (rectsOverlap(hitRect, getFighterRect(target))) {
        applyDamage(f, target, 7, f.facing * 120, -70);
      }
      return true;
    }
  }

  function executeSkill1(f) {
    if (f.stunTimer > 0 || f.skill1Cd > 0) return false;
    const char = getChar(f.charId);
    f.skill1Cd = char.skills.special.cooldown;
    f.attackAnimTimer = 0.28;
    const rect = getFighterRect(f);
    const target = fighters[f.id === "p1" ? 1 : 0];

    if (f.charId === "doraemon") {
      // Đèn pin thu nhỏ: tia sáng chiếu về phía trước, trúng giảm size ~60% & -50% DMG trong 5s
      AudioFX.shrink();
      const beamW = 210;
      const beamX = f.facing > 0 ? rect.x + rect.w : rect.x - beamW;
      beams.push({
        ownerId: f.id,
        x: beamX,
        y: rect.y + rect.h * 0.35,
        w: beamW,
        h: Math.max(12, rect.h * 0.45),
        timer: 0.36,
        hit: false,
      });
      return true;
    } else {
      // Saitama: Phình to — vung vòng cung 1 mạch tự co giãn theo khoảng cách giữa 2 người chơi (14 dmg)
      AudioFX.ultimate();
      f.attackAnimTimer = 1.3;
      const targetRect = getFighterRect(target);
      const targetCenterX = targetRect.x + targetRect.w / 2;
      const facing = targetCenterX >= rect.x + rect.w / 2 ? 1 : -1;
      const shoulderX = rect.x + rect.w * (facing > 0 ? 0.78 : 0.22);
      const dist = Math.abs(targetCenterX - shoulderX);
      const dynamicReach = clamp(dist, 48, 220);
      // Xóa đòn cũ của chính fighter nếu còn sót
      giantFists = giantFists.filter((g) => g.ownerId !== f.id);
      giantFists.push({
        ownerId: f.id,
        facing,
        elapsed: 0,
        slamDur: 0.95,
        impactDur: 0.35,
        dynamicReach,
        hasHit: false,
        landed: false,
        cx: shoulderX,
        cy: rect.y + rect.h * 0.42,
        scale: 1.4,
        fistAngle: 0,
      });
      f.facing = facing;
      addFloatingText(clamp(shoulderX + facing * dynamicReach, 40, LOGIC_W - 40), 48, "PHÌNH TO!", PALETTE.gold);
      return true;
    }
  }

  function executeSkill2(f) {
    if (f.stunTimer > 0) return false;
    const char = getChar(f.charId);
    const rect = getFighterRect(f);

    if (f.charId === "doraemon") {
      // Cánh cửa thần kỳ: bấm 2 lần
      const existingDoor = anywhereDoors.find((d) => d.ownerId === f.id);
      if (existingDoor) {
        // Lần 2: Teleport ngay tới cửa + Buff x2 cho đòn Pháo kế tiếp
        AudioFX.teleport();
        spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, PALETTE.doorPink, 14, 90);
        f.x = clamp(existingDoor.x, 12, LOGIC_W - f.baseW - 12);
        f.y = clamp(existingDoor.y, 64, GROUND_Y - f.baseH);
        f.vy = 0;
        f.grounded = f.y >= GROUND_Y - f.baseH - 1;
        f.buffDoubleShot = true;
        f.skill2Cd = char.skills.ultimate.cooldown;
        anywhereDoors = anywhereDoors.filter((d) => d !== existingDoor);
        spawnParticles(f.x + f.baseW / 2, f.y + f.baseH / 2, PALETTE.gold, 16, 95);
        addFloatingText(f.x + f.baseW / 2, f.y - 10, "BUFF x2 PHÁO!", PALETTE.gold);
        triggerMainShake(3.8, 0.14);
        return true;
      }

      if (f.skill2Cd > 0) return false;
      // Lần 1: Mở cánh cửa hồng mờ di chuyển ngẫu nhiên
      AudioFX.doorOpen();
      const startX = clamp(LOGIC_W * 0.5 + (Math.random() - 0.5) * 160, 28, LOGIC_W - 60);
      const startY = clamp(GROUND_Y - 88 - Math.random() * 48, 68, GROUND_Y - 46);
      anywhereDoors.push({
        ownerId: f.id,
        x: startX,
        y: startY,
        vx: (Math.random() > 0.5 ? 1 : -1) * 95,
        vy: (Math.random() > 0.5 ? 1 : -1) * 48,
        changeTimer: 0.9,
        timer: 5.0,
      });
      addFloatingText(f.x + rect.w / 2, rect.y - 12, "BẤM N LẦN 2!", PALETTE.doorPink);
      return true;
    } else {
      // Saitama: Búng tay — đường khói sóng âm chạy thẳng, knockback mạnh, 4 dmg, choáng 1.5s
      if (f.skill2Cd > 0) return false;
      f.skill2Cd = char.skills.ultimate.cooldown;
      f.attackAnimTimer = 0.25;
      AudioFX.flick();
      const ox = f.facing > 0 ? rect.x + rect.w : rect.x;
      sonicWaves.push({
        ownerId: f.id,
        originX: ox,
        x: ox,
        y: rect.y + rect.h * 0.45,
        vx: f.facing * 265,
        dir: f.facing,
        r: 10,
        hit: false,
        life: 1.5,
      });
      return true;
    }
  }

  // === Cập nhật HUD chiến đấu ===
  function syncBattleHUD() {
    if (!fighters.length) return;
    const [p1, p2] = fighters;
    const c1 = getChar(p1.charId);
    const c2 = getChar(p2.charId);

    hudP1Hp.style.width = `${(p1.hp / MAX_HP) * 100}%`;
    hudP1HpText.textContent = `${p1.hp}/${MAX_HP}`;
    hudP1Cd1.style.width = `${(1 - p1.skill1Cd / c1.skills.special.cooldown) * 100}%`;
    hudP1Cd2.style.width = `${(1 - p1.skill2Cd / c1.skills.ultimate.cooldown) * 100}%`;

    hudP2Hp.style.width = `${(p2.hp / MAX_HP) * 100}%`;
    hudP2HpText.textContent = `${p2.hp}/${MAX_HP}`;
    hudP2Cd1.style.width = `${(1 - p2.skill1Cd / c2.skills.special.cooldown) * 100}%`;
    hudP2Cd2.style.width = `${(1 - p2.skill2Cd / c2.skills.ultimate.cooldown) * 100}%`;

    hudP1Statuses.innerHTML = buildStatusHtml(p1);
    hudP2Statuses.innerHTML = buildStatusHtml(p2);
    hudTimer.textContent = String(Math.max(0, Math.ceil(matchTimer)));
  }

  function buildStatusHtml(f) {
    const out = [];
    if (f.stunTimer > 0) out.push(`<span class="st-badge st-stun">CHOÁNG ${f.stunTimer.toFixed(1)}s</span>`);
    if (f.shrinkTimer > 0) out.push(`<span class="st-badge st-shrink">NHỎ ${f.shrinkTimer.toFixed(1)}s</span>`);
    if (f.buffDoubleShot) out.push(`<span class="st-badge st-buff">x2 PHÁO</span>`);
    if (anywhereDoors.some((d) => d.ownerId === f.id)) out.push(`<span class="st-badge st-door">CỬA MỞ</span>`);
    return out.join("");
  }

  // === Gắn sự kiện UI ===
  document.getElementById("btnMenuPlay").addEventListener("click", () => { AudioFX.uiClick(); setMenuView(MENU_VIEW.MODE); });
  document.getElementById("btnMenuShop").addEventListener("click", () => { AudioFX.uiClick(); setMenuView(MENU_VIEW.SHOP); });
  document.getElementById("btnMenuSettings").addEventListener("click", () => { AudioFX.uiClick(); setMenuView(MENU_VIEW.SETTINGS); });

  document.getElementById("btnModeBack").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });
  document.getElementById("btnSelectBack").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.MODE); });
  document.getElementById("btnShopBack").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });
  document.getElementById("btnSettingsBack").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });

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
    btn.addEventListener("click", () => triggerSkillPreview(btn.dataset.skill, true));
  });

  document.getElementById("btnStartMatch").addEventListener("click", startMatch);

  // Settings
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
    AudioFX.giantImpact();
    triggerMainShake(6, 0.18);
  });

  // Pause & Game Over
  document.getElementById("pauseBtn").addEventListener("click", togglePause);
  document.getElementById("restartBtn").addEventListener("click", startMatch);
  document.getElementById("hudMenuBtn").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });
  document.getElementById("btnResume").addEventListener("click", togglePause);
  document.getElementById("btnPauseRestart").addEventListener("click", startMatch);
  document.getElementById("btnPauseSelect").addEventListener("click", () => { AudioFX.uiClick(); setMenuView(MENU_VIEW.SELECT); });
  document.getElementById("btnPauseMenu").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });

  document.getElementById("btnGoReplay").addEventListener("click", startMatch);
  document.getElementById("btnGoSelect").addEventListener("click", () => { AudioFX.uiClick(); setMenuView(MENU_VIEW.SELECT); });
  document.getElementById("btnGoMenu").addEventListener("click", () => { AudioFX.uiBack(); setMenuView(MENU_VIEW.HOME); });

  // === Quản lý Input (Phím + Touch Mobile) ===
  const keys = new Set();
  const touchState = { left: false, right: false };
  const PREVENT_KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "spacebar"]);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (PREVENT_KEYS.has(k)) e.preventDefault();
    const isRepeat = e.repeat;
    keys.add(k);

    if (k === "p" && !isRepeat && (state === GAME_STATE.PLAYING || state === GAME_STATE.PAUSED)) {
      togglePause();
      return;
    }
    if (k === "r" && !isRepeat && (state === GAME_STATE.PLAYING || state === GAME_STATE.GAME_OVER)) {
      startMatch();
      return;
    }

    if (state !== GAME_STATE.PLAYING || isRepeat) return;
    const p1 = fighters[0];
    const p2 = fighters[1];

    // P1 nhảy buffer (W / Space / ↑ khi đấu AI) & kỹ năng: V / B / N
    if (k === "w" || k === " " || (gameMode === "cpu" && k === "arrowup")) {
      p1.jumpBufferTimer = JUMP_BUFFER_DURATION;
    }
    if (k === "v") executeBasic(p1);
    if (k === "b") executeSkill1(p1);
    if (k === "n") executeSkill2(p1);

    // P2 nhảy buffer (↑) & kỹ năng (2P PvP): J / K / L
    if (gameMode === "pvp") {
      if (k === "arrowup") p2.jumpBufferTimer = JUMP_BUFFER_DURATION;
      if (k === "j") executeBasic(p2);
      if (k === "k") executeSkill1(p2);
      if (k === "l") executeSkill2(p2);
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  });

  function bindTouchHold(el, field) {
    const on = (e) => { e.preventDefault(); touchState[field] = true; el.classList.add("pressed"); };
    const off = (e) => { e.preventDefault(); touchState[field] = false; el.classList.remove("pressed"); };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("pointerleave", off);
  }
  bindTouchHold(document.getElementById("tLeft"), "left");
  bindTouchHold(document.getElementById("tRight"), "right");

  document.getElementById("tJump").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state === GAME_STATE.PLAYING) {
      fighters[0].jumpBufferTimer = JUMP_BUFFER_DURATION;
    }
  });
  document.getElementById("tV").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state === GAME_STATE.PLAYING) executeBasic(fighters[0]);
  });
  document.getElementById("tB").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state === GAME_STATE.PLAYING) executeSkill1(fighters[0]);
  });
  document.getElementById("tN").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state === GAME_STATE.PLAYING) executeSkill2(fighters[0]);
  });

  // === AI 3 mức độ (Dễ / Thường / Khó) ===
  function updateAI(dt) {
    const ai = fighters[1];
    const target = fighters[0];
    if (ai.stunTimer > 0) {
      aiAction = { move: 0, jump: false };
      return;
    }

    const cfg = aiDifficulty === "easy"
      ? { interval: 0.48, skillChance: 0.16, dodgeChance: 0.12 }
      : aiDifficulty === "hard"
      ? { interval: 0.14, skillChance: 0.52, dodgeChance: 0.55 }
      : { interval: 0.26, skillChance: 0.32, dodgeChance: 0.32 };

    // Xử lý bấm N lần 2 cho Cánh cửa thần kỳ
    const activeDoor = anywhereDoors.find((d) => d.ownerId === ai.id);
    if (activeDoor) {
      aiDoorDelay -= dt;
      if (aiDoorDelay <= 0) {
        executeSkill2(ai);
        // Sau khi teleport cố bắn đòn Pháo x2
        setTimeout(() => {
          if (state === GAME_STATE.PLAYING && fighters[1]?.id === ai.id) executeBasic(ai);
        }, 120);
      }
    }

    aiThinkTimer -= dt;
    if (aiThinkTimer > 0) return;
    aiThinkTimer = cfg.interval;

    const dx = target.x - ai.x;
    const dist = Math.abs(dx);
    ai.facing = dx >= 0 ? 1 : -1;

    // Di chuyển hợp lý theo chất tướng
    if (ai.charId === "doraemon") {
      if (dist < 105) aiAction.move = dx > 0 ? -1 : 1;
      else if (dist > 205) aiAction.move = dx > 0 ? 1 : -1;
      else aiAction.move = Math.random() < 0.35 ? 0 : (dx > 0 ? 1 : -1);
    } else {
      aiAction.move = dist > 26 ? (dx > 0 ? 1 : -1) : 0;
    }

    // Né đạn bay tới
    const incoming = projectiles.some((p) => p.ownerId !== ai.id && Math.abs(p.x - ai.x) < 62);
    aiAction.jump = incoming && Math.random() < cfg.dodgeChance;

    // Dùng chiêu
    const r = Math.random();
    if (ai.charId === "doraemon") {
      if (dist < 195 && ai.skill1Cd <= 0 && r < cfg.skillChance) executeSkill1(ai);
      else if (!activeDoor && ai.skill2Cd <= 0 && r < cfg.skillChance * 0.65) {
        if (executeSkill2(ai)) {
          aiDoorDelay = aiDifficulty === "hard" ? 0.65 : aiDifficulty === "easy" ? 1.55 : 1.05;
        }
      } else if (dist < 280 && r < 0.72) executeBasic(ai);
    } else {
      if (dist < 165 && ai.skill1Cd <= 0 && r < cfg.skillChance) executeSkill1(ai);
      else if (dist < 210 && ai.skill2Cd <= 0 && r < cfg.skillChance * 0.85) executeSkill2(ai);
      else if (dist < 46 && r < 0.82) executeBasic(ai);
    }
  }

  // === Vòng lặp UPDATE ===
  function update(dt) {
    worldTime += dt;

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

    if (state === GAME_STATE.MENU && menuView === MENU_VIEW.SELECT) {
      updatePreview(dt);
    }

    // Tuyệt đối không chạy logic trận đấu khi không ở PLAYING
    if (state !== GAME_STATE.PLAYING) return;

    // Đếm ngược thời gian trận đấu
    matchTimer = Math.max(0, matchTimer - dt);
    if (matchTimer <= 0) {
      const winner = fighters[0].hp > fighters[1].hp ? 0 : fighters[1].hp > fighters[0].hp ? 1 : -1;
      finishMatch(winner);
      return;
    }

    // Cập nhật AI khi 1P vs CPU
    if (gameMode === "cpu") updateAI(dt);

    // Cập nhật điều khiển & vật lý 2 chiến binh
    fighters.forEach((f, idx) => {
      const ch = getChar(f.charId);
      f.animTime += dt;
      f.basicCd = Math.max(0, f.basicCd - dt);
      f.skill1Cd = Math.max(0, f.skill1Cd - dt);
      f.skill2Cd = Math.max(0, f.skill2Cd - dt);
      f.attackAnimTimer = Math.max(0, f.attackAnimTimer - dt);
      f.hurtTimer = Math.max(0, f.hurtTimer - dt);
      f.blinkTimer = Math.max(0, f.blinkTimer - dt);
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      f.shrinkTimer = Math.max(0, f.shrinkTimer - dt);
      f.jumpBufferTimer = Math.max(0, f.jumpBufferTimer - dt);

      let move = 0;
      let wantJump = false;

      if (f.stunTimer <= 0) {
        if (idx === 0) {
          const left = keys.has("a") || touchState.left || (gameMode === "cpu" && keys.has("arrowleft"));
          const right = keys.has("d") || touchState.right || (gameMode === "cpu" && keys.has("arrowright"));
          if (left) move -= 1;
          if (right) move += 1;
          wantJump = keys.has("w") || keys.has(" ") || (gameMode === "cpu" && keys.has("arrowup"));
        } else if (gameMode === "pvp") {
          if (keys.has("arrowleft")) move -= 1;
          if (keys.has("arrowright")) move += 1;
          wantJump = keys.has("arrowup");
        } else {
          move = aiAction.move;
          wantJump = aiAction.jump;
          aiAction.jump = false;
        }
      }

      if (f.hurtTimer <= 0 && f.stunTimer <= 0) {
        const targetVx = move * ch.speed;
        f.vx += (targetVx - f.vx) * Math.min(1, dt * 16);
        if (move !== 0) f.facing = move > 0 ? 1 : -1;
      } else {
        // Ma sát khi bị đẩy lùi / choáng
        f.vx *= Math.pow(0.08, dt);
      }

      if ((wantJump || f.jumpBufferTimer > 0) && f.grounded && f.stunTimer <= 0) {
        f.vy = -ch.jumpPower;
        f.grounded = false;
        f.jumpBufferTimer = 0;
        AudioFX.jump();
      }

      f.vy += GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Chặn biên an toàn (không xuyên tường/nền/trần)
      f.x = clamp(f.x, 8, LOGIC_W - f.baseW - 8);
      if (f.y < 12) {
        f.y = 12;
        if (f.vy < 0) f.vy = 0;
      }
      if (f.y >= GROUND_Y - f.baseH) {
        f.y = GROUND_Y - f.baseH;
        f.vy = 0;
        f.grounded = true;
      }
    });

    // Cập nhật Pháo đại bác projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.x += pr.vx * dt;
      pr.life -= dt;
      const attacker = fighters.find((f) => f.id === pr.ownerId);
      const target = fighters.find((f) => f.id !== pr.ownerId);
      const pRect = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };

      if (!pr.hit && attacker && target && rectsOverlap(pRect, getFighterRect(target))) {
        pr.hit = true;
        applyDamage(attacker, target, pr.dmg, Math.sign(pr.vx) * (pr.empowered ? 165 : 95), -45);
        projectiles.splice(i, 1);
      } else if (pr.life <= 0 || pr.x < -20 || pr.x > LOGIC_W + 20) {
        projectiles.splice(i, 1);
      }
    }

    // Cập nhật tia Đèn pin thu nhỏ
    for (let i = beams.length - 1; i >= 0; i--) {
      const bm = beams[i];
      bm.timer -= dt;
      if (!bm.hit) {
        const attacker = fighters.find((f) => f.id === bm.ownerId);
        const target = fighters.find((f) => f.id !== bm.ownerId);
        if (attacker && target && rectsOverlap(bm, getFighterRect(target))) {
          bm.hit = true;
          target.shrinkTimer = 5.0;
          const tr = getFighterRect(target);
          spawnParticles(tr.x + tr.w / 2, tr.y + tr.h / 2, PALETTE.gold, 14, 75);
          addFloatingText(tr.x + tr.w / 2, tr.y - 10, "THU NHỎ 5s! (-50% DMG)", PALETTE.gold);
          triggerMainShake(2.8, 0.12);
        }
      }
      if (bm.timer <= 0) beams.splice(i, 1);
    }

    // Cập nhật Cánh tay kéo dài + Nắm đấm Phình to đập thẳng từ trên cao xuống mục tiêu
    for (let i = giantFists.length - 1; i >= 0; i--) {
      const gf = giantFists[i];
      const attacker = fighters.find((f) => f.id === gf.ownerId);
      const target = fighters.find((f) => f.id !== gf.ownerId);

      // Hủy đòn ngay nếu Saitama bị choáng
      if (!attacker || attacker.stunTimer > 0) {
        giantFists.splice(i, 1);
        continue;
      }

      gf.elapsed += dt;
      const rect = getFighterRect(attacker);
      const shoulderX = rect.x + rect.w * (gf.facing > 0 ? 0.78 : 0.22);
      const shoulderY = rect.y + rect.h * 0.42;
      const pose = computeGiantArmPose(gf, shoulderX, shoulderY, GROUND_Y, LOGIC_W);

      gf.sx = shoulderX;
      gf.sy = shoulderY;
      gf.cx = pose.cx;
      gf.cy = pose.cy;
      gf.scale = pose.scale;
      gf.fistAngle = pose.fistAngle;

      const fistW = 18 * gf.scale;
      const fistH = 14 * gf.scale;
      const fistRect = { x: gf.cx - fistW / 2, y: gf.cy - fistH / 2, w: fistW, h: fistH };

      // Single-hit khi nắm đấm lao xuống trúng đối thủ
      if (!gf.hasHit && target && pose.canHitMidArc && rectsOverlap(fistRect, getFighterRect(target))) {
        gf.hasHit = true;
        applyDamage(attacker, target, 14, gf.facing * 200, -145);
      }

      // Chạm đất lần đầu -> tạo chấn động, rung, âm thanh
      if (pose.justLanded && !gf.landed) {
        gf.landed = true;
        AudioFX.giantImpact();
        triggerMainShake(8.5, 0.25);
        spawnParticles(gf.cx, GROUND_Y - 4, PALETTE.gold, 22, 120);
        spawnParticles(gf.cx, GROUND_Y - 4, PALETTE.coral, 16, 95);

        const shockRect = { x: gf.cx - fistW * 0.65, y: GROUND_Y - fistH - 8, w: fistW * 1.3, h: fistH + 12 };
        if (!gf.hasHit && target && rectsOverlap(shockRect, getFighterRect(target))) {
          gf.hasHit = true;
          const pushDir = target.x >= gf.cx ? 1 : -1;
          applyDamage(attacker, target, 14, pushDir * 200, -145);
        }
      }

      if (gf.elapsed >= gf.slamDur + gf.impactDur) {
        giantFists.splice(i, 1);
      }
    }

    // Cập nhật Sóng âm Búng tay (knockback + 4 dmg + choáng 1.5s)
    for (let i = sonicWaves.length - 1; i >= 0; i--) {
      const sw = sonicWaves[i];
      sw.x += sw.vx * dt;
      sw.r += 24 * dt;
      sw.life -= dt;
      const wRect = { x: sw.x - sw.r, y: sw.y - sw.r, w: sw.r * 2, h: sw.r * 2 };
      const attacker = fighters.find((f) => f.id === sw.ownerId);
      const target = fighters.find((f) => f.id !== sw.ownerId);

      if (!sw.hit && attacker && target && rectsOverlap(wRect, getFighterRect(target))) {
        sw.hit = true;
        target.stunTimer = 1.5;
        const tr = getFighterRect(target);
        addFloatingText(tr.x + tr.w / 2, tr.y - 18, "CHOÁNG 1.5s!", PALETTE.gold);
        applyDamage(attacker, target, 4, sw.dir * 320, -165);
        sonicWaves.splice(i, 1);
      } else if (sw.life <= 0 || sw.x < -30 || sw.x > LOGIC_W + 30) {
        sonicWaves.splice(i, 1);
      }
    }

    // Cập nhật Cánh cửa thần kỳ di chuyển ngẫu nhiên
    for (let i = anywhereDoors.length - 1; i >= 0; i--) {
      const d = anywhereDoors[i];
      d.timer -= dt;
      d.changeTimer -= dt;
      if (d.changeTimer <= 0) {
        d.changeTimer = 0.65 + Math.random() * 0.65;
        d.vx = (Math.random() - 0.5) * 210;
        d.vy = (Math.random() - 0.5) * 110;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 24) { d.x = 24; d.vx = Math.abs(d.vx); }
      if (d.x > LOGIC_W - 56) { d.x = LOGIC_W - 56; d.vx = -Math.abs(d.vx); }
      if (d.y < 62) { d.y = 62; d.vy = Math.abs(d.vy); }
      if (d.y > GROUND_Y - 46) { d.y = GROUND_Y - 46; d.vy = -Math.abs(d.vy); }

      if (d.timer <= 0) {
        const owner = fighters.find((f) => f.id === d.ownerId);
        if (owner) owner.skill2Cd = 2.5; // hết hạn không bấm lần 2
        spawnParticles(d.x + 14, d.y + 18, PALETTE.doorPink, 8, 55);
        anywhereDoors.splice(i, 1);
      }
    }

    for (let i = meleeEffects.length - 1; i >= 0; i--) {
      meleeEffects[i].timer -= dt;
      if (meleeEffects[i].timer <= 0) meleeEffects.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 170 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 30 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    syncBattleHUD();
  }

  function updatePreview(dt) {
    previewState.animTimer += dt;
    if (previewState.shakeTime > 0) previewState.shakeTime = Math.max(0, previewState.shakeTime - dt);
    if (previewState.skillTimer > 0) {
      previewState.skillTimer = Math.max(0, previewState.skillTimer - dt);
      if (previewState.skillTimer === 0) previewState.activeSkill = null;
    }
    if (previewState.attackerOffsetX > 0 && !previewState.buffDouble) {
      previewState.attackerOffsetX = Math.max(0, previewState.attackerOffsetX - 180 * dt);
    }
    if (previewState.dummyShake > 0) previewState.dummyShake = Math.max(0, previewState.dummyShake - dt);
    if (previewState.dummyFlash > 0) previewState.dummyFlash = Math.max(0, previewState.dummyFlash - dt);
    if (previewState.dummyShrinkTimer > 0) {
      previewState.dummyShrinkTimer = Math.max(0, previewState.dummyShrinkTimer - dt);
      previewState.dummyScale = previewState.dummyShrinkTimer > 0 ? 0.6 : 1.0;
    }
    if (previewState.dummyStunTimer > 0) previewState.dummyStunTimer = Math.max(0, previewState.dummyStunTimer - dt);
    if (previewState.dummyOffsetX > 0) previewState.dummyOffsetX = Math.max(0, previewState.dummyOffsetX - 90 * dt);

    if (previewState.door) {
      const d = previewState.door;
      d.timer -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 100 || d.x > 250) d.vx *= -1;
      if (d.y < 52 || d.y > 96) d.vy *= -1;
      if (d.timer <= 0) previewState.door = null;
    }

    for (let i = previewState.projectiles.length - 1; i >= 0; i--) {
      const pr = previewState.projectiles[i];
      pr.x += pr.vx * dt;
      if (pr.x >= 218) {
        previewState.dummyShake = 0.22;
        previewState.dummyFlash = 0.14;
        spawnPreviewParticles(230, 108, pr.empowered ? PALETTE.gold : PALETTE.light, pr.empowered ? 16 : 10, 85);
        previewState.floatingTexts.push({ x: 230, y: 78, text: pr.empowered ? "-14!" : "-7", color: PALETTE.gold, life: 0.8 });
        triggerPreviewShake(pr.empowered ? 4.5 : 2.6, 0.12);
        previewState.projectiles.splice(i, 1);
      }
    }

    for (let i = previewState.beams.length - 1; i >= 0; i--) {
      const bm = previewState.beams[i];
      bm.timer -= dt;
      if (!bm.hit) {
        bm.hit = true;
        previewState.dummyShrinkTimer = 3.2;
        previewState.dummyScale = 0.6;
        spawnPreviewParticles(230, 112, PALETTE.gold, 14, 75);
        previewState.floatingTexts.push({ x: 230, y: 74, text: "THU NHỎ! -50%", color: PALETTE.gold, life: 0.95 });
        triggerPreviewShake(3, 0.12);
      }
      if (bm.timer <= 0) previewState.beams.splice(i, 1);
    }

    if (previewState.giantFist) {
      const gf = previewState.giantFist;
      gf.elapsed += dt;
      const sx = 50 + previewState.attackerOffsetX + 44.8 * 0.78;
      const sy = 132 - 39 + 39.2 * 0.42;
      const pose = computeGiantArmPose(gf, sx, sy, 132, PREVIEW_W);
      gf.sx = sx;
      gf.sy = sy;
      gf.cx = pose.cx;
      gf.cy = pose.cy;
      gf.scale = pose.scale;
      gf.fistAngle = pose.fistAngle;

      if (pose.justLanded && !gf.landed) {
        gf.landed = true;
        gf.hasHit = true;
        previewState.dummyShake = 0.35;
        previewState.dummyFlash = 0.2;
        spawnPreviewParticles(gf.cx, 128, PALETTE.gold, 20, 110);
        spawnPreviewParticles(gf.cx, 128, PALETTE.coral, 12, 85);
        previewState.floatingTexts.push({ x: 230, y: 66, text: "-14!", color: PALETTE.coral, life: 0.95 });
        triggerPreviewShake(6.5, 0.22);
      }
      if (gf.elapsed >= gf.slamDur + gf.impactDur) {
        previewState.giantFist = null;
      }
    }

    for (let i = previewState.sonicWaves.length - 1; i >= 0; i--) {
      const sw = previewState.sonicWaves[i];
      sw.x += sw.vx * dt;
      sw.r += 24 * dt;
      if (!sw.hit && sw.x >= 216) {
        sw.hit = true;
        previewState.dummyOffsetX = 36;
        previewState.dummyStunTimer = 1.5;
        previewState.dummyFlash = 0.18;
        spawnPreviewParticles(236, 106, PALETTE.gold, 14, 90);
        previewState.floatingTexts.push({ x: 244, y: 72, text: "-4 · CHOÁNG 1.5s", color: PALETTE.gold, life: 1.0 });
        triggerPreviewShake(4.2, 0.15);
        previewState.sonicWaves.splice(i, 1);
      }
    }

    for (let i = previewState.particles.length - 1; i >= 0; i--) {
      const pt = previewState.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 120 * dt;
      pt.life -= dt;
      if (pt.life <= 0) previewState.particles.splice(i, 1);
    }

    for (let i = previewState.floatingTexts.length - 1; i >= 0; i--) {
      const ft = previewState.floatingTexts[i];
      ft.y -= 26 * dt;
      ft.life -= dt;
      if (ft.life <= 0) previewState.floatingTexts.splice(i, 1);
    }
  }

  // === Vòng lặp DRAW ===
  function drawBackground(targetCtx, w, h, groundY, time) {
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

    for (const s of stars) {
      const alpha = 0.5 + 0.5 * Math.sin(time * 2.5 + s.phase);
      targetCtx.fillStyle = alpha > 0.65 ? PALETTE.gold : PALETTE.light;
      targetCtx.globalAlpha = 0.45 + alpha * 0.5;
      targetCtx.fillRect(Math.floor((s.x / LOGIC_W) * w), Math.floor((s.y / LOGIC_H) * h), s.size, s.size);
    }
    targetCtx.globalAlpha = 1;

    const sunX = Math.floor(w * 0.5);
    const sunY = Math.floor(h * 0.48);
    const sunR = Math.floor(h * 0.18);
    targetCtx.fillStyle = PALETTE.gold;
    targetCtx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, Math.floor(sunR * 0.8));
    targetCtx.fillStyle = PALETTE.peach;
    targetCtx.fillRect(sunX - sunR, sunY - Math.floor(sunR * 0.2), sunR * 2, Math.floor(sunR * 0.55));
    targetCtx.fillStyle = PALETTE.coral;
    targetCtx.fillRect(sunX - sunR, sunY + Math.floor(sunR * 0.35), sunR * 2, Math.floor(sunR * 0.55));

    targetCtx.fillStyle = PALETTE.skyMid;
    targetCtx.fillRect(sunX - sunR, sunY - sunR, 8, 8);
    targetCtx.fillRect(sunX + sunR - 8, sunY - sunR, 8, 8);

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

    targetCtx.fillStyle = PALETTE.plum;
    const mountainPts = [0, 50, 95, 145, 200, 260, 320, 380, 440, 480];
    const mountainHs = [52, 74, 44, 84, 56, 78, 48, 86, 60, 54];
    for (let i = 0; i < mountainPts.length - 1; i++) {
      const x1 = Math.floor((mountainPts[i] / LOGIC_W) * w);
      const x2 = Math.floor((mountainPts[i + 1] / LOGIC_W) * w);
      const mh = Math.floor((mountainHs[i] / LOGIC_H) * h);
      targetCtx.fillRect(x1, groundY - mh, x2 - x1 + 1, mh);
    }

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

    for (const p of ambientParticles) {
      targetCtx.fillStyle = p.color;
      targetCtx.globalAlpha = 0.6;
      targetCtx.fillRect(Math.floor((p.x / LOGIC_W) * w), Math.floor((p.y / LOGIC_H) * h), p.size, p.size);
    }
    targetCtx.globalAlpha = 1;
  }

  function drawDoor(targetCtx, x, y, alpha = 0.72) {
    drawMatrix(targetCtx, PROP_MATRICES.door, x, y, 2, false, alpha);
  }

  function computeGiantArmPose(gf, shoulderX, shoulderY, groundY, maxW) {
    const { elapsed, slamDur, impactDur, facing, dynamicReach } = gf;
    let angleDeg = -150;
    let armLen = dynamicReach;
    let scale = 3.5;
    let canHitMidArc = false;
    let justLanded = false;
    let slamBlend = 0;

    if (elapsed < slamDur) {
      // Vòng cung liên tục 1 mạch từ -150° qua đỉnh đầu (-90°) tới đập đất (+22°)
      const u = clamp(elapsed / slamDur, 0, 1);
      const ease = u * u * (2.2 - 1.2 * u);
      angleDeg = -150 + 172 * ease;
      armLen = dynamicReach * (0.58 + 0.42 * Math.min(1, u * 1.35));
      scale = 1.4 + 2.1 * Math.min(1, u * 1.85);
      canHitMidArc = u >= 0.52;
      slamBlend = Math.min(1, Math.max(0, (u - 0.35) / 0.55));
    } else {
      // Chạm đất giữ 0.35s tạo chấn động rồi thu tay về
      const u = clamp((elapsed - slamDur) / impactDur, 0, 1);
      justLanded = true;
      angleDeg = 22;
      armLen = dynamicReach * (1 - Math.max(0, u - 0.5) * 1.15);
      scale = 3.5 * (1 - Math.max(0, u - 0.55) * 1.2);
      slamBlend = 1;
    }

    const rad = (angleDeg * Math.PI) / 180;
    const rawCx = shoulderX + Math.cos(rad) * armLen * facing;
    const rawCy = shoulderY + Math.sin(rad) * armLen;
    const halfW = (18 * scale) / 2;
    const halfH = (14 * scale) / 2;

    const cx = clamp(rawCx, halfW + 8, maxW - halfW - 8);
    const cy = clamp(rawCy, 18 + halfH * 0.45, groundY - halfH);

    // Xoay nắm đấm mượt từ hướng cánh tay sang chúc thẳng mặt khớp ngón tay xuống đất khi nện
    const armAngle = Math.atan2(cy - shoulderY, cx - shoulderX);
    const baseAngle = armAngle + Math.PI / 2;
    let diff = Math.PI - baseAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const fistAngle = baseAngle + diff * slamBlend;

    return { cx, cy, scale, fistAngle, canHitMidArc, justLanded };
  }

  function drawGiantArmFist(targetCtx, gf, groundY) {
    if (gf.sx === undefined) return;
    const { sx, sy, cx, cy, scale, facing, fistAngle } = gf;
    const steps = 18;
    const thickness = Math.max(6, Math.round(scale * 2.5));

    // Cánh tay pixel màu vàng nối liền từ mép vai tới nắm đấm
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(sx + (cx - sx) * t - thickness / 2);
      const py = Math.round(sy + (cy - sy) * t - thickness / 2);
      targetCtx.fillStyle = PALETTE.shadow;
      targetCtx.fillRect(px - 2, py - 2, thickness + 4, thickness + 4);
    }
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(sx + (cx - sx) * t - thickness / 2);
      const py = Math.round(sy + (cy - sy) * t - thickness / 2);
      targetCtx.fillStyle = PALETTE.saitamaYellow;
      targetCtx.fillRect(px, py, thickness, thickness);
      targetCtx.fillStyle = "#D4AE3D";
      targetCtx.fillRect(px, py + Math.floor(thickness * 0.6), thickness, Math.ceil(thickness * 0.4));
    }

    // Bóng dưới đất tại vị trí nắm đấm giáng xuống
    const fistW = 18 * scale;
    const fistH = 14 * scale;
    targetCtx.fillStyle = "rgba(39,35,63,0.42)";
    targetCtx.fillRect(Math.round(cx - fistW * 0.42), groundY - 3, Math.round(fistW * 0.84), 5);

    // Xoay bàn tay / nắm đấm đỏ pixel theo nhịp vung (giữ pixel sắc nét)
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.translate(Math.round(cx), Math.round(cy));
    targetCtx.rotate(fistAngle || 0);
    if (facing < 0) targetCtx.scale(-1, 1);
    drawMatrix(targetCtx, PROP_MATRICES.giantFist, -fistW / 2, -fistH / 2, scale, false, 1);
    targetCtx.restore();
  }

  function drawSmokeTrail(targetCtx, sw, time) {
    const startX = sw.originX ?? sw.x;
    const endX = sw.x;
    const leftX = Math.min(startX, endX);
    const len = Math.abs(endX - startX);
    const y = Math.round(sw.y);

    targetCtx.save();
    // Khối khói nền tím nhạt kéo dài thành đường thẳng
    targetCtx.fillStyle = PALETTE.light;
    targetCtx.globalAlpha = 0.55;
    targetCtx.fillRect(Math.round(leftX), y - 5, Math.max(8, Math.round(len)), 10);

    // Lõi trắng / vàng nhạt sáng ở giữa luồng khói
    targetCtx.fillStyle = "#FFFFFF";
    targetCtx.globalAlpha = 0.9;
    targetCtx.fillRect(Math.round(leftX), y - 2, Math.max(8, Math.round(len)), 4);

    // Các cụm khói pixel tản nhẹ dọc đường bay
    const puffs = Math.max(2, Math.floor(len / 14));
    for (let i = 0; i <= puffs; i++) {
      const px = Math.round(leftX + (len * i) / Math.max(1, puffs));
      const wobble = Math.sin(time * 18 + i * 1.9) * 4;
      const sz = i === puffs ? 8 : 5 + (i % 3);
      targetCtx.fillStyle = i % 2 === 0 ? "#FFFFFF" : PALETTE.light;
      targetCtx.globalAlpha = i === puffs ? 0.95 : 0.65;
      targetCtx.fillRect(px - Math.floor(sz / 2), Math.round(y + wobble - sz / 2), sz, sz);
    }

    // Đầu sóng âm vàng nhạt nổi bật
    targetCtx.fillStyle = PALETTE.gold;
    targetCtx.globalAlpha = 0.95;
    targetCtx.fillRect(Math.round(endX - 4), y - 6, 8, 12);
    targetCtx.restore();
  }

  function drawCannonOnArm(targetCtx, f, rect) {
    const scale = 2 * rect.scale;
    const cw = 10 * scale;
    const cx = f.facing > 0 ? rect.x + rect.w - 4 : rect.x - cw + 4;
    const cy = rect.y + rect.h * 0.42;
    drawMatrix(targetCtx, PROP_MATRICES.cannon, cx, cy, scale, f.facing < 0, 1);
  }

  function draw(targetCtx) {
    targetCtx.save();
    if (mainShakeTime > 0) {
      const sx = (Math.random() - 0.5) * mainShakeMag * 2;
      const sy = (Math.random() - 0.5) * mainShakeMag * 2;
      targetCtx.translate(Math.round(sx), Math.round(sy));
    }

    drawBackground(targetCtx, LOGIC_W, LOGIC_H, GROUND_Y, worldTime);

    if (state !== GAME_STATE.MENU) {
      // Cánh cửa thần kỳ hồng mờ đang di chuyển
      for (const d of anywhereDoors) {
        const pulse = 0.55 + 0.25 * Math.sin(worldTime * 10);
        targetCtx.fillStyle = "rgba(242, 121, 179, 0.28)";
        targetCtx.fillRect(Math.round(d.x - 4), Math.round(d.y - 4), 36, 42);
        drawDoor(targetCtx, d.x, d.y, pulse);
      }

      // Nhân vật
      for (const f of fighters) {
        const ch = getChar(f.charId);
        const rect = getFighterRect(f);

        // Bóng dưới chân
        targetCtx.fillStyle = "rgba(39, 35, 63, 0.55)";
        targetCtx.fillRect(Math.round(rect.x + 4), GROUND_Y - 2, Math.round(rect.w - 8), 4);

        // Chọn frame hoạt ảnh (dùng armCast khi Saitama đang tung chiêu Phình To để không dư tay)
        const isCastingGiantArm = f.charId === "saitama" && giantFists.some((g) => g.ownerId === f.id);
        let frame = "idle0";
        if (f.hurtTimer > 0) frame = "hurt";
        else if (isCastingGiantArm) frame = "armCast";
        else if (f.attackAnimTimer > 0) frame = "attack";
        else if (Math.abs(f.vx) > 22 && f.grounded) frame = Math.floor(f.animTime * 9) % 2 === 0 ? "walk0" : "walk1";
        else frame = Math.floor(f.animTime * 3.5) % 2 === 0 ? "idle0" : "idle1";

        // Hiệu ứng chớp chớp khi mất máu (hit blink / flash)
        const blinkingHide = f.blinkTimer > 0 && Math.floor(worldTime * 22) % 2 === 0;
        if (!blinkingHide) {
          const spriteScale = ch.baseScale * rect.scale;
          const sx = rect.x + (rect.w - 16 * spriteScale) / 2;
          const sy = rect.y + (rect.h - 14 * spriteScale);
          drawFighterSprite(targetCtx, ch, frame, sx, sy, spriteScale, f.facing < 0, f.hurtTimer > 0.12);

          if (f.charId === "doraemon" && f.attackAnimTimer > 0) {
            drawCannonOnArm(targetCtx, f, rect);
          }
        }

        // Báo hiệu Buff x2 Pháo đại bác
        if (f.buffDoubleShot) {
          targetCtx.strokeStyle = PALETTE.gold;
          targetCtx.lineWidth = 2;
          targetCtx.strokeRect(Math.round(rect.x - 2), Math.round(rect.y - 2), Math.round(rect.w + 4), Math.round(rect.h + 4));
        }

        // Hiệu ứng Choáng 1.5s trên đầu
        if (f.stunTimer > 0) {
          for (let s = 0; s < 3; s++) {
            const ang = worldTime * 7 + (s * Math.PI * 2) / 3;
            const stX = rect.x + rect.w / 2 + Math.cos(ang) * 14;
            const stY = rect.y - 8 + Math.sin(ang) * 4;
            targetCtx.fillStyle = PALETTE.gold;
            targetCtx.fillRect(Math.round(stX - 2), Math.round(stY - 2), 4, 4);
          }
          targetCtx.font = 'bold 9px "Be Vietnam Pro", "Segoe UI", sans-serif';
          targetCtx.textAlign = "center";
          targetCtx.fillStyle = PALETTE.gold;
          targetCtx.fillText(`${f.stunTimer.toFixed(1)}s`, Math.round(rect.x + rect.w / 2), Math.round(rect.y - 14));
        }
      }

      // Tia Đèn pin thu nhỏ
      for (const bm of beams) {
        targetCtx.globalAlpha = clamp(bm.timer * 2.8, 0.25, 0.9);
        targetCtx.fillStyle = PALETTE.gold;
        targetCtx.fillRect(Math.round(bm.x), Math.round(bm.y), Math.round(bm.w), Math.round(bm.h));
        targetCtx.fillStyle = "#FFFFFF";
        targetCtx.fillRect(Math.round(bm.x), Math.round(bm.y + bm.h * 0.25), Math.round(bm.w), Math.round(bm.h * 0.5));
      }
      targetCtx.globalAlpha = 1;

      // Đạn khí nén Pháo đại bác
      for (const pr of projectiles) {
        targetCtx.fillStyle = pr.empowered ? PALETTE.gold : PALETTE.light;
        targetCtx.fillRect(Math.round(pr.x - pr.r), Math.round(pr.y - pr.r), Math.round(pr.r * 2), Math.round(pr.r * 2));
        targetCtx.fillStyle = pr.empowered ? PALETTE.coral : "#FFFFFF";
        targetCtx.fillRect(Math.round(pr.x - pr.r * 0.5), Math.round(pr.y - pr.r * 0.5), Math.round(pr.r), Math.round(pr.r));
      }

      // Vệt đấm cận chiến
      for (const me of meleeEffects) {
        targetCtx.fillStyle = me.color;
        targetCtx.fillRect(Math.round(me.x - 10), Math.round(me.y - 8), 20, 16);
        targetCtx.fillStyle = PALETTE.gold;
        targetCtx.fillRect(Math.round(me.x - 5), Math.round(me.y - 4), 10, 8);
      }

      // Cánh tay kéo dài + Nắm đấm Phình to (x5) của Saitama
      for (const gf of giantFists) {
        drawGiantArmFist(targetCtx, gf, GROUND_Y);
      }

      // Đường khói sóng âm Búng tay chạy thẳng
      for (const sw of sonicWaves) {
        drawSmokeTrail(targetCtx, sw, worldTime);
      }

      // Particles
      for (const pt of particles) {
        targetCtx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        targetCtx.fillStyle = pt.color;
        targetCtx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }
      targetCtx.globalAlpha = 1;

      // Floating damage/status text
      targetCtx.font = 'bold 10px "Be Vietnam Pro", "Segoe UI", sans-serif';
      targetCtx.textAlign = "center";
      for (const ft of floatingTexts) {
        targetCtx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
        targetCtx.fillStyle = PALETTE.shadow;
        targetCtx.fillText(ft.text, Math.round(ft.x + 1), Math.round(ft.y + 1));
        targetCtx.fillStyle = ft.color;
        targetCtx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }
      targetCtx.globalAlpha = 1;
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

    // Dummy tập luyện (phản ánh thu nhỏ & choáng 1.5s thật)
    const dScale = previewState.dummyScale;
    const dummyW = Math.round(20 * dScale);
    const dummyH = Math.round(36 * dScale);
    const dummyX = Math.round(224 + previewState.dummyOffsetX + (previewState.dummyShake > 0 ? Math.sin(worldTime * 75) * 4 : 0));
    const dummyY = pGroundY - dummyH;
    pCtx.fillStyle = "rgba(39,35,63,0.5)";
    pCtx.fillRect(dummyX - 2, pGroundY - 2, dummyW + 4, 4);
    pCtx.fillStyle = previewState.dummyFlash > 0 ? "#FFFFFF" : PALETTE.plum;
    pCtx.fillRect(dummyX + dummyW * 0.3, dummyY + dummyH * 0.35, dummyW * 0.4, dummyH * 0.65);
    pCtx.fillStyle = previewState.dummyFlash > 0 ? PALETTE.gold : PALETTE.pastel;
    pCtx.fillRect(dummyX, dummyY, dummyW, dummyH * 0.45);
    pCtx.fillStyle = PALETTE.coral;
    pCtx.fillRect(dummyX + dummyW * 0.25, dummyY + dummyH * 0.12, dummyW * 0.5, dummyH * 0.22);

    if (previewState.dummyStunTimer > 0) {
      for (let s = 0; s < 3; s++) {
        const ang = worldTime * 7 + (s * Math.PI * 2) / 3;
        pCtx.fillStyle = PALETTE.gold;
        pCtx.fillRect(Math.round(dummyX + dummyW / 2 + Math.cos(ang) * 12), Math.round(dummyY - 8 + Math.sin(ang) * 3), 3, 3);
      }
    }

    if (previewState.door) {
      drawDoor(pCtx, previewState.door.x, previewState.door.y, 0.72);
    }

    // Nhân vật preview
    const ax = 50 + previewState.attackerOffsetX;
    const ay = pGroundY - 39;
    const isPreviewArmCast = char.id === "saitama" && Boolean(previewState.giantFist);
    const frameKey = isPreviewArmCast
      ? "armCast"
      : (previewState.activeSkill ? "attack" : (Math.floor(previewState.animTimer * 3.5) % 2 === 0 ? "idle0" : "idle1"));
    drawFighterSprite(pCtx, char, frameKey, ax, ay, 2.8, false, false);
    if (char.id === "doraemon" && previewState.activeSkill?.type === "cannon") {
      drawMatrix(pCtx, PROP_MATRICES.cannon, ax + 38, ay + 20, 2, false, 1);
    }

    if (previewState.buffDouble) {
      pCtx.strokeStyle = PALETTE.gold;
      pCtx.lineWidth = 2;
      pCtx.strokeRect(Math.round(ax - 2), Math.round(ay - 2), 48, 42);
    }

    for (const bm of previewState.beams) {
      pCtx.globalAlpha = clamp(bm.timer * 2.8, 0.25, 0.9);
      pCtx.fillStyle = PALETTE.gold;
      pCtx.fillRect(bm.x, bm.y, bm.w, 12);
      pCtx.fillStyle = "#FFFFFF";
      pCtx.fillRect(bm.x, bm.y + 3, bm.w, 6);
    }
    pCtx.globalAlpha = 1;

    for (const pr of previewState.projectiles) {
      pCtx.fillStyle = pr.empowered ? PALETTE.gold : PALETTE.light;
      pCtx.fillRect(Math.round(pr.x - pr.r), Math.round(pr.y - pr.r), pr.r * 2, pr.r * 2);
      pCtx.fillStyle = pr.empowered ? PALETTE.coral : "#FFFFFF";
      pCtx.fillRect(Math.round(pr.x - pr.r / 2), Math.round(pr.y - pr.r / 2), pr.r, pr.r);
    }

    if (previewState.giantFist) {
      drawGiantArmFist(pCtx, previewState.giantFist, pGroundY);
    }

    for (const sw of previewState.sonicWaves) {
      drawSmokeTrail(pCtx, sw, worldTime);
    }

    for (const pt of previewState.particles) {
      pCtx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      pCtx.fillStyle = pt.color;
      pCtx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    pCtx.globalAlpha = 1;

    pCtx.font = 'bold 11px "Be Vietnam Pro", "Segoe UI", sans-serif';
    pCtx.textAlign = "center";
    for (const ft of previewState.floatingTexts) {
      pCtx.globalAlpha = clamp(ft.life * 1.3, 0, 1);
      pCtx.fillStyle = PALETTE.shadow;
      pCtx.fillText(ft.text, Math.round(ft.x + 1), Math.round(ft.y + 1));
      pCtx.fillStyle = ft.color;
      pCtx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    pCtx.globalAlpha = 1;

    pCtx.restore();
  }

  // === Vòng lặp chính ===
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
  syncCoinDisplays();
  if (!saveData.starterPicked) {
    showStarterPicker();
  } else {
    setMenuView(MENU_VIEW.HOME);
  }

  requestAnimationFrame((ts) => {
    lastTime = ts;
    gameLoop(ts);
  });
})();
