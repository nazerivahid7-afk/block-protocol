declare const Phaser: any;
declare const supabase: any;

const SUPABASE_URL = 'https://pcremuzjtfaaehurznug.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBjcmVtdXpqdGZhYWVodXJ6bnVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NTIzMTgsImV4cCI6MjExMTQyODMxOH0.u3sVEnVwiEeVT29B_4LFHdNJ4ACrIl-c1hYvMVgxKbw';

const sbClient = (SUPABASE_URL.startsWith('http') && typeof supabase !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const COLS = 10;
const ROWS = 20;
const CELL = 25;

// --- PERSISTENT PLAYER SAVE DATA ---
interface SaveData {
  gold: number;
  diamonds: number;
  stars: Record<number, number>;
  unlocked: string[];
  equipped: { block: string; frame: string; trail: string };
  prefs: { ghost: boolean; grid: boolean; sensitivity: number };
  friends: string[];
}

const DEFAULT_SAVE: SaveData = {
  gold: 50,
  diamonds: 5,
  stars: {},
  unlocked: ['block_neon', 'frame_slate', 'trail_std'],
  equipped: { block: 'block_neon', frame: 'frame_slate', trail: 'trail_std' },
  prefs: { ghost: true, grid: true, sensitivity: 0.9 },
  friends: []
};

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem('block_protocol_save');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        equipped: { ...DEFAULT_SAVE.equipped, ...(parsed.equipped || {}) },
        prefs: { ...DEFAULT_SAVE.prefs, ...(parsed.prefs || {}) },
        friends: Array.isArray(parsed.friends) ? parsed.friends : []
      };
    }
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function writeSave(data: SaveData) {
  localStorage.setItem('block_protocol_save', JSON.stringify(data));
}

// --- COLOR SHADING HELPER FOR 3D BEVELS ---
function shadeColor(color: number, percent: number): number {
  const r = Math.min(255, Math.max(0, ((color >> 16) & 0xff) + Math.round(255 * (percent / 100))));
  const g = Math.min(255, Math.max(0, ((color >> 8) & 0xff) + Math.round(255 * (percent / 100))));
  const b = Math.min(255, Math.max(0, (color & 0xff) + Math.round(255 * (percent / 100))));
  return (r << 16) | (g << 8) | b;
}

// --- HD 3D BEVELED CELL RENDERER ---
function draw3DCell(gfx: any, px: number, py: number, size: number, color: number, alpha = 1) {
  const bevel = Math.max(2, Math.floor(size * 0.16));
  const light = shadeColor(color, 36);
  const dark = shadeColor(color, -42);
  const core = shadeColor(color, 8);

  // Base fill
  gfx.fillStyle(color, alpha);
  gfx.fillRoundedRect(px + 0.5, py + 0.5, size - 1, size - 1, 3);

  // Top & Left 3D Bevel Highlight
  gfx.fillStyle(light, alpha * 0.9);
  gfx.fillTriangle(px, py, px + size, py, px + size - bevel, py + bevel);
  gfx.fillTriangle(px, py, px + size - bevel, py + bevel, px + bevel, py + bevel);
  gfx.fillTriangle(px, py, px + bevel, py + bevel, px + bevel, py + size - bevel);
  gfx.fillTriangle(px, py, px + bevel, py + size - bevel, px, py + size);

  // Bottom & Right 3D Bevel Shadow
  gfx.fillStyle(dark, alpha * 0.95);
  gfx.fillTriangle(px + size, py, px + size, py + size, px + size - bevel, py + size - bevel);
  gfx.fillTriangle(px + size, py, px + size - bevel, py + size - bevel, px + size - bevel, py + bevel);
  gfx.fillTriangle(px, py + size, px + size, py + size, px + size - bevel, py + size - bevel);
  gfx.fillTriangle(px, py + size, px + size - bevel, py + size - bevel, px + bevel, py + size - bevel);

  // Inner raised 3D face + specular glint
  gfx.fillStyle(core, alpha);
  gfx.fillRect(px + bevel, py + bevel, size - bevel * 2, size - bevel * 2);
  gfx.fillStyle(0xffffff, alpha * 0.25);
  gfx.fillRect(px + bevel + 1, py + bevel + 1, Math.max(2, (size - bevel * 2) * 0.45), 2);
}

// --- LIVE 3D CYBER-GRID & FLOATING TETROMINO BACKDROP ---
class LiveCyberBackdrop {
  gfx: any;
  time = 0;
  floaters: { x: number; y: number; speed: number; rot: number; rotSpeed: number; key: string; scale: number }[] = [];
  particles: { x: number; y: number; r: number; vy: number; alpha: number; color: number }[] = [];

  constructor(scene: any, interactiveMenu = false) {
    this.gfx = scene.add.graphics().setDepth(-10);
    const w = scene.scale.width;
    const h = scene.scale.height;
    const keys = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

    const floaterCount = interactiveMenu ? 9 : 4;
    for (let i = 0; i < floaterCount; i++) {
      this.floaters.push({
        x: Math.random() * w,
        y: Math.random() * h,
        speed: 14 + Math.random() * 22,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.6,
        key: keys[i % keys.length],
        scale: interactiveMenu ? 0.55 + Math.random() * 0.45 : 0.4
      });
    }

    const colors = [0x00f0f0, 0xa855f7, 0x3b82f6, 0xfacc15];
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.2,
        vy: 10 + Math.random() * 25,
        alpha: 0.15 + Math.random() * 0.4,
        color: colors[i % colors.length]
      });
    }
  }

  update(delta: number, w: number, h: number) {
    const dt = delta / 1000;
    this.time += dt;
    this.gfx.clear();

    // Deep atmospheric gradient bands
    this.gfx.fillStyle(0x070a10, 1).fillRect(0, 0, w, h);
    this.gfx.fillStyle(0x0f172a, 0.55).fillRect(0, h * 0.52, w, h * 0.48);

    // 3D Perspective Floor Grid (bottom 45% of screen)
    const horizonY = h * 0.55;
    const vanishX = w * 0.5;
    this.gfx.lineStyle(1, 0x00f0f0, 0.12);

    // Radiating perspective rays
    for (let i = -8; i <= 8; i++) {
      const topX = vanishX + i * 26;
      const botX = vanishX + i * 95;
      this.gfx.lineBetween(topX, horizonY, botX, h);
    }

    // Scrolling horizontal depth lines
    const scroll = (this.time * 0.55) % 1;
    for (let row = 0; row < 10; row++) {
      const t = (row + scroll) / 10;
      const y = horizonY + Math.pow(t, 1.85) * (h - horizonY);
      this.gfx.lineStyle(1, 0x38bdf8, 0.05 + t * 0.16);
      this.gfx.lineBetween(0, y, w, y);
    }

    // Horizon glow beam
    this.gfx.lineStyle(2, 0x00f0f0, 0.22);
    this.gfx.lineBetween(0, horizonY, w, horizonY);

    // Ambient floating particles
    for (const p of this.particles) {
      p.y -= p.vy * dt;
      if (p.y < -10) {
        p.y = h + 10;
        p.x = Math.random() * w;
      }
      this.gfx.fillStyle(p.color, p.alpha);
      this.gfx.fillCircle(p.x, p.y, p.r);
    }

    // Floating 3D-shaded background tetrominoes
    for (const f of this.floaters) {
      f.y -= f.speed * dt;
      f.rot += f.rotSpeed * dt;
      if (f.y < -80) {
        f.y = h + 80;
        f.x = Math.random() * w;
      }
      const def = SHAPES[f.key];
      if (!def) continue;
      const sz = Math.round(16 * f.scale);
      const bobX = Math.sin(this.time * 1.4 + f.y * 0.01) * 12;
      for (let r = 0; r < def.matrix.length; r++) {
        for (let c = 0; c < def.matrix[r].length; c++) {
          if (def.matrix[r][c]) {
            draw3DCell(this.gfx, f.x + bobX + c * sz, f.y + r * sz, sz, def.color, 0.16);
          }
        }
      }
    }
  }
}

// --- CATALOG & CAMPAIGN DEFINITIONS ---
interface ShopItem {
  id: string;
  category: 'block' | 'frame' | 'trail';
  name: string;
  currency: 'gold' | 'diamonds';
  price: number;
  color: number;
}

const SHOP_ITEMS: ShopItem[] = [
  { id: 'block_neon', category: 'block', name: 'Classic Neon', currency: 'gold', price: 0, color: 0x00f0f0 },
  { id: 'block_gold', category: 'block', name: 'Cyber Gold', currency: 'gold', price: 150, color: 0xfacc15 },
  { id: 'block_plasma', category: 'block', name: 'Plasma Ruby', currency: 'diamonds', price: 10, color: 0xf43f5e },
  { id: 'frame_slate', category: 'frame', name: 'Slate Steel', currency: 'gold', price: 0, color: 0x334155 },
  { id: 'frame_solar', category: 'frame', name: 'Solar Flare', currency: 'gold', price: 120, color: 0xf97316 },
  { id: 'frame_void', category: 'frame', name: 'Void Violet', currency: 'diamonds', price: 15, color: 0xa855f7 },
  { id: 'trail_std', category: 'trail', name: 'Standard Beam', currency: 'gold', price: 0, color: 0xffffff },
  { id: 'trail_fire', category: 'trail', name: 'Inferno Trail', currency: 'gold', price: 200, color: 0xf97316 },
  { id: 'trail_bolt', category: 'trail', name: 'Hyper Cyan', currency: 'diamonds', price: 20, color: 0x00f0f0 }
];

interface StageDef {
  id: number;
  world: string;
  name: string;
  goalLines: number;
  speedMs: number;
  star3Sec: number;
  star2Sec: number;
  rewardGold: number;
}

const STAGES: StageDef[] = [
  { id: 1, world: 'W1: NEON FOUNDRY', name: '1-1 Ignition', goalLines: 6, speedMs: 720, star3Sec: 35, star2Sec: 60, rewardGold: 60 },
  { id: 2, world: 'W1: NEON FOUNDRY', name: '1-2 Smelter', goalLines: 10, speedMs: 650, star3Sec: 55, star2Sec: 90, rewardGold: 80 },
  { id: 3, world: 'W1: NEON FOUNDRY', name: '1-3 Core Melt', goalLines: 14, speedMs: 580, star3Sec: 75, star2Sec: 115, rewardGold: 110 },
  { id: 4, world: 'W2: ORBITAL RIG', name: '2-1 Low Grav', goalLines: 16, speedMs: 520, star3Sec: 80, star2Sec: 120, rewardGold: 130 },
  { id: 5, world: 'W2: ORBITAL RIG', name: '2-2 Solar Wind', goalLines: 20, speedMs: 460, star3Sec: 95, star2Sec: 140, rewardGold: 160 },
  { id: 6, world: 'W3: GLITCH SECTOR', name: '3-1 Overclock', goalLines: 24, speedMs: 400, star3Sec: 110, star2Sec: 160, rewardGold: 220 }
];

const SHAPES: Record<string, { color: number; matrix: number[][] }> = {
  I: { color: 0x00f0f0, matrix: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  J: { color: 0x3b82f6, matrix: [[1,0,0],[1,1,1],[0,0,0]] },
  L: { color: 0xf97316, matrix: [[0,0,1],[1,1,1],[0,0,0]] },
  O: { color: 0xfacc15, matrix: [[1,1],[1,1]] },
  S: { color: 0x22c55e, matrix: [[0,1,1],[1,1,0],[0,0,0]] },
  T: { color: 0xa855f7, matrix: [[0,1,0],[1,1,1],[0,0,0]] },
  Z: { color: 0xf43f5e, matrix: [[1,1,0],[0,1,1],[0,0,0]] },
  DOT: { color: 0xffffff, matrix: [[1]] }
};

type TwistType = 'LASER' | 'FREEZE' | 'OMNIDOT' | 'FOG' | 'INVERT';
interface CellData { color: number; twist?: TwistType; }

// --- ZERO-ASSET WEB AUDIO SYNTH ---
class ArcadeSynth {
  private ctx: AudioContext | null = null;
  public muted = false;
  private step = 0;
  private timer: any = null;

  init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.timer) {
      const notes = [220, 261.63, 329.63, 392, 329.63, 261.63, 196, 246.94];
      this.timer = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const freq = notes[this.step % notes.length];
        this.playTone(freq, 'triangle', 0.14, 0.03);
        if (this.step % 2 === 0) this.playTone(freq * 0.5, 'sine', 0.22, 0.05);
        this.step++;
      }, 260);
    }
  }

  playTone(freq: number, type: OscillatorType, duration: number, vol = 0.08) {
    if (this.muted || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  sfxClick() { this.playTone(600, 'sine', 0.05, 0.06); }
  sfxEmote() { this.playTone(740, 'sine', 0.08, 0.08); setTimeout(() => this.playTone(980, 'sine', 0.1, 0.08), 60); }
  sfxMove() { this.playTone(300, 'sine', 0.04, 0.04); }
  sfxRotate() { this.playTone(520, 'triangle', 0.07, 0.06); }
  sfxDrop() { this.playTone(130, 'triangle', 0.12, 0.12); }
  sfxClear(combo: number) {
    const base = 440 + Math.min(combo, 6) * 65;
    this.playTone(base, 'triangle', 0.12, 0.09);
    setTimeout(() => this.playTone(base * 1.25, 'triangle', 0.18, 0.09), 70);
  }
  sfxPowerUp() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.playTone(f, 'triangle', 0.14, 0.09), i * 55));
  }
  sfxPowerDown() {
    [320, 260, 190].forEach((f, i) => setTimeout(() => this.playTone(f, 'sawtooth', 0.16, 0.06), i * 70));
  }
  sfxWinFanfare() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'triangle', i === 5 ? 0.45 : 0.14, 0.12), i * 105)
    );
  }
  sfxLoseFanfare() {
    [392.0, 369.99, 349.23, 329.63, 220.0].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'sawtooth', i === 4 ? 0.55 : 0.18, 0.08), i * 150)
    );
  }
}

const synth = new ArcadeSynth();

// --- 3D ELEVATED ARCADE BUTTON ---
function makeButton(
  scene: any,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  bg: number,
  textColor = '#ffffff',
  onClick: () => void,
  fontSize = '14px'
) {
  const g = scene.add.graphics();
  const darkLip = shadeColor(bg, -45);
  const topHighlight = shadeColor(bg, 25);

  // 3D bottom lip & drop shadow
  g.fillStyle(0x000000, 0.45).fillRoundedRect(x - w / 2 + 2, y - h / 2 + 6, w, h, 9);
  g.fillStyle(darkLip, 1).fillRoundedRect(x - w / 2, y - h / 2 + 4, w, h, 9);
  // Main 3D button face
  g.fillStyle(bg, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 9);
  // Top specular rim
  g.lineStyle(1.5, topHighlight, 0.65).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 9);

  const txt = scene.add.text(x, y, label, {
    fontFamily: 'monospace', fontSize, fontStyle: 'bold', color: textColor, align: 'center'
  }).setOrigin(0.5);

  const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  zone.on('pointerdown', (_p: any, _lx: number, _ly: number, ev?: any) => {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    synth.init();
    synth.sfxClick();
    onClick();
  });
  return { g, txt, zone };
}

// ==========================================
// 1. 3D ANIMATED MAIN MENU SCENE
// ==========================================
class MenuScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  titleFront!: any;
  titleDepth!: any;

  constructor() { super('MenuScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    // Top Currency HUD Glass Pill
    const hud = this.add.graphics();
    hud.fillStyle(0x0f172a, 0.78).fillRoundedRect(14, 12, this.scale.width - 28, 36, 10);
    hud.lineStyle(1, 0x38bdf8, 0.3).strokeRoundedRect(14, 12, this.scale.width - 28, 36, 10);

    this.add.text(26, 22, `GOLD: ${save.gold}`, { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#facc15' });
    this.add.text(this.scale.width - 26, 22, `DIAMONDS: ${save.diamonds}`, { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#38bdf8' }).setOrigin(1, 0);

    // 3D Extruded Title Logo
    this.titleDepth = this.add.text(cx + 4, 118, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#0284c7', align: 'center'
    }).setOrigin(0.5);

    this.titleFront = this.add.text(cx, 113, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#00f0f0', align: 'center',
      stroke: '#090d16', strokeThickness: 5
    }).setOrigin(0.5);

    this.tweens.add({
      targets: [this.titleFront, this.titleDepth],
      y: '-=6',
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
    this.add.text(cx, 188, `CAMPAIGN STARS: ${totalStars}/${STAGES.length * 3}  •  FRIENDS: ${save.friends.length}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#cbd5e1', backgroundColor: '#0f172a', padding: { x: 8, y: 4 }
    }).setOrigin(0.5);

    makeButton(this, cx, 252, 256, 48, 'CAMPAIGN MODE', 0x2563eb, '#ffffff', () => {
      this.scene.start('CampaignScene');
    });

    makeButton(this, cx, 314, 256, 48, 'ENDLESS GRIND', 0x059669, '#ffffff', () => {
      this.scene.start('GameScene', { mode: 'endless' });
    });

    makeButton(this, cx, 376, 256, 48, 'MULTIPLAYER (1v1 DUEL)', 0x7c3aed, '#ffffff', () => {
      this.scene.start('LobbyScene');
    });

    makeButton(this, cx, 438, 256, 48, 'CUSTOMIZATION SHOP', 0xd97706, '#ffffff', () => {
      this.scene.start('ShopScene');
    });

    makeButton(this, cx, 500, 256, 44, 'PREFERENCES & CONTROLS', 0x334155, '#e2e8f0', () => {
      this.scene.start('PrefsScene');
    });

    const muteLabel = synth.muted ? 'AUDIO: MUTED' : 'AUDIO: ON';
    makeButton(this, cx, 560, 165, 36, muteLabel, 0x1e293b, '#94a3b8', () => {
      synth.muted = !synth.muted;
      this.scene.restart();
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 2. 1v1 MULTIPLAYER LOBBY SCENE
// ==========================================
class LobbyScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  roomCode = '1024';
  statusTxt!: any;
  channel: any = null;
  playerId = 'P_' + Math.random().toString(36).substring(2, 7).toUpperCase();
  opponentId = 'RIVAL';
  matched = false;
  pingTimer: any = null;

  constructor() { super('LobbyScene'); }

  create() {
    this.matched = false;
    this.backdrop = new LiveCyberBackdrop(this, false);
    const cx = this.scale.width / 2;

    this.add.text(cx, 38, '1v1 ARENA LOBBY', { fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold', color: '#c084fc' }).setOrigin(0.5);

    const netStatus = sbClient ? `ONLINE (${this.playerId})` : 'OFFLINE: CHECK INDEX.HTML SCRIPT';
    this.add.text(cx, 68, netStatus, { fontFamily: 'monospace', fontSize: '11px', color: sbClient ? '#22c55e' : '#f43f5e' }).setOrigin(0.5);

    this.add.text(cx, 118, '4-DIGIT ROOM CODE:', { fontFamily: 'monospace', fontSize: '13px', color: '#94a3b8' }).setOrigin(0.5);
    const codeTxt = this.add.text(cx, 152, `[ ${this.roomCode} ]`, {
      fontFamily: 'monospace', fontSize: '30px', fontStyle: 'bold', color: '#00f0f0'
    }).setOrigin(0.5);

    makeButton(this, cx, 202, 220, 38, 'GENERATE NEW CODE', 0x1e293b, '#e2e8f0', () => {
      this.roomCode = String(Math.floor(1000 + Math.random() * 9000));
      codeTxt.setText(`[ ${this.roomCode} ]`);
    });

    this.statusTxt = this.add.text(cx, 265, 'Share code with friend & tap Join', {
      fontFamily: 'monospace', fontSize: '12px', color: '#94a3b8', align: 'center'
    }).setOrigin(0.5);

    makeButton(this, cx, 320, 260, 50, 'JOIN / HOST ROOM', 0x7c3aed, '#ffffff', () => {
      this.joinOnlineRoom();
    });

    makeButton(this, cx, 392, 260, 50, 'PRACTICE DUEL vs AI BOT', 0x0284c7, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('GameScene', {
        mode: 'multiplayer',
        isBot: true,
        playerId: this.playerId,
        opponentId: 'CYBER_BOT'
      });
    });

    this.add.text(cx, 472, 'DUEL RULES:\n• 2+ Lines or 3x Combo sends Garbage\n• Winner earns +100 GOLD & +2 DIA', {
      fontFamily: 'monospace', fontSize: '12px', color: '#cbd5e1', align: 'center', lineSpacing: 5
    }).setOrigin(0.5);

    makeButton(this, cx, 565, 180, 42, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }

  startMatch(oppId?: string) {
    if (this.matched) return;
    this.matched = true;
    if (oppId) this.opponentId = oppId;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.statusTxt.setText(`MATCHED vs ${this.opponentId}!`).setColor('#22c55e');
    this.time.delayedCall(500, () => {
      this.scene.start('GameScene', {
        mode: 'multiplayer',
        isBot: false,
        channel: this.channel,
        playerId: this.playerId,
        opponentId: this.opponentId
      });
    });
  }

  joinOnlineRoom() {
    if (!sbClient) {
      this.statusTxt.setText('Add Supabase CDN tag in index.html\nor play Practice vs AI Bot below!').setColor('#f43f5e');
      return;
    }
    this.cleanupChannel();
    this.matched = false;
    this.statusTxt.setText(`Connecting to Room ${this.roomCode}...`).setColor('#facc15');

    this.channel = sbClient.channel(`room_${this.roomCode}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.playerId }
      }
    });

    this.channel
      .on('broadcast', { event: 'lobby_ping' }, ({ payload }: any) => {
        if (payload.sender !== this.playerId && !this.matched) {
          this.channel.send({ type: 'broadcast', event: 'lobby_ping', payload: { sender: this.playerId } });
          this.startMatch(payload.sender);
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel.presenceState();
        const keys = Object.keys(state);
        if (keys.length >= 2) {
          const other = keys.find(k => k !== this.playerId);
          this.startMatch(other);
        }
      })
      .subscribe(async (status: string, err?: any) => {
        if (status === 'SUBSCRIBED') {
          this.statusTxt.setText(`In Room ${this.roomCode} — Waiting for P2...`).setColor('#38bdf8');
          await this.channel.track({ online_at: Date.now() });
          this.channel.send({ type: 'broadcast', event: 'lobby_ping', payload: { sender: this.playerId } });
          this.pingTimer = setInterval(() => {
            if (!this.matched && this.channel) {
              this.channel.send({ type: 'broadcast', event: 'lobby_ping', payload: { sender: this.playerId } });
            }
          }, 1500);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          const reason = err?.message || status;
          this.statusTxt.setText(`Error: ${reason}`).setColor('#f43f5e');
        }
      });
  }

  cleanupChannel() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.channel && sbClient) {
      sbClient.removeChannel(this.channel);
      this.channel = null;
    }
  }
}

// ==========================================
// 3. CAMPAIGN STAGE SELECT SCENE
// ==========================================
class CampaignScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('CampaignScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 35, 'CAMPAIGN STAGES', { fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold', color: '#00f0f0' }).setOrigin(0.5);

    STAGES.forEach((st, idx) => {
      const y = 95 + idx * 82;
      const earned = save.stars[st.id] || 0;
      const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
      const unlocked = st.id === 1 || (save.stars[st.id - 1] || 0) >= 1;

      const label = unlocked ? `${st.name}  [${starStr}]\nGoal: ${st.goalLines} Lines | 3★ < ${st.star3Sec}s` : `LOCKED - Clear Stage ${st.id - 1}`;
      makeButton(this, cx, y, 310, 66, label, unlocked ? 0x1e293b : 0x0f172a, unlocked ? '#f8fafc' : '#475569', () => {
        if (unlocked) this.scene.start('GameScene', { mode: 'campaign', stage: st });
      });
    });

    makeButton(this, cx, 635, 180, 44, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 4. DUAL-CURRENCY CUSTOMIZATION SHOP
// ==========================================
class ShopScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('ShopScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 26, 'CUSTOMIZATION SHOP', { fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#facc15' }).setOrigin(0.5);
    this.add.text(cx, 52, `GOLD: ${save.gold}   |   DIAMONDS: ${save.diamonds}`, { fontFamily: 'monospace', fontSize: '13px', color: '#e2e8f0' }).setOrigin(0.5);

    SHOP_ITEMS.forEach((item, idx) => {
      const y = 92 + idx * 54;
      const isUnlocked = save.unlocked.includes(item.id);
      const isEquipped = save.equipped[item.category] === item.id;

      let status = '';
      let btnColor = 0x1e293b;
      if (isEquipped) {
        status = 'EQUIPPED';
        btnColor = 0x059669;
      } else if (isUnlocked) {
        status = 'EQUIP';
        btnColor = 0x2563eb;
      } else {
        status = `${item.price} ${item.currency === 'gold' ? 'GOLD' : 'DIA'}`;
        btnColor = item.currency === 'gold' ? 0xb45309 : 0x0284c7;
      }

      const tag = item.category.toUpperCase();
      makeButton(this, cx, y, 320, 44, `[${tag}] ${item.name} - ${status}`, btnColor, '#ffffff', () => {
        if (isUnlocked) {
          save.equipped[item.category] = item.id;
          writeSave(save);
          this.scene.restart();
        } else if (item.currency === 'gold' && save.gold >= item.price) {
          save.gold -= item.price;
          save.unlocked.push(item.id);
          save.equipped[item.category] = item.id;
          writeSave(save);
          this.scene.restart();
        } else if (item.currency === 'diamonds' && save.diamonds >= item.price) {
          save.diamonds -= item.price;
          save.unlocked.push(item.id);
          save.equipped[item.category] = item.id;
          writeSave(save);
          this.scene.restart();
        }
      });
    });

    makeButton(this, cx, 592, 280, 34, '+500 GOLD / +25 DIA (TEST)', 0x4c1d95, '#e9d5ff', () => {
      save.gold += 500;
      save.diamonds += 25;
      writeSave(save);
      this.scene.restart();
    });

    makeButton(this, cx, 645, 180, 42, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 5. PREFERENCES & CONTROLS SCENE
// ==========================================
class PrefsScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('PrefsScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 45, 'PLAYER PREFERENCES', { fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#00f0f0' }).setOrigin(0.5);

    makeButton(this, cx, 130, 280, 48, `GHOST PIECE: ${save.prefs.ghost ? 'ON' : 'OFF'}`, 0x1e293b, '#ffffff', () => {
      save.prefs.ghost = !save.prefs.ghost;
      writeSave(save);
      this.scene.restart();
    });

    makeButton(this, cx, 194, 280, 48, `BOARD GRID LINES: ${save.prefs.grid ? 'ON' : 'OFF'}`, 0x1e293b, '#ffffff', () => {
      save.prefs.grid = !save.prefs.grid;
      writeSave(save);
      this.scene.restart();
    });

    const sensLabel = save.prefs.sensitivity <= 0.75 ? 'HIGH (FAST)' : save.prefs.sensitivity >= 1.05 ? 'LOW (PRECISE)' : 'NORMAL';
    makeButton(this, cx, 258, 280, 48, `HORIZONTAL SENS: ${sensLabel}`, 0x1e293b, '#ffffff', () => {
      save.prefs.sensitivity = save.prefs.sensitivity === 0.9 ? 0.72 : save.prefs.sensitivity === 0.72 ? 1.1 : 0.9;
      writeSave(save);
      this.scene.restart();
    });

    this.add.text(cx, 395, 'CALIBRATED TOUCH CONTROLS:\n• Tap Anywhere: Rotate Piece\n• [ HOLD ] Button: Swap Hold Piece\n• Drag Left/Right: Axis-Locked Move\n• Steady Drag Down: Controlled Soft Drop\n• Fast Flick Down: Straight Hard Drop\n• 1.0s Floor Delay: Slide & Spin to Tuck!', {
      fontFamily: 'monospace', fontSize: '12px', color: '#cbd5e1', lineSpacing: 6
    }).setOrigin(0.5);

    makeButton(this, cx, 565, 180, 44, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 6. CORE GAMEPLAY SCENE (HD 3D, 1s LOCK DELAY, AXIS-LOCKED CONTROLS)
// ==========================================
class GameScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  save!: SaveData;
  mode: 'endless' | 'campaign' | 'multiplayer' = 'endless';
  stage?: StageDef;
  isBot = false;
  channel: any = null;
  playerId = '';
  opponentId = 'RIVAL';
  botAttackTimer = 0;
  botHp = 100;

  // Rematch & Post-Match State
  myRematchReady = false;
  oppRematchReady = false;
  rematchStatusTxt: any = null;

  board!: (CellData | null)[][];
  offsetX!: number;
  offsetY!: number;
  linesCleared = 0;
  elapsedSec = 0;
  combo = 0;
  bag: string[] = [];
  nextKey!: string;
  holdKey: string | null = null;
  canHold = true;
  currKey!: string;
  currMatrix!: number[][];
  currColor!: number;
  currX = 0;
  currY = 0;

  // Gravity & 1.0-Second Floor Lock Delay
  dropTimer = 0;
  dropInterval = 680;
  softDropping = false;
  lockDelayTimer = 0;
  readonly LOCK_DELAY_MS = 1000;
  lockMoveResets = 0;
  readonly MAX_LOCK_RESETS = 15;

  // Axis-Locking Gesture State
  gestureAxis: 'NONE' | 'H' | 'V' = 'NONE';
  gameOver = false;

  freezeTimer = 0;
  fogTimer = 0;
  invertTimer = 0;
  nextIsOmniDot = false;

  boardGfx!: any;
  uiGfx!: any;
  topText!: any;
  statusText!: any;
  bannerText!: any;
  holdBtnTxt!: any;
  holdBtnGfx!: any;

  constructor() { super('GameScene'); }

  init(data: any) {
    this.mode = data.mode || 'endless';
    this.stage = data.stage;
    this.isBot = !!data.isBot;
    this.channel = data.channel || null;
    this.playerId = data.playerId || 'PLAYER';
    this.opponentId = data.opponentId || (this.isBot ? 'CYBER_BOT' : 'RIVAL');
  }

  create() {
    this.backdrop = new LiveCyberBackdrop(this, false);
    this.save = loadSave();
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.offsetX = (this.scale.width - COLS * CELL) / 2;
    this.offsetY = 126;
    this.linesCleared = 0;
    this.elapsedSec = 0;
    this.combo = 0;
    this.holdKey = null;
    this.canHold = true;
    this.gameOver = false;
    this.softDropping = false;
    this.gestureAxis = 'NONE';
    this.lockDelayTimer = 0;
    this.lockMoveResets = 0;
    this.myRematchReady = false;
    this.oppRematchReady = false;
    this.rematchStatusTxt = null;
    this.freezeTimer = this.fogTimer = this.invertTimer = 0;
    this.nextIsOmniDot = false;
    this.botAttackTimer = 0;
    this.botHp = 100;
    this.dropInterval = this.stage ? this.stage.speedMs : 680;

    if (!this.textures.exists('spark')) {
      const gfx = this.make.graphics({ x: 0, y: 0, add: false });
      gfx.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 8);
      gfx.generateTexture('spark', 8, 8);
    }

    this.uiGfx = this.add.graphics();
    this.boardGfx = this.add.graphics();

    // Top-Left Hold Label + Compact Tactical Hold Button
    this.add.text(this.offsetX + 27, 14, 'HOLD', { fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#94a3b8' }).setOrigin(0.5, 0);

    const holdBtn = makeButton(
      this,
      this.offsetX + 27,
      96,
      54,
      22,
      'HOLD',
      0x1e293b,
      '#00f0f0',
      () => {
        if (!this.gameOver) this.holdPiece();
      },
      '10px'
    );
    this.holdBtnGfx = holdBtn.g;
    this.holdBtnTxt = holdBtn.txt;

    // Top-Right Next Label
    this.add.text(this.offsetX + COLS * CELL - 27, 14, 'NEXT', { fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#94a3b8' }).setOrigin(0.5, 0);

    this.topText = this.add.text(this.scale.width / 2, 34, '', {
      fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: '#facc15'
    }).setOrigin(0.5);

    this.statusText = this.add.text(this.scale.width / 2, 58, 'READY', {
      fontFamily: 'monospace', fontSize: '12px', color: '#38bdf8'
    }).setOrigin(0.5);

    const exitBtn = this.add.text(this.scale.width / 2, 84, '[ EXIT ]', {
      fontFamily: 'monospace', fontSize: '12px', color: '#f43f5e'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    exitBtn.on('pointerdown', (_p: any, _lx: number, _ly: number, ev: any) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      this.leaveMultiplayer();
      this.scene.start('MenuScene');
    });

    this.bannerText = this.add.text(this.scale.width / 2, this.scale.height / 2, '', {
      fontFamily: 'monospace', fontSize: '24px', fontStyle: 'bold', color: '#00f0f0', align: 'center',
      stroke: '#0b0e14', strokeThickness: 6
    }).setOrigin(0.5).setAlpha(0).setDepth(15);

    if (this.mode === 'multiplayer' && this.channel) {
      this.channel.unsubscribe();
      this.channel = sbClient.channel(this.channel.topic, {
        config: { broadcast: { self: false } }
      });

      this.channel
        .on('broadcast', { event: 'pvp_event' }, ({ payload }: any) => {
          if (payload.sender === this.playerId) return;
          if (payload.sender) this.opponentId = payload.sender;

          if (payload.type === 'attack' && !this.gameOver) {
            this.receiveGarbage(payload.lines, payload.twist);
          } else if (payload.type === 'ko' && !this.gameOver) {
            this.showMultiplayerEndModal(true);
          } else if (payload.type === 'emote') {
            this.showFloatingEmote(`${this.opponentId}: "${payload.text}"`, '#38bdf8');
          } else if (payload.type === 'friend_req') {
            this.showFloatingEmote(`${this.opponentId} ADDED YOU!`, '#22c55e');
          } else if (payload.type === 'rematch_req') {
            this.oppRematchReady = true;
            this.checkRematchStart();
          }
        })
        .subscribe();
    }

    this.nextKey = this.drawFromBag();
    this.spawnPiece();
    this.setupGestures();
  }

  leaveMultiplayer() {
    if (this.channel && sbClient) {
      sbClient.removeChannel(this.channel);
      this.channel = null;
    }
  }

  receiveGarbage(lines: number, twist?: TwistType) {
    synth.sfxPowerDown();
    this.cameras.main.shake(150, 0.01);
    const hole = Math.floor(Math.random() * COLS);
    for (let i = 0; i < lines; i++) {
      this.board.shift();
      const row: (CellData | null)[] = Array.from({ length: COLS }, (_, c) =>
        c === hole ? null : { color: 0x64748b }
      );
      this.board.push(row);
    }
    if (twist) this.activateTwist(twist);
    else this.showBanner(`INCOMING!\n+${lines} GARBAGE`, '#f43f5e');
  }

  sendMultiplayerAttack(lines: number, twist?: TwistType) {
    if (this.mode !== 'multiplayer') return;
    if (this.isBot) {
      this.botHp = Math.max(0, this.botHp - lines * 14);
      if (this.botHp === 0) this.showMultiplayerEndModal(true);
    } else if (this.channel) {
      this.channel.send({
        type: 'broadcast',
        event: 'pvp_event',
        payload: { sender: this.playerId, type: 'attack', lines, twist }
      });
    }
  }

  showFloatingEmote(text: string, color: string) {
    synth.sfxEmote();
    const cx = this.scale.width / 2;
    const bubble = this.add.text(cx, 132, text, {
      fontFamily: 'monospace',
      fontSize: '14px',
      fontStyle: 'bold',
      color,
      backgroundColor: '#0f172a',
      padding: { x: 12, y: 6 },
      stroke: '#ffffff',
      strokeThickness: 1
    }).setOrigin(0.5).setDepth(50).setScale(0.7);

    this.tweens.add({
      targets: bubble,
      y: 105,
      scale: 1,
      duration: 260,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(1700, () => {
          this.tweens.add({
            targets: bubble,
            alpha: 0,
            y: 90,
            duration: 350,
            onComplete: () => bubble.destroy()
          });
        });
      }
    });
  }

  checkRematchStart() {
    if (this.myRematchReady && this.oppRematchReady) {
      if (this.rematchStatusTxt) {
        this.rematchStatusTxt.setText('BOTH READY! STARTING ROUND...').setColor('#22c55e');
      }
      this.time.delayedCall(550, () => {
        this.scene.restart({
          mode: 'multiplayer',
          isBot: this.isBot,
          channel: this.channel,
          playerId: this.playerId,
          opponentId: this.opponentId
        });
      });
    } else if (this.oppRematchReady && this.rematchStatusTxt) {
      this.rematchStatusTxt.setText('OPPONENT WANTS A REMATCH!').setColor('#facc15');
    } else if (this.myRematchReady && this.rematchStatusTxt) {
      this.rematchStatusTxt.setText('WAITING FOR OPPONENT...').setColor('#38bdf8');
    }
  }

  showMultiplayerEndModal(didWin: boolean) {
    if (this.gameOver) return;
    this.gameOver = true;
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    if (didWin) {
      synth.sfxWinFanfare();
      this.save.gold += 100;
      this.save.diamonds += 2;
      writeSave(this.save);
      this.cameras.main.flash(350, 250, 204, 21);

      [0, 350, 700].forEach((delay, i) => {
        this.time.delayedCall(delay, () => {
          const px = cx + (i === 0 ? 0 : i === 1 ? -85 : 85);
          const py = 210 + (i % 2) * 35;
          const p = this.add.particles(px, py, 'spark', {
            speed: { min: 110, max: 320 },
            scale: { start: 1.6, end: 0 },
            lifespan: 750,
            tint: [0xfacc15, 0x00f0f0, 0x22c55e, 0xc084fc],
            quantity: 35
          }).setDepth(35);
          this.time.delayedCall(800, () => p.destroy());
        });
      });
    } else {
      synth.sfxLoseFanfare();
      this.cameras.main.shake(320, 0.018);
      this.cameras.main.flash(350, 244, 63, 94);
    }

    const dim = this.add.graphics().setDepth(25);
    dim.fillStyle(0x05070a, 0.84).fillRect(0, 0, this.scale.width, this.scale.height);

    const cardW = 324;
    const cardH = 430;
    const card = this.add.graphics().setDepth(26);
    card.fillStyle(0x0f172a, 0.98).fillRoundedRect(cx - cardW / 2, cy - cardH / 2 + 10, cardW, cardH, 16);
    card.lineStyle(3, didWin ? 0xfacc15 : 0xf43f5e, 1).strokeRoundedRect(cx - cardW / 2, cy - cardH / 2 + 10, cardW, cardH, 16);

    const titleTxt = this.add.text(cx, cy - 165, didWin ? 'YOU WIN!' : 'YOU LOSE', {
      fontFamily: 'monospace',
      fontSize: '42px',
      fontStyle: 'bold',
      color: didWin ? '#facc15' : '#f43f5e',
      stroke: '#000000',
      strokeThickness: 6
    }).setOrigin(0.5).setDepth(30).setScale(0.2);

    this.tweens.add({
      targets: titleTxt,
      scale: 1,
      duration: 420,
      ease: 'Back.easeOut'
    });

    const subStr = didWin
      ? `VICTORY vs ${this.opponentId}\n+100 GOLD   |   +2 DIAMONDS`
      : `DEFEATED BY ${this.opponentId}\nBETTER LUCK NEXT ROUND!`;
    this.add.text(cx, cy - 108, subStr, {
      fontFamily: 'monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color: didWin ? '#22c55e' : '#fca5a5',
      align: 'center',
      lineSpacing: 4
    }).setOrigin(0.5).setDepth(30);

    this.add.text(cx, cy - 68, `LINES CLEARED: ${this.linesCleared}   |   TIME: ${Math.floor(this.elapsedSec)}s`, {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#94a3b8'
    }).setOrigin(0.5).setDepth(30);

    this.add.text(cx, cy - 42, 'SEND QUICK MESSAGE:', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#64748b'
    }).setOrigin(0.5).setDepth(30);

    const emotes = ['GG!', 'TOO EZ!', 'CLOSE!', 'AGAIN!'];
    emotes.forEach((msg, idx) => {
      const ex = cx - 114 + idx * 76;
      const btn = makeButton(this, ex, cy - 16, 70, 30, msg, 0x1e293b, '#e2e8f0', () => {
        this.showFloatingEmote(`YOU: "${msg}"`, '#facc15');
        if (this.channel && !this.isBot) {
          this.channel.send({
            type: 'broadcast',
            event: 'pvp_event',
            payload: { sender: this.playerId, type: 'emote', text: msg }
          });
        }
      }, '11px');
      btn.g.setDepth(30);
      btn.txt.setDepth(31);
      btn.zone.setDepth(32);
    });

    this.rematchStatusTxt = this.add.text(cx, cy + 20, 'READY FOR ANOTHER ROUND?', {
      fontFamily: 'monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#94a3b8'
    }).setOrigin(0.5).setDepth(30);

    const rematchBtn = makeButton(this, cx, cy + 56, 260, 44, 'REMATCH', 0x7c3aed, '#ffffff', () => {
      if (this.myRematchReady) return;
      this.myRematchReady = true;
      rematchBtn.txt.setText('REMATCH SENT ✓');
      if (this.isBot) {
        this.oppRematchReady = true;
        this.checkRematchStart();
      } else if (this.channel) {
        this.channel.send({
          type: 'broadcast',
          event: 'pvp_event',
          payload: { sender: this.playerId, type: 'rematch_req' }
        });
        this.checkRematchStart();
      }
    }, '15px');
    rematchBtn.g.setDepth(30);
    rematchBtn.txt.setDepth(31);
    rematchBtn.zone.setDepth(32);

    const alreadyFriend = this.save.friends.includes(this.opponentId);
    const friendLabel = alreadyFriend ? `FRIEND ADDED (${this.opponentId}) ✓` : `ADD FRIEND (${this.opponentId})`;
    const friendBtn = makeButton(
      this,
      cx,
      cy + 112,
      260,
      40,
      friendLabel,
      alreadyFriend ? 0x059669 : 0x0284c7,
      '#ffffff',
      () => {
        if (!this.save.friends.includes(this.opponentId)) {
          this.save.friends.push(this.opponentId);
          writeSave(this.save);
          friendBtn.txt.setText(`FRIEND ADDED (${this.opponentId}) ✓`);
          this.showFloatingEmote(`ADDED ${this.opponentId} TO FRIENDS!`, '#22c55e');
          if (this.channel && !this.isBot) {
            this.channel.send({
              type: 'broadcast',
              event: 'pvp_event',
              payload: { sender: this.playerId, type: 'friend_req' }
            });
          }
        }
      },
      '12px'
    );
    friendBtn.g.setDepth(30);
    friendBtn.txt.setDepth(31);
    friendBtn.zone.setDepth(32);

    const exitModalBtn = makeButton(this, cx, cy + 166, 260, 40, 'EXIT TO MENU', 0x334155, '#f8fafc', () => {
      this.leaveMultiplayer();
      this.scene.start('MenuScene');
    }, '13px');
    exitModalBtn.g.setDepth(30);
    exitModalBtn.txt.setDepth(31);
    exitModalBtn.zone.setDepth(32);
  }

  getEquippedColor(category: 'block' | 'frame' | 'trail'): number {
    const id = this.save.equipped[category];
    return SHOP_ITEMS.find(i => i.id === id)?.color ?? 0xffffff;
  }

  drawFromBag(): string {
    if (this.bag.length === 0) {
      this.bag = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  spawnPiece(forcedKey: string | null = null) {
    // Prevent soft-drop carry-over onto the newly spawned piece
    this.softDropping = false;
    this.gestureAxis = 'NONE';
    this.lockDelayTimer = 0;
    this.lockMoveResets = 0;

    if (forcedKey) this.currKey = forcedKey;
    else if (this.nextIsOmniDot) {
      this.currKey = 'DOT';
      this.nextIsOmniDot = false;
    } else {
      this.currKey = this.nextKey;
      this.nextKey = this.drawFromBag();
    }

    const def = SHAPES[this.currKey];
    this.currMatrix = def.matrix.map((r: number[]) => [...r]);
    const skinId = this.save.equipped.block;
    this.currColor = skinId === 'block_neon' ? def.color : this.getEquippedColor('block');

    this.currX = Math.floor(COLS / 2) - Math.ceil(this.currMatrix[0].length / 2);
    this.currY = 0;
    this.canHold = true;
    this.updateHoldButtonVisual();

    if (this.collides(this.currX, this.currY, this.currMatrix)) {
      this.handleTopOut();
    }
  }

  updateHoldButtonVisual() {
    if (!this.holdBtnTxt) return;
    if (this.canHold && this.currKey !== 'DOT') {
      this.holdBtnTxt.setColor('#00f0f0').setAlpha(1);
    } else {
      this.holdBtnTxt.setColor('#475569').setAlpha(0.6);
    }
  }

  // Resets the 1-second floor lock timer when sliding or rotating on the ground
  registerFloorAdjustment() {
    if (this.collides(this.currX, this.currY + 1, this.currMatrix) && this.lockMoveResets < this.MAX_LOCK_RESETS) {
      this.lockDelayTimer = 0;
      this.lockMoveResets++;
    }
  }

  handleTopOut() {
    if (this.mode === 'campaign') {
      this.gameOver = true;
      this.showBanner('STAGE FAILED!\nTAP EXIT', '#f43f5e');
    } else if (this.mode === 'multiplayer') {
      if (this.channel && !this.isBot) {
        this.channel.send({
          type: 'broadcast',
          event: 'pvp_event',
          payload: { sender: this.playerId, type: 'ko' }
        });
      }
      this.showMultiplayerEndModal(false);
    } else {
      this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      this.combo = 0;
      this.freezeTimer = this.fogTimer = this.invertTimer = 0;
      this.showBanner('ENDLESS RESET!', '#f43f5e');
    }
  }

  // --- AXIS-LOCKED PRECISION GESTURE CONTROLLER ---
  setupGestures() {
    let startX = 0;
    let startY = 0;
    let lastMoveX = 0;
    let startTime = 0;
    let pointerActive = false;

    this.input.on('pointerdown', (p: any) => {
      if (this.gameOver) return;
      synth.init();
      startX = lastMoveX = p.x;
      startY = p.y;
      startTime = p.time;
      this.gestureAxis = 'NONE';
      this.softDropping = false;
      pointerActive = true;
    });

    this.input.on('pointermove', (p: any) => {
      if (!p.isDown || !pointerActive || this.gameOver) return;
      const totalDx = p.x - startX;
      const totalDy = p.y - startY;

      // 1. Determine axis lock after passing 14px deadzone
      if (this.gestureAxis === 'NONE') {
        if (Math.abs(totalDx) >= 14 || Math.abs(totalDy) >= 14) {
          // Require clear downward intent before locking vertical; otherwise horizontal
          if (totalDy > 16 && Math.abs(totalDy) > Math.abs(totalDx) * 1.15) {
            this.gestureAxis = 'V';
          } else if (Math.abs(totalDx) >= 14) {
            this.gestureAxis = 'H';
            lastMoveX = startX;
          }
        }
      }

      // 2. Horizontal Axis Locked: Move columns cleanly without triggering drops
      if (this.gestureAxis === 'H') {
        const dx = p.x - lastMoveX;
        const stepThreshold = CELL * this.save.prefs.sensitivity;
        if (Math.abs(dx) >= stepThreshold) {
          const invertMult = this.invertTimer > 0 ? -1 : 1;
          const step = Math.sign(dx) * invertMult;
          if (!this.collides(this.currX + step, this.currY, this.currMatrix)) {
            this.currX += step;
            synth.sfxMove();
            this.registerFloorAdjustment();
          }
          lastMoveX += Math.sign(dx) * stepThreshold;
        }
      }

      // 3. Vertical Axis Locked: Controlled soft drop (sideways drift completely ignored)
      if (this.gestureAxis === 'V') {
        if (totalDy > 38) {
          this.softDropping = true;
        } else {
          this.softDropping = false;
        }
      }
    });

    this.input.on('pointerup', (p: any) => {
      if (!pointerActive || this.gameOver) return;
      pointerActive = false;
      this.softDropping = false;

      const totalDx = p.x - startX;
      const totalDy = p.y - startY;
      const dt = Math.max(p.time - startTime, 1);
      const velocityY = totalDy / dt;

      // Fast vertical flick -> Straight Hard Drop to current column
      if (this.gestureAxis === 'V' && totalDy > 58 && velocityY > 0.68) {
        this.gestureAxis = 'NONE';
        this.hardDrop();
        return;
      }

      // Clean single tap (no axis movement) -> Rotate Piece
      if (this.gestureAxis === 'NONE' && Math.abs(totalDx) < 14 && Math.abs(totalDy) < 14) {
        this.rotatePiece();
      }

      this.gestureAxis = 'NONE';
    });
  }

  rotatePiece() {
    const N = this.currMatrix.length;
    const rotated = Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => this.currMatrix[N - 1 - c][r])
    );
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!this.collides(this.currX + kick, this.currY, rotated)) {
        this.currX += kick;
        this.currMatrix = rotated;
        synth.sfxRotate();
        this.registerFloorAdjustment();
        return;
      }
    }
  }

  holdPiece() {
    if (!this.canHold || this.currKey === 'DOT') return;
    const prevHold = this.holdKey;
    this.holdKey = this.currKey;
    this.spawnPiece(prevHold);
    this.canHold = false;
    this.updateHoldButtonVisual();
    synth.sfxRotate();
  }

  hardDrop() {
    const startDropY = this.currY;
    while (!this.collides(this.currX, this.currY + 1, this.currMatrix)) {
      this.currY++;
    }
    if (this.currY > startDropY) {
      const trailColor = this.save.equipped.trail === 'trail_std' ? this.currColor : this.getEquippedColor('trail');
      const trail = this.add.graphics();
      trail.fillStyle(trailColor, 0.3);
      trail.fillRect(
        this.offsetX + this.currX * CELL,
        this.offsetY + startDropY * CELL,
        this.currMatrix[0].length * CELL,
        (this.currY - startDropY + 1) * CELL
      );
      this.tweens.add({ targets: trail, alpha: 0, duration: 240, onComplete: () => trail.destroy() });
    }
    this.cameras.main.shake(65, 0.004);
    synth.sfxDrop();
    this.lockPiece();
  }

  collides(nx: number, ny: number, matrix: number[][]) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const bx = nx + c, by = ny + r;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && this.board[by][bx] !== null) return true;
      }
    }
    return false;
  }

  lockPiece() {
    this.softDropping = false;
    this.lockDelayTimer = 0;
    const spawnTwist = Math.random() < 0.28;
    const twists: TwistType[] = ['LASER', 'FREEZE', 'OMNIDOT', 'FOG', 'INVERT'];
    const chosenTwist = twists[Math.floor(Math.random() * twists.length)];
    let twistPlaced = false;

    for (let r = 0; r < this.currMatrix.length; r++) {
      for (let c = 0; c < this.currMatrix[r].length; c++) {
        if (this.currMatrix[r][c] && this.currY + r >= 0) {
          const cell: CellData = { color: this.currColor };
          if (spawnTwist && !twistPlaced) {
            cell.twist = chosenTwist;
            twistPlaced = true;
          }
          this.board[this.currY + r][this.currX + c] = cell;
        }
      }
    }
    this.clearLines();
    if (!this.gameOver) this.spawnPiece();
  }

  clearLines() {
    let cleared = 0;
    const triggeredTwists: TwistType[] = [];

    for (let r = ROWS - 1; r >= 0; r--) {
      if (this.board[r].every(cell => cell !== null)) {
        for (const cell of this.board[r]) {
          if (cell?.twist) triggeredTwists.push(cell.twist);
        }
        this.board.splice(r, 1);
        this.board.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      this.linesCleared += cleared;
      this.combo++;
      synth.sfxClear(this.combo);

      if (this.mode === 'multiplayer' && (cleared >= 2 || this.combo >= 3)) {
        const garbageCount = cleared >= 4 ? 4 : cleared >= 2 ? cleared - 1 : 1;
        const debuff: TwistType | undefined = Math.random() < 0.25 ? (Math.random() < 0.5 ? 'FOG' : 'INVERT') : undefined;
        this.sendMultiplayerAttack(garbageCount, debuff);
        this.showBanner(`SENT ${garbageCount} GARBAGE!`, '#c084fc');
      }

      if (cleared >= 4 || this.combo >= 4) {
        this.triggerComboBurst(cleared >= 4 ? 'QUAD CLEAR!' : `${this.combo}x COMBO!`);
      }

      for (const twist of triggeredTwists) this.activateTwist(twist);

      if (this.mode === 'campaign' && this.stage && this.linesCleared >= this.stage.goalLines) {
        this.completeCampaignStage();
      }
    } else {
      this.combo = 0;
    }
  }

  completeCampaignStage() {
    this.gameOver = true;
    synth.sfxPowerUp();
    const st = this.stage!;
    const t = Math.floor(this.elapsedSec);
    const stars = t <= st.star3Sec ? 3 : t <= st.star2Sec ? 2 : 1;

    const prevStars = this.save.stars[st.id] || 0;
    let goldAward = Math.round(st.rewardGold * 0.15);
    let diaAward = 0;

    if (stars > prevStars) {
      this.save.stars[st.id] = stars;
      goldAward = Math.round(st.rewardGold * (stars / 3));
      if (stars === 3 && prevStars < 3) diaAward = 2;
    }

    this.save.gold += goldAward;
    this.save.diamonds += diaAward;
    writeSave(this.save);

    const starIcons = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    this.showBanner(`STAGE CLEAR!\n${starIcons} (${t}s)\n+${goldAward} GOLD${diaAward ? ` +${diaAward} DIA` : ''}`, '#facc15');
    this.time.delayedCall(2600, () => this.scene.start('CampaignScene'));
  }

  activateTwist(twist: TwistType) {
    if (twist === 'LASER') {
      synth.sfxPowerUp();
      this.board.splice(ROWS - 2, 2);
      this.board.unshift(Array(COLS).fill(null), Array(COLS).fill(null));
      this.linesCleared += 2;
      this.showBanner('POWER-UP:\nLASER ROW!', '#00f0f0');
    } else if (twist === 'FREEZE') {
      synth.sfxPowerUp();
      this.freezeTimer = 7000;
      this.showBanner('POWER-UP:\nTIME FREEZE!', '#38bdf8');
    } else if (twist === 'OMNIDOT') {
      synth.sfxPowerUp();
      this.nextIsOmniDot = true;
      this.showBanner('POWER-UP:\n1x1 OMNI-DOT!', '#facc15');
    } else if (twist === 'FOG') {
      synth.sfxPowerDown();
      this.fogTimer = 6000;
      this.showBanner('POWER-DOWN:\nFOG OF WAR!', '#f43f5e');
    } else if (twist === 'INVERT') {
      synth.sfxPowerDown();
      this.invertTimer = 6000;
      this.showBanner('POWER-DOWN:\nINVERTED SWIPE!', '#a855f7');
    }
  }

  triggerComboBurst(label: string) {
    this.cameras.main.shake(180, 0.012);
    if (this.mode === 'endless' && Math.random() < 0.22) {
      const bonus = Phaser.Math.Between(12, 28);
      this.save.gold += bonus;
      writeSave(this.save);
      label += `\n+${bonus} GOLD BLOCKS!`;
    }
    this.showBanner(label, '#facc15');

    const particles = this.add.particles(this.scale.width / 2, this.offsetY + (ROWS * CELL) / 2, 'spark', {
      speed: { min: 120, max: 360 },
      scale: { start: 1.5, end: 0 },
      lifespan: 600,
      tint: [0xfacc15, 0x00f0f0, 0xf43f5e],
      quantity: 35
    });
    this.time.delayedCall(650, () => particles.destroy());
  }

  showBanner(text: string, color: string) {
    this.bannerText.setText(text).setColor(color).setAlpha(1).setScale(0.75);
    this.tweens.killTweensOf(this.bannerText);
    this.tweens.add({ targets: this.bannerText, scale: 1.1, alpha: 0, duration: 1200, ease: 'Back.easeOut' });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
    if (this.gameOver) return;
    this.elapsedSec += delta / 1000;

    if (this.mode === 'multiplayer' && this.isBot) {
      this.botAttackTimer += delta;
      if (this.botAttackTimer >= 11000) {
        this.botAttackTimer = 0;
        this.receiveGarbage(Phaser.Math.Between(1, 2));
      }
    }

    if (this.mode === 'campaign' && this.stage) {
      this.topText.setText(`${this.linesCleared}/${this.stage.goalLines}L | ${Math.floor(this.elapsedSec)}s`);
    } else if (this.mode === 'multiplayer') {
      this.topText.setText(this.isBot ? `BOT HP: ${this.botHp}%` : `vs ${this.opponentId}`);
    } else {
      this.topText.setText(`GOLD: ${this.save.gold}`);
    }

    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - delta);
    if (this.fogTimer > 0) this.fogTimer = Math.max(0, this.fogTimer - delta);
    if (this.invertTimer > 0) this.invertTimer = Math.max(0, this.invertTimer - delta);

    if (this.freezeTimer > 0) this.statusText.setText(`FREEZE: ${(this.freezeTimer / 1000).toFixed(1)}s`).setColor('#38bdf8');
    else if (this.invertTimer > 0) this.statusText.setText(`INVERTED: ${(this.invertTimer / 1000).toFixed(1)}s`).setColor('#a855f7');
    else if (this.fogTimer > 0) this.statusText.setText(`FOG: ${(this.fogTimer / 1000).toFixed(1)}s`).setColor('#f43f5e');
    else this.statusText.setText(this.combo > 1 ? `${this.combo}x COMBO` : this.mode.toUpperCase()).setColor('#94a3b8');

    const isGrounded = this.collides(this.currX, this.currY + 1, this.currMatrix);

    if (isGrounded) {
      // 1.0-Second Floor Lock Delay Window (allows sliding/rotating into tucks)
      this.lockDelayTimer += delta;
      if (this.lockDelayTimer >= this.LOCK_DELAY_MS) {
        this.lockPiece();
      }
    } else {
      this.lockDelayTimer = 0;
      if (this.freezeTimer === 0 || this.softDropping) {
        this.dropTimer += delta;
        // Controlled 95ms soft drop (accurate, never auto-slams)
        const speed = this.softDropping ? 95 : this.dropInterval;
        if (this.dropTimer >= speed) {
          this.dropTimer = 0;
          this.currY++;
        }
      }
    }

    this.drawAll();
  }

  drawAll() {
    this.uiGfx.clear();
    this.boardGfx.clear();

    this.drawMiniBox(this.offsetX, 32, this.holdKey);
    this.drawMiniBox(this.offsetX + COLS * CELL - 54, 32, this.nextIsOmniDot ? 'DOT' : this.nextKey);

    const boardW = COLS * CELL;
    const boardH = ROWS * CELL;

    // 3D Recessed Arena Well & Outer Frame
    this.boardGfx.fillStyle(0x060911, 0.88).fillRect(this.offsetX, this.offsetY, boardW, boardH);
    const frameColor = this.freezeTimer > 0 ? 0x38bdf8 : this.getEquippedColor('frame');
    this.boardGfx.lineStyle(3, shadeColor(frameColor, -35), 1).strokeRect(this.offsetX - 3, this.offsetY - 3, boardW + 6, boardH + 6);
    this.boardGfx.lineStyle(1.5, frameColor, 1).strokeRect(this.offsetX - 1, this.offsetY - 1, boardW + 2, boardH + 2);

    if (this.save.prefs.grid) {
      this.boardGfx.lineStyle(1, 0x1e293b, 0.45);
      for (let c = 1; c < COLS; c++) this.boardGfx.lineBetween(this.offsetX + c * CELL, this.offsetY, this.offsetX + c * CELL, this.offsetY + boardH);
      for (let r = 1; r < ROWS; r++) this.boardGfx.lineBetween(this.offsetX, this.offsetY + r * CELL, this.offsetX + boardW, this.offsetY + r * CELL);
    }

    // Locked 3D Board Cells
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.board[r][c];
        if (cell) {
          this.drawCell(c, r, cell.color, 1);
          if (cell.twist) {
            const isGood = cell.twist === 'LASER' || cell.twist === 'FREEZE' || cell.twist === 'OMNIDOT';
            this.boardGfx.fillStyle(isGood ? 0xffffff : 0x0b0e14, 0.92);
            this.boardGfx.fillCircle(this.offsetX + c * CELL + CELL / 2, this.offsetY + r * CELL + CELL / 2, 5);
          }
        }
      }
    }

    // Ghost Piece
    if (this.save.prefs.ghost) {
      let ghostY = this.currY;
      while (!this.collides(this.currX, ghostY + 1, this.currMatrix)) ghostY++;
      for (let r = 0; r < this.currMatrix.length; r++) {
        for (let c = 0; c < this.currMatrix[r].length; c++) {
          if (this.currMatrix[r][c]) this.drawCell(this.currX + c, ghostY + r, this.currColor, 0.2);
        }
      }
    }

    // Active Piece (pulses gently during 1s lock delay window)
    const lockAlpha = this.lockDelayTimer > 0 ? 0.78 + Math.sin(this.lockDelayTimer * 0.025) * 0.22 : 1;
    for (let r = 0; r < this.currMatrix.length; r++) {
      for (let c = 0; c < this.currMatrix[r].length; c++) {
        if (this.currMatrix[r][c]) this.drawCell(this.currX + c, this.currY + r, this.currColor, lockAlpha);
      }
    }

    // Subtle 1-Second Lock Delay Progress Bar under Board
    if (this.lockDelayTimer > 0) {
      const pct = Math.max(0, 1 - this.lockDelayTimer / this.LOCK_DELAY_MS);
      this.boardGfx.fillStyle(0x00f0f0, 0.85).fillRect(this.offsetX, this.offsetY + boardH + 5, boardW * pct, 3);
    }

    if (this.fogTimer > 0) {
      this.boardGfx.fillStyle(0x0f172a, 0.96);
      this.boardGfx.fillRect(this.offsetX, this.offsetY + (ROWS - 6) * CELL, boardW, 6 * CELL);
    }
  }

  drawMiniBox(x: number, y: number, key: string | null) {
    this.uiGfx.fillStyle(0x0f172a, 0.85).fillRoundedRect(x, y, 54, 46, 6);
    this.uiGfx.lineStyle(1.5, 0x334155).strokeRoundedRect(x, y, 54, 46, 6);
    if (!key || !SHAPES[key]) return;
    const def = SHAPES[key];
    const mini = 10;
    const ox = x + (54 - def.matrix[0].length * mini) / 2;
    const oy = y + (46 - def.matrix.length * mini) / 2;
    for (let r = 0; r < def.matrix.length; r++) {
      for (let c = 0; c < def.matrix[r].length; c++) {
        if (def.matrix[r][c]) draw3DCell(this.uiGfx, ox + c * mini, oy + r * mini, mini, def.color, 1);
      }
    }
  }

  drawCell(col: number, row: number, color: number, alpha: number) {
    draw3DCell(this.boardGfx, this.offsetX + col * CELL, this.offsetY + row * CELL, CELL, color, alpha);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: 360,
  height: 700,
  backgroundColor: '#070a10',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 90, forceSetTimeOut: false },
  scene: [MenuScene, LobbyScene, CampaignScene, ShopScene, PrefsScene, GameScene]
});
