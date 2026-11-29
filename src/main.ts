declare const Phaser: any;
declare const supabase: any;

const SUPABASE_URL = 'https://pcremuzjtfaaehurznug.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBjcmVtdXpqdGZhYWVodXJ6bnVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NTIzMTgsImV4cCI6MjExMTQyODMxOH0.u3sVEnVwiEeVT29B_4LFHdNJ4ACrIl-c1hYvMVgxKbw';

const sbClient = (SUPABASE_URL.startsWith('http') && typeof supabase !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// --- QHD 4X SCALE CONSTANTS (1440 x 2800 @ 90 FPS) ---
const QHD = 4;
const COLS = 10;
const ROWS = 20;
const CELL = 25 * QHD; // 100px per block in QHD

// --- PERSISTENT PLAYER SAVE & PROFILE DATA ---
interface PlayerProfile {
  id: string;
  username: string;
  email?: string;
  isGuest: boolean;
  mmr: number;
  peakMmr: number;
  wins: number;
  losses: number;
  totalLines: number;
  avatarColor: string;
  bio: string;
}

interface SaveData {
  gold: number;
  diamonds: number;
  stars: Record<number, number>;
  unlocked: string[];
  equipped: { block: string; frame: string; trail: string };
  prefs: { ghost: boolean; grid: boolean; sensitivity: number };
  friends: { id: string; name: string; mmr: number }[];
  profile: PlayerProfile;
}

const DEFAULT_ID = 'LOWKIN_' + Math.random().toString(36).substring(2, 6).toUpperCase();

const DEFAULT_SAVE: SaveData = {
  gold: 150,
  diamonds: 15,
  stars: {},
  unlocked: ['block_neon', 'frame_slate', 'trail_std'],
  equipped: { block: 'block_neon', frame: 'frame_slate', trail: 'trail_std' },
  prefs: { ghost: true, grid: true, sensitivity: 0.9 },
  friends: [],
  profile: {
    id: DEFAULT_ID,
    username: DEFAULT_ID,
    isGuest: true,
    mmr: 1000,
    peakMmr: 1000,
    wins: 0,
    losses: 0,
    totalLines: 0,
    avatarColor: '#00ffff',
    bio: 'Neon Arena Competitor'
  }
};

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem('block_protocol_qhd_v3');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        equipped: { ...DEFAULT_SAVE.equipped, ...(parsed.equipped || {}) },
        prefs: { ...DEFAULT_SAVE.prefs, ...(parsed.prefs || {}) },
        friends: Array.isArray(parsed.friends) ? parsed.friends : [],
        profile: { ...DEFAULT_SAVE.profile, ...(parsed.profile || {}) }
      };
    }
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function writeSave(data: SaveData) {
  localStorage.setItem('block_protocol_qhd_v3', JSON.stringify(data));
  syncProfileToCloud(data.profile);
}

async function syncProfileToCloud(p: PlayerProfile) {
  if (!sbClient) return;
  try {
    await sbClient.from('profiles').upsert({
      id: p.id,
      username: p.username,
      mmr: p.mmr,
      wins: p.wins,
      losses: p.losses,
      avatar_color: p.avatarColor,
      bio: p.bio,
      updated_at: new Date().toISOString()
    });
  } catch {}
}

function getRankBadge(mmr: number): { title: string; color: string } {
  if (mmr >= 2000) return { title: 'GRANDMASTER', color: '#ff2a85' };
  if (mmr >= 1700) return { title: 'DIAMOND', color: '#00f0ff' };
  if (mmr >= 1450) return { title: 'PLATINUM', color: '#00ffaa' };
  if (mmr >= 1200) return { title: 'GOLD', color: '#ffe600' };
  if (mmr >= 1050) return { title: 'SILVER', color: '#e2e8f0' };
  return { title: 'BRONZE', color: '#ff8c00' };
}

function getWinRate(wins: number, losses: number): string {
  const total = wins + losses;
  if (total === 0) return '0%';
  return `${Math.round((wins / total) * 100)}%`;
}

// --- COLOR SHADING HELPER FOR 3D NEON BEVELS ---
function shadeColor(color: number, percent: number): number {
  const r = Math.min(255, Math.max(0, ((color >> 16) & 0xff) + Math.round(255 * (percent / 100))));
  const g = Math.min(255, Math.max(0, ((color >> 8) & 0xff) + Math.round(255 * (percent / 100))));
  const b = Math.min(255, Math.max(0, (color & 0xff) + Math.round(255 * (percent / 100))));
  return (r << 16) | (g << 8) | b;
}

// --- QHD 3D NEON BEVELED CELL RENDERER ---
function draw3DCell(gfx: any, px: number, py: number, size: number, color: number, alpha = 1) {
  const bevel = Math.max(3, Math.floor(size * 0.17));
  const light = shadeColor(color, 45);
  const dark = shadeColor(color, -45);
  const core = shadeColor(color, 12);

  // Outer neon glow aura
  if (alpha >= 0.8) {
    gfx.fillStyle(color, 0.18);
    gfx.fillRoundedRect(px - 3, py - 3, size + 6, size + 6, 8);
  }

  // Base block
  gfx.fillStyle(color, alpha);
  gfx.fillRoundedRect(px + 1, py + 1, size - 2, size - 2, 6);

  // Top & Left 3D Specular Bevel
  gfx.fillStyle(light, alpha * 0.95);
  gfx.fillTriangle(px, py, px + size, py, px + size - bevel, py + bevel);
  gfx.fillTriangle(px, py, px + size - bevel, py + bevel, px + bevel, py + bevel);
  gfx.fillTriangle(px, py, px + bevel, py + bevel, px + bevel, py + size - bevel);
  gfx.fillTriangle(px, py, px + bevel, py + size - bevel, px, py + size);

  // Bottom & Right 3D Shadow Bevel
  gfx.fillStyle(dark, alpha * 0.95);
  gfx.fillTriangle(px + size, py, px + size, py + size, px + size - bevel, py + size - bevel);
  gfx.fillTriangle(px + size, py, px + size - bevel, py + size - bevel, px + size - bevel, py + bevel);
  gfx.fillTriangle(px, py + size, px + size, py + size, px + size - bevel, py + size - bevel);
  gfx.fillTriangle(px, py + size, px + size - bevel, py + size - bevel, px + bevel, py + size - bevel);

  // Inner luminous face + hot white highlight
  gfx.fillStyle(core, alpha);
  gfx.fillRect(px + bevel, py + bevel, size - bevel * 2, size - bevel * 2);
  gfx.fillStyle(0xffffff, alpha * 0.42);
  gfx.fillRect(px + bevel + 2, py + bevel + 2, Math.max(4, (size - bevel * 2) * 0.48), Math.max(3, bevel * 0.4));
}

// --- 3D CURRENCY ICONS (GOLD CUBE & BLUISH GLOWING DIAMOND CUBE) ---
function drawCurrencyCube(gfx: any, x: number, y: number, size: number, type: 'gold' | 'diamond') {
  const half = size / 2;
  const px = x - half;
  const py = y - half;

  if (type === 'gold') {
    // Warm metallic 3D Gold Cube
    gfx.fillStyle(0xffaa00, 0.28).fillRoundedRect(px - 6, py - 6, size + 12, size + 12, 10);
    draw3DCell(gfx, px, py, size, 0xffd700, 1);
    gfx.lineStyle(2, 0xfff59d, 0.9).strokeRoundedRect(px, py, size, size, 6);
  } else {
    // Bluish Glowing 3D Diamond Cube with multi-layer cyan/blue aura
    gfx.fillStyle(0x0088ff, 0.22).fillCircle(x, y, size * 0.92);
    gfx.fillStyle(0x00f0ff, 0.34).fillRoundedRect(px - 7, py - 7, size + 14, size + 14, 12);
    draw3DCell(gfx, px, py, size, 0x00d8ff, 1);
    // Inner electric core shine
    gfx.fillStyle(0xe0ffff, 0.85).fillRect(x - size * 0.16, y - size * 0.16, size * 0.32, size * 0.32);
    gfx.lineStyle(2.5, 0x7dd3fc, 1).strokeRoundedRect(px, py, size, size, 6);
  }
}

// --- LIVE QHD 3D NEON CYBER-GRID BACKDROP ---
class LiveCyberBackdrop {
  gfx: any;
  time = 0;
  floaters: { x: number; y: number; speed: number; key: string; scale: number }[] = [];
  particles: { x: number; y: number; r: number; vy: number; alpha: number; color: number }[] = [];

  constructor(scene: any, interactiveMenu = false) {
    this.gfx = scene.add.graphics().setDepth(-10);
    const w = scene.scale.width;
    const h = scene.scale.height;
    const keys = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

    const floaterCount = interactiveMenu ? 10 : 5;
    for (let i = 0; i < floaterCount; i++) {
      this.floaters.push({
        x: Math.random() * w,
        y: Math.random() * h,
        speed: (16 + Math.random() * 24) * QHD,
        key: keys[i % keys.length],
        scale: interactiveMenu ? 0.6 + Math.random() * 0.45 : 0.42
      });
    }

    const colors = [0x00ffff, 0xff00ff, 0x39ff14, 0xffe600];
    for (let i = 0; i < 28; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (1.2 + Math.random() * 2.4) * QHD,
        vy: (12 + Math.random() * 26) * QHD,
        alpha: 0.25 + Math.random() * 0.5,
        color: colors[i % colors.length]
      });
    }
  }

  update(delta: number, w: number, h: number) {
    const dt = delta / 1000;
    this.time += dt;
    this.gfx.clear();

    // Deep neon obsidian sky + electric horizon glow
    this.gfx.fillStyle(0x05070e, 1).fillRect(0, 0, w, h);
    this.gfx.fillStyle(0x0d1326, 0.75).fillRect(0, h * 0.52, w, h * 0.48);

    const horizonY = h * 0.54;
    const vanishX = w * 0.5;

    // Horizon neon bloom band
    this.gfx.fillStyle(0x00ffff, 0.08).fillRect(0, horizonY - 24 * QHD, w, 48 * QHD);

    // 3D Perspective Floor Grid
    this.gfx.lineStyle(2, 0x00ffff, 0.22);
    for (let i = -8; i <= 8; i++) {
      this.gfx.lineBetween(vanishX + i * 26 * QHD, horizonY, vanishX + i * 98 * QHD, h);
    }

    const scroll = (this.time * 0.65) % 1;
    for (let row = 0; row < 10; row++) {
      const t = (row + scroll) / 10;
      const y = horizonY + Math.pow(t, 1.85) * (h - horizonY);
      this.gfx.lineStyle(2.5, 0xff00ff, 0.08 + t * 0.24);
      this.gfx.lineBetween(0, y, w, y);
    }

    this.gfx.lineStyle(4, 0x00ffff, 0.45);
    this.gfx.lineBetween(0, horizonY, w, horizonY);

    for (const p of this.particles) {
      p.y -= p.vy * dt;
      if (p.y < -40) {
        p.y = h + 40;
        p.x = Math.random() * w;
      }
      this.gfx.fillStyle(p.color, p.alpha);
      this.gfx.fillCircle(p.x, p.y, p.r);
    }

    for (const f of this.floaters) {
      f.y -= f.speed * dt;
      if (f.y < -320) {
        f.y = h + 320;
        f.x = Math.random() * w;
      }
      const def = SHAPES[f.key];
      if (!def) continue;
      const sz = Math.round(16 * QHD * f.scale);
      const bobX = Math.sin(this.time * 1.5 + f.y * 0.003) * 14 * QHD;
      for (let r = 0; r < def.matrix.length; r++) {
        for (let c = 0; c < def.matrix[r].length; c++) {
          if (def.matrix[r][c]) {
            draw3DCell(this.gfx, f.x + bobX + c * sz, f.y + r * sz, sz, def.color, 0.22);
          }
        }
      }
    }
  }
}

// --- NEON BRIGHT COLOR PALETTE & CATALOG ---
interface ShopItem {
  id: string;
  category: 'block' | 'frame' | 'trail';
  name: string;
  currency: 'gold' | 'diamonds';
  price: number;
  color: number;
}

const SHOP_ITEMS: ShopItem[] = [
  { id: 'block_neon', category: 'block', name: 'Hyper Neon', currency: 'gold', price: 0, color: 0x00ffff },
  { id: 'block_gold', category: 'block', name: 'Solar Gold', currency: 'gold', price: 150, color: 0xffe600 },
  { id: 'block_plasma', category: 'block', name: 'Laser Magenta', currency: 'diamonds', price: 10, color: 0xff00aa },
  { id: 'frame_slate', category: 'frame', name: 'Cyber Cyan', currency: 'gold', price: 0, color: 0x00e5ff },
  { id: 'frame_solar', category: 'frame', name: 'Blaze Orange', currency: 'gold', price: 120, color: 0xff6b00 },
  { id: 'frame_void', category: 'frame', name: 'Ultra Violet', currency: 'diamonds', price: 15, color: 0xd500f9 },
  { id: 'trail_std', category: 'trail', name: 'Prism Beam', currency: 'gold', price: 0, color: 0xffffff },
  { id: 'trail_fire', category: 'trail', name: 'Inferno Surge', currency: 'gold', price: 200, color: 0xff5500 },
  { id: 'trail_bolt', category: 'trail', name: 'Electric Cyan', currency: 'diamonds', price: 20, color: 0x00ffff }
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

type PvpQueue = 'casual' | 'ranked' | 'arcade';
type ArcadeMutator = 'HYPER_GRAVITY' | 'TWIST_OVERLOAD' | 'MIRROR_CURSE' | 'SUDDEN_DEATH';

const ARCADE_MUTATORS: { id: ArcadeMutator; label: string; desc: string; color: string }[] = [
  { id: 'HYPER_GRAVITY', label: 'HYPER GRAVITY', desc: '2.2x Drop Speed + Double Garbage!', color: '#ffe600' },
  { id: 'TWIST_OVERLOAD', label: 'TWIST OVERLOAD', desc: '65% Power-Up & Power-Down Blocks!', color: '#ff00ff' },
  { id: 'MIRROR_CURSE', label: 'MIRROR CURSE', desc: 'Controls Invert Every 15 Seconds!', color: '#d500f9' },
  { id: 'SUDDEN_DEATH', label: 'SUDDEN DEATH', desc: 'Rising Garbage Floor Every 12s!', color: '#ff2a55' }
];

const SHAPES: Record<string, { color: number; matrix: number[][] }> = {
  I: { color: 0x00ffff, matrix: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  J: { color: 0x2979ff, matrix: [[1,0,0],[1,1,1],[0,0,0]] },
  L: { color: 0xff7b00, matrix: [[0,0,1],[1,1,1],[0,0,0]] },
  O: { color: 0xffe600, matrix: [[1,1],[1,1]] },
  S: { color: 0x00ff66, matrix: [[0,1,1],[1,1,0],[0,0,0]] },
  T: { color: 0xd500f9, matrix: [[0,1,0],[1,1,1],[0,0,0]] },
  Z: { color: 0xff1744, matrix: [[1,1,0],[0,1,1],[0,0,0]] },
  DOT: { color: 0xffffff, matrix: [[1]] }
};

type TwistType = 'LASER' | 'FREEZE' | 'OMNIDOT' | 'FOG' | 'INVERT';
interface CellData { color: number; twist?: TwistType; }

// --- LOUD, PUNCHY ARCADE WEB AUDIO SYNTH ---
class ArcadeSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  public volumeLevel: 'LOUD' | 'MAX' | 'MUTE' = 'LOUD';
  private step = 0;
  private timer: any = null;

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.updateGain();

    if (!this.timer) {
      const lead = [220, 261.63, 329.63, 392, 440, 392, 329.63, 261.63];
      const bass = [110, 110, 130.81, 130.81, 146.83, 146.83, 98, 123.47];
      this.timer = setInterval(() => {
        if (this.volumeLevel === 'MUTE' || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.step % lead.length;
        this.playTone(lead[idx], 'square', 0.14, 0.08);
        this.playTone(bass[idx], 'sawtooth', 0.2, 0.12);
        this.step++;
      }, 220);
    }
  }

  cycleVolume() {
    this.volumeLevel = this.volumeLevel === 'LOUD' ? 'MAX' : this.volumeLevel === 'MAX' ? 'MUTE' : 'LOUD';
    this.updateGain();
  }

  updateGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.volumeLevel === 'MUTE' ? 0 : this.volumeLevel === 'MAX' ? 1.35 : 0.85;
    this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
  }

  playTone(freq: number, type: OscillatorType, duration: number, vol = 0.22) {
    if (this.volumeLevel === 'MUTE' || !this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  sfxClick() { this.playTone(780, 'square', 0.07, 0.2); }
  sfxEmote() { this.playTone(880, 'square', 0.09, 0.22); setTimeout(() => this.playTone(1174, 'square', 0.12, 0.22), 65); }
  sfxMove() { this.playTone(360, 'square', 0.05, 0.16); }
  sfxRotate() { this.playTone(620, 'sawtooth', 0.08, 0.22); }
  sfxDrop() {
    this.playTone(150, 'sawtooth', 0.16, 0.34);
    this.playTone(75, 'sine', 0.2, 0.38);
  }
  sfxClear(combo: number) {
    const base = 523.25 + Math.min(combo, 6) * 75;
    this.playTone(base, 'square', 0.14, 0.26);
    setTimeout(() => this.playTone(base * 1.25, 'square', 0.16, 0.26), 65);
    setTimeout(() => this.playTone(base * 1.5, 'sawtooth', 0.22, 0.28), 130);
  }
  sfxPowerUp() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'square', 0.15, 0.25), i * 50)
    );
  }
  sfxPowerDown() {
    [340, 270, 190, 130].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'sawtooth', 0.18, 0.24), i * 65)
    );
  }
  sfxWinFanfare() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'square', i === 6 ? 0.5 : 0.15, 0.3), i * 95)
    );
  }
  sfxLoseFanfare() {
    [392.0, 369.99, 349.23, 329.63, 196.0].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'sawtooth', i === 4 ? 0.6 : 0.2, 0.26), i * 140)
    );
  }
}

const synth = new ArcadeSynth();

// --- QHD 3D ELEVATED NEON BUTTON ---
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
  fontSizePx = 54
) {
  const g = scene.add.graphics();
  const darkLip = shadeColor(bg, -48);
  const topHighlight = shadeColor(bg, 35);
  const rad = 10 * QHD;

  // Neon outer glow + 3D bottom extrusion
  g.fillStyle(bg, 0.22).fillRoundedRect(x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 24, rad + 6);
  g.fillStyle(0x000000, 0.55).fillRoundedRect(x - w / 2 + 8, y - h / 2 + 22, w, h, rad);
  g.fillStyle(darkLip, 1).fillRoundedRect(x - w / 2, y - h / 2 + 16, w, h, rad);
  g.fillStyle(bg, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, rad);
  g.lineStyle(4, topHighlight, 0.85).strokeRoundedRect(x - w / 2, y - h / 2, w, h, rad);

  const txt = scene.add.text(x, y, label, {
    fontFamily: 'monospace', fontSize: `${fontSizePx}px`, fontStyle: 'bold', color: textColor, align: 'center'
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

// --- SHARED QHD CURRENCY HUD BAR (GOLD CUBE + GLOWING BLUISH DIAMOND CUBE) ---
function renderCurrencyHud(scene: any, save: SaveData, yCenter = 112) {
  const w = scene.scale.width;
  const hud = scene.add.graphics();
  hud.fillStyle(0x0b1021, 0.88).fillRoundedRect(48, yCenter - 68, w - 96, 136, 36);
  hud.lineStyle(4, 0x00ffff, 0.45).strokeRoundedRect(48, yCenter - 68, w - 96, 136, 36);

  // Left: 3D Gold Cube Icon + Amount
  drawCurrencyCube(hud, 148, yCenter, 62, 'gold');
  scene.add.text(204, yCenter, `${save.gold}`, {
    fontFamily: 'monospace', fontSize: '56px', fontStyle: 'bold', color: '#ffe600'
  }).setOrigin(0, 0.5);

  // Right: 3D Glowing Bluish Diamond Cube Icon + Amount
  const diaText = scene.add.text(w - 110, yCenter, `${save.diamonds}`, {
    fontFamily: 'monospace', fontSize: '56px', fontStyle: 'bold', color: '#00f0ff'
  }).setOrigin(1, 0.5);
  drawCurrencyCube(hud, diaText.x - diaText.width - 56, yCenter, 62, 'diamond');
}

// ==========================================
// 1. FIRST SCREEN: LOGIN / SIGN-UP PORTAL (WITH INSTANT GUEST BYPASS)
// ==========================================
class AuthGateScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  statusTxt!: any;
  titleFront!: any;
  titleDepth!: any;

  constructor() { super('AuthGateScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    // 3D Neon Logo
    this.titleDepth = this.add.text(cx + 16, 440, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '164px', fontStyle: 'bold', color: '#ff00ff', align: 'center'
    }).setOrigin(0.5);

    this.titleFront = this.add.text(cx, 420, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '164px', fontStyle: 'bold', color: '#00ffff', align: 'center',
      stroke: '#05070e', strokeThickness: 20
    }).setOrigin(0.5);

    this.tweens.add({
      targets: [this.titleFront, this.titleDepth],
      y: '-=22',
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.add.text(cx, 690, 'QHD 90FPS NEON COMPETITIVE ARENA', {
      fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#39ff14'
    }).setOrigin(0.5);

    // Glass Auth Panel
    const card = this.add.graphics();
    card.fillStyle(0x0b1021, 0.9).fillRoundedRect(100, 820, this.scale.width - 200, 1460, 56);
    card.lineStyle(6, 0x00ffff, 0.6).strokeRoundedRect(100, 820, this.scale.width - 200, 1460, 56);

    const activeUserStr = save.profile.isGuest
      ? `ACTIVE HANDLE: ${save.profile.username} (GUEST)`
      : `SIGNED IN: ${save.profile.username}`;
    this.add.text(cx, 930, activeUserStr, {
      fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#ffe600'
    }).setOrigin(0.5);

    this.statusTxt = this.add.text(cx, 1045, 'Sign in to sync Ranked MMR & Skins,\nor play instantly as a Guest below!', {
      fontFamily: 'monospace', fontSize: '40px', color: '#cbd5e1', align: 'center', wordWrap: { width: 1120 }, lineSpacing: 16
    }).setOrigin(0.5);

    // SIGN IN BUTTON
    makeButton(this, cx, 1270, 1060, 185, 'SIGN IN (EXISTING ACCOUNT)', 0x2563eb, '#ffffff', async () => {
      const email = window.prompt('Enter your Email:');
      if (!email) return;
      const password = window.prompt('Enter your Password:');
      if (!password) return;
      this.statusTxt.setText('Authenticating...').setColor('#ffe600');

      if (sbClient) {
        const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
        if (error) {
          this.statusTxt.setText(`Login Error: ${error.message}`).setColor('#ff2a55');
          return;
        }
        if (data?.user?.id) {
          save.profile.id = data.user.id;
          const { data: prof } = await sbClient.from('profiles').select('*').eq('id', data.user.id).single();
          if (prof) {
            save.profile.username = prof.username;
            save.profile.mmr = prof.mmr;
            save.profile.wins = prof.wins;
            save.profile.losses = prof.losses;
          }
        }
      }
      save.profile.email = email;
      save.profile.isGuest = false;
      writeSave(save);
      this.scene.start('MenuScene');
    }, 52);

    // SIGN UP BUTTON
    makeButton(this, cx, 1510, 1060, 185, 'SIGN UP (CREATE ACCOUNT)', 0x7c3aed, '#ffffff', async () => {
      const email = window.prompt('Enter Email for New Account:');
      if (!email) return;
      const password = window.prompt('Create Password (min 6 characters):');
      if (!password || password.length < 6) {
        this.statusTxt.setText('Password must be at least 6 characters.').setColor('#ff2a55');
        return;
      }
      const handle = window.prompt('Choose Arena Username:', save.profile.username) || save.profile.username;
      this.statusTxt.setText('Creating account...').setColor('#ffe600');

      if (sbClient) {
        const { data, error } = await sbClient.auth.signUp({ email, password });
        if (error) {
          this.statusTxt.setText(`Sign Up Error: ${error.message}`).setColor('#ff2a55');
          return;
        }
        save.profile.id = data?.user?.id || save.profile.id;
      }
      save.profile.email = email;
      save.profile.username = handle.toUpperCase().substring(0, 14);
      save.profile.isGuest = false;
      writeSave(save);
      this.scene.start('MenuScene');
    }, 52);

    // Divider
    this.add.text(cx, 1705, '— OR JUMP RIGHT IN —', {
      fontFamily: 'monospace', fontSize: '38px', fontStyle: 'bold', color: '#64748b'
    }).setOrigin(0.5);

    // PLAY AS GUEST / HOME MENU BYPASS BUTTON
    makeButton(this, cx, 1890, 1060, 200, 'ENTER HOME MENU (NO LOGIN)', 0x059669, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 54);

    // INSTANT QUICK PLAY BUTTON
    makeButton(this, cx, 2135, 1060, 165, 'INSTANT PLAY (ENDLESS)', 0xd97706, '#ffffff', () => {
      this.scene.start('GameScene', { mode: 'endless' });
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 2. QHD NEON MAIN HOME MENU SCENE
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

    // Top Currency HUD with 3D Gold Cube & Glowing Bluish Diamond Cube
    renderCurrencyHud(this, save, 112);

    // Player Rank & Account Pill
    const rank = getRankBadge(save.profile.mmr);
    const wr = getWinRate(save.profile.wins, save.profile.losses);
    makeButton(
      this,
      cx,
      275,
      this.scale.width - 96,
      135,
      `${save.profile.username}  [${rank.title} • ${save.profile.mmr} MMR • ${wr} WR]`,
      0x1e293b,
      rank.color,
      () => this.scene.start('ProfileScene'),
      42
    );

    // 3D Extruded Neon Title Logo
    this.titleDepth = this.add.text(cx + 16, 585, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '150px', fontStyle: 'bold', color: '#ff00ff', align: 'center'
    }).setOrigin(0.5);

    this.titleFront = this.add.text(cx, 565, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '150px', fontStyle: 'bold', color: '#00ffff', align: 'center',
      stroke: '#05070e', strokeThickness: 20
    }).setOrigin(0.5);

    this.tweens.add({
      targets: [this.titleFront, this.titleDepth],
      y: '-=20',
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Primary Game Mode Buttons
    makeButton(this, cx, 930, 1120, 185, 'MULTIPLAYER ARENA (1v1)', 0x7c3aed, '#ffffff', () => {
      this.scene.start('LobbyScene');
    }, 54);

    makeButton(this, cx, 1160, 1120, 175, 'CAMPAIGN MODE', 0x2563eb, '#ffffff', () => {
      this.scene.start('CampaignScene');
    }, 54);

    makeButton(this, cx, 1380, 1120, 175, 'ENDLESS GRIND', 0x059669, '#ffffff', () => {
      this.scene.start('GameScene', { mode: 'endless' });
    }, 54);

    // Social & Competitive Row (Leaderboard + Global Chat)
    makeButton(this, cx - 285, 1610, 540, 165, 'LEADERBOARD', 0xb45309, '#ffe600', () => {
      this.scene.start('LeaderboardScene');
    }, 46);

    makeButton(this, cx + 285, 1610, 540, 165, 'GLOBAL CHAT', 0x0284c7, '#e0f2fe', () => {
      this.scene.start('GlobalChatScene');
    }, 46);

    // Profile/Friends + Shop Row
    makeButton(this, cx - 285, 1825, 540, 165, 'PROFILE/FRIENDS', 0x334155, '#ffffff', () => {
      this.scene.start('ProfileScene');
    }, 44);

    makeButton(this, cx + 285, 1825, 540, 165, 'CUSTOM SHOP', 0xd97706, '#ffffff', () => {
      this.scene.start('ShopScene');
    }, 46);

    // Account Portal Button
    const authLabel = save.profile.isGuest ? 'SIGN IN / SIGN UP PORTAL' : `ACCOUNT: ${save.profile.email || save.profile.username}`;
    makeButton(this, cx, 2045, 1120, 155, authLabel, 0x0f172a, '#00ffff', () => {
      this.scene.start('AuthGateScene');
    }, 46);

    // Controls + Loud Arcade Audio Row
    makeButton(this, cx - 255, 2255, 590, 145, 'CONTROLS & PREFS', 0x1e293b, '#cbd5e1', () => {
      this.scene.start('PrefsScene');
    }, 42);

    makeButton(this, cx + 305, 2255, 490, 145, `SFX: ${synth.volumeLevel}`, 0x1e293b, '#39ff14', () => {
      synth.init();
      synth.cycleVolume();
      this.scene.restart();
    }, 42);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 3. MULTIPLAYER ARENA LOBBY (CASUAL, RANKED MMR & ARCADE)
// ==========================================
class LobbyScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  selectedQueue: PvpQueue = 'ranked';
  roomCode = '1024';
  statusTxt!: any;
  queueDescTxt!: any;
  channel: any = null;
  matched = false;
  pingTimer: any = null;

  constructor() { super('LobbyScene'); }

  create() {
    const save = loadSave();
    this.matched = false;
    this.backdrop = new LiveCyberBackdrop(this, false);
    const cx = this.scale.width / 2;

    this.add.text(cx, 130, '1v1 ARENA LOBBY', { fontFamily: 'monospace', fontSize: '84px', fontStyle: 'bold', color: '#ff00ff' }).setOrigin(0.5);

    const rank = getRankBadge(save.profile.mmr);
    const wr = getWinRate(save.profile.wins, save.profile.losses);
    this.add.text(cx, 235, `${save.profile.username} • ${rank.title} (${save.profile.mmr} MMR • ${wr} WR)`, {
      fontFamily: 'monospace', fontSize: '42px', color: rank.color
    }).setOrigin(0.5);

    const queues: { id: PvpQueue; label: string; color: number }[] = [
      { id: 'casual', label: 'CASUAL', color: 0x059669 },
      { id: 'ranked', label: 'RANKED', color: 0x7c3aed },
      { id: 'arcade', label: 'ARCADE', color: 0xd97706 }
    ];

    queues.forEach((q, idx) => {
      const bx = cx - 416 + idx * 416;
      const isSel = this.selectedQueue === q.id;
      makeButton(this, bx, 410, 390, 160, q.label, isSel ? q.color : 0x1e293b, isSel ? '#ffffff' : '#94a3b8', () => {
        this.selectedQueue = q.id;
        this.scene.restart();
      }, 48);
    });

    const descMap: Record<PvpQueue, string> = {
      casual: 'CASUAL 1v1: Standard rules • Zero MMR risk • +50 Gold Cubes',
      ranked: 'RANKED 1v1: MMR & Winrate Ladder • +25 MMR & +2 Diamond Cubes',
      arcade: 'ARCADE CHAOS: Random Mutator (Hyper Grav, Fog, Sudden Death!)'
    };
    this.queueDescTxt = this.add.text(cx, 570, descMap[this.selectedQueue], {
      fontFamily: 'monospace', fontSize: '38px', color: '#cbd5e1', align: 'center', wordWrap: { width: 1280 }
    }).setOrigin(0.5);

    this.add.text(cx, 740, '4-DIGIT ARENA CODE:', { fontFamily: 'monospace', fontSize: '46px', color: '#94a3b8' }).setOrigin(0.5);
    const codeTxt = this.add.text(cx, 870, `[ ${this.roomCode} ]`, {
      fontFamily: 'monospace', fontSize: '112px', fontStyle: 'bold', color: '#00ffff'
    }).setOrigin(0.5);

    makeButton(this, cx, 1045, 840, 136, 'GENERATE NEW CODE', 0x1e293b, '#e2e8f0', () => {
      this.roomCode = String(Math.floor(1000 + Math.random() * 9000));
      codeTxt.setText(`[ ${this.roomCode} ]`);
    }, 46);

    this.statusTxt = this.add.text(cx, 1240, `Ready for ${this.selectedQueue.toUpperCase()} matchmaking`, {
      fontFamily: 'monospace', fontSize: '46px', color: '#94a3b8', align: 'center'
    }).setOrigin(0.5);

    const joinColor = this.selectedQueue === 'ranked' ? 0x7c3aed : this.selectedQueue === 'arcade' ? 0xd97706 : 0x059669;
    makeButton(this, cx, 1450, 1080, 200, `FIND ${this.selectedQueue.toUpperCase()} MATCH`, joinColor, '#ffffff', () => {
      this.joinOnlineRoom();
    }, 54);

    makeButton(this, cx, 1710, 1080, 185, `SOLO ${this.selectedQueue.toUpperCase()} vs AI BOT`, 0x0284c7, '#ffffff', () => {
      this.cleanupChannel();
      const mutator = this.selectedQueue === 'arcade'
        ? ARCADE_MUTATORS[Math.floor(Math.random() * ARCADE_MUTATORS.length)].id
        : undefined;
      this.scene.start('GameScene', {
        mode: 'multiplayer',
        pvpQueue: this.selectedQueue,
        arcadeMutator: mutator,
        isBot: true,
        playerId: save.profile.username,
        opponentId: 'CYBER_BOT',
        opponentMmr: save.profile.mmr + Phaser.Math.Between(-45, 55)
      });
    }, 50);

    makeButton(this, cx - 280, 1965, 520, 155, 'LEADERBOARD', 0x334155, '#ffe600', () => {
      this.cleanupChannel();
      this.scene.start('LeaderboardScene');
    }, 44);

    makeButton(this, cx + 280, 1965, 520, 155, 'GLOBAL CHAT', 0x334155, '#00ffff', () => {
      this.cleanupChannel();
      this.scene.start('GlobalChatScene');
    }, 44);

    makeButton(this, cx, 2240, 720, 165, '< BACK TO MENU', 0x1e293b, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('MenuScene');
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }

  startMatch(oppName: string, oppMmr: number, mutator?: ArcadeMutator) {
    if (this.matched) return;
    this.matched = true;
    const save = loadSave();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.statusTxt.setText(`MATCHED vs ${oppName} (${oppMmr} MMR)!`).setColor('#39ff14');
    this.time.delayedCall(550, () => {
      this.scene.start('GameScene', {
        mode: 'multiplayer',
        pvpQueue: this.selectedQueue,
        arcadeMutator: mutator,
        isBot: false,
        channel: this.channel,
        playerId: save.profile.username,
        opponentId: oppName,
        opponentMmr: oppMmr || 1000
      });
    });
  }

  joinOnlineRoom() {
    const save = loadSave();
    if (!sbClient) {
      this.statusTxt.setText('Add Supabase CDN tag in index.html\nor play vs AI Bot below!').setColor('#ff2a55');
      return;
    }
    this.cleanupChannel();
    this.matched = false;
    this.statusTxt.setText(`Searching ${this.selectedQueue.toUpperCase()} Room ${this.roomCode}...`).setColor('#ffe600');

    const hostMutator: ArcadeMutator | undefined = this.selectedQueue === 'arcade'
      ? ARCADE_MUTATORS[Math.floor(Math.random() * ARCADE_MUTATORS.length)].id
      : undefined;

    const topic = `arena_${this.selectedQueue}_${this.roomCode}`;
    this.channel = sbClient.channel(topic, {
      config: {
        broadcast: { self: false },
        presence: { key: save.profile.username }
      }
    });

    this.channel
      .on('broadcast', { event: 'lobby_ping' }, ({ payload }: any) => {
        if (payload.sender !== save.profile.username && !this.matched) {
          const syncedMutator = payload.mutator || hostMutator;
          this.channel.send({
            type: 'broadcast',
            event: 'lobby_ping',
            payload: { sender: save.profile.username, mmr: save.profile.mmr, mutator: syncedMutator }
          });
          this.startMatch(payload.sender, payload.mmr || 1000, syncedMutator);
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel.presenceState();
        const keys = Object.keys(state);
        if (keys.length >= 2) {
          const other = keys.find(k => k !== save.profile.username) || 'RIVAL';
          this.startMatch(other, 1000, hostMutator);
        }
      })
      .subscribe(async (status: string, err?: any) => {
        if (status === 'SUBSCRIBED') {
          this.statusTxt.setText(`${this.selectedQueue.toUpperCase()} #${this.roomCode} — Waiting for P2...`).setColor('#00ffff');
          await this.channel.track({ online_at: Date.now(), mmr: save.profile.mmr });
          this.channel.send({
            type: 'broadcast',
            event: 'lobby_ping',
            payload: { sender: save.profile.username, mmr: save.profile.mmr, mutator: hostMutator }
          });
          this.pingTimer = setInterval(() => {
            if (!this.matched && this.channel) {
              this.channel.send({
                type: 'broadcast',
                event: 'lobby_ping',
                payload: { sender: save.profile.username, mmr: save.profile.mmr, mutator: hostMutator }
              });
            }
          }, 1500);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          const reason = err?.message || status;
          this.statusTxt.setText(`Error: ${reason}`).setColor('#ff2a55');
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
// 4. GLOBAL RANKED LEADERBOARD SCENE
// ==========================================
class LeaderboardScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  statusTxt!: any;

  constructor() { super('LeaderboardScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 128, 'GLOBAL MMR LEADERBOARD', { fontFamily: 'monospace', fontSize: '78px', fontStyle: 'bold', color: '#ffe600' }).setOrigin(0.5);
    this.statusTxt = this.add.text(cx, 232, 'Syncing live rankings...', { fontFamily: 'monospace', fontSize: '42px', color: '#00ffff' }).setOrigin(0.5);

    const baseline = [
      { username: 'NEON_PHANTOM', mmr: 1840, wins: 42, losses: 14 },
      { username: 'TETRA_KING', mmr: 1620, wins: 31, losses: 15 },
      { username: 'CYBER_VALKYRIE', mmr: 1410, wins: 24, losses: 16 },
      { username: 'PIXEL_RONIN', mmr: 1230, wins: 18, losses: 15 },
      { username: 'BLOCK_SNIPER', mmr: 1090, wins: 11, losses: 10 },
      { username: save.profile.username, mmr: save.profile.mmr, wins: save.profile.wins, losses: save.profile.losses }
    ];

    this.renderRows(baseline, save.profile.username);
    this.fetchCloudLeaderboard(save.profile.username);

    makeButton(this, cx, 2540, 720, 165, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 50);
  }

  async fetchCloudLeaderboard(myName: string) {
    if (!sbClient) {
      this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#94a3b8');
      return;
    }
    try {
      const { data, error } = await sbClient
        .from('profiles')
        .select('username, mmr, wins, losses')
        .order('mmr', { ascending: false })
        .limit(8);

      if (!error && data && data.length > 0) {
        const merged = [...data];
        if (!merged.some(r => r.username === myName)) {
          const save = loadSave();
          merged.push({ username: myName, mmr: save.profile.mmr, wins: save.profile.wins, losses: save.profile.losses });
        }
        this.statusTxt.setText('LIVE CLOUD LEADERBOARD').setColor('#39ff14');
        this.renderRows(merged, myName);
      } else {
        this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#94a3b8');
      }
    } catch {
      this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#94a3b8');
    }
  }

  renderRows(list: { username: string; mmr: number; wins: number; losses: number }[], myName: string) {
    const map = new Map<string, { username: string; mmr: number; wins: number; losses: number }>();
    list.forEach(item => map.set(item.username, item));
    const sorted = Array.from(map.values()).sort((a, b) => b.mmr - a.mmr).slice(0, 8);

    const cx = this.scale.width / 2;
    sorted.forEach((row, idx) => {
      const y = 415 + idx * 240;
      const isMe = row.username === myName;
      const rank = getRankBadge(row.mmr);
      const wr = getWinRate(row.wins, row.losses);

      const card = this.add.graphics();
      card.fillStyle(isMe ? 0x1e1b4b : 0x0b1021, 0.94).fillRoundedRect(cx - 648, y - 88, 1296, 192, 32);
      card.lineStyle(5, isMe ? 0x00ffff : 0x334155, 1).strokeRoundedRect(cx - 648, y - 88, 1296, 192, 32);

      this.add.text(cx - 600, y, `#${idx + 1}`, {
        fontFamily: 'monospace', fontSize: '60px', fontStyle: 'bold', color: idx === 0 ? '#ffe600' : '#94a3b8'
      }).setOrigin(0, 0.5);

      this.add.text(cx - 464, y - 34, `${row.username}${isMe ? ' (YOU)' : ''}`, {
        fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold', color: isMe ? '#00ffff' : '#f8fafc'
      }).setOrigin(0, 0.5);

      this.add.text(cx - 464, y + 38, `${rank.title} • ${row.wins}W-${row.losses}L (${wr})`, {
        fontFamily: 'monospace', fontSize: '38px', color: rank.color
      }).setOrigin(0, 0.5);

      this.add.text(cx + 600, y, `${row.mmr}\nMMR`, {
        fontFamily: 'monospace', fontSize: '46px', fontStyle: 'bold', color: '#ffe600', align: 'right'
      }).setOrigin(1, 0.5);
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 5. UPGRADED LIVE GLOBAL CHAT SCENE
// ==========================================
class GlobalChatScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  channel: any = null;
  messages: { sender: string; mmr: number; text: string; time: string }[] = [
    { sender: 'SYSTEM', mmr: 2000, text: 'Global Arena Live! Share 4-digit codes to duel!', time: 'LIVE' }
  ];
  chatTexts: any[] = [];
  onlineTxt!: any;

  constructor() { super('GlobalChatScene'); }

  getNowStr() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 115, 'GLOBAL ARENA CHAT', { fontFamily: 'monospace', fontSize: '78px', fontStyle: 'bold', color: '#00ffff' }).setOrigin(0.5);
    this.onlineTxt = this.add.text(cx, 200, 'CHANNEL: #GLOBAL_ARENA (REALTIME)', {
      fontFamily: 'monospace', fontSize: '36px', fontStyle: 'bold', color: '#39ff14'
    }).setOrigin(0.5);

    const box = this.add.graphics();
    box.fillStyle(0x070b14, 0.94).fillRoundedRect(64, 255, this.scale.width - 128, 1560, 40);
    box.lineStyle(5, 0x00ffff, 0.55).strokeRoundedRect(64, 255, this.scale.width - 128, 1560, 40);

    for (let i = 0; i < 12; i++) {
      const t = this.add.text(105, 305 + i * 124, '', {
        fontFamily: 'monospace', fontSize: '38px', color: '#f8fafc', wordWrap: { width: this.scale.width - 210 }
      });
      this.chatTexts.push(t);
    }
    this.refreshChatDisplay();

    if (sbClient) {
      this.channel = sbClient.channel('global_arena_chat', {
        config: { broadcast: { self: true } }
      });
      this.channel
        .on('broadcast', { event: 'chat_msg' }, ({ payload }: any) => {
          this.messages.push({
            sender: payload.sender,
            mmr: payload.mmr || 1000,
            text: payload.text,
            time: payload.time || this.getNowStr()
          });
          if (this.messages.length > 12) this.messages.shift();
          this.refreshChatDisplay();
          synth.sfxEmote();
        })
        .subscribe();
    }

    const presets = ['1v1 Room 1024!', 'Ranked Queue?', 'GGWP Everyone!', 'Add Me Friend!'];
    presets.forEach((msg, i) => {
      const bx = cx - 328 + (i % 2) * 656;
      const by = 1920 + Math.floor(i / 2) * 155;
      makeButton(this, bx, by, 624, 128, msg, 0x1e293b, '#e2e8f0', () => {
        this.sendChatMessage(msg);
      }, 42);
    });

    makeButton(this, cx, 2265, 1080, 165, 'SEND CUSTOM MESSAGE...', 0x0284c7, '#ffffff', () => {
      const typed = window.prompt('Enter global chat message (max 64 chars):');
      if (typed && typed.trim().length > 0) {
        this.sendChatMessage(typed.trim().substring(0, 64));
      }
    }, 48);

    makeButton(this, cx, 2495, 720, 155, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      if (this.channel && sbClient) sbClient.removeChannel(this.channel);
      this.scene.start('MenuScene');
    }, 48);
  }

  sendChatMessage(text: string) {
    const save = loadSave();
    const time = this.getNowStr();
    if (this.channel) {
      this.channel.send({
        type: 'broadcast',
        event: 'chat_msg',
        payload: { sender: save.profile.username, mmr: save.profile.mmr, text, time }
      });
    } else {
      this.messages.push({ sender: save.profile.username, mmr: save.profile.mmr, text, time });
      if (this.messages.length > 12) this.messages.shift();
      this.refreshChatDisplay();
    }
  }

  refreshChatDisplay() {
    this.chatTexts.forEach((txtObj, idx) => {
      const m = this.messages[idx];
      if (!m) {
        txtObj.setText('');
        return;
      }
      const rank = getRankBadge(m.mmr);
      txtObj.setText(`[${m.time}] [${rank.title[0]}] ${m.sender}: ${m.text}`)
        .setColor(m.sender === 'SYSTEM' ? '#ffe600' : rank.color);
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 6. PROFILE STATS, CUSTOMIZATION & FRIENDS LIST SCENE
// ==========================================
class ProfileScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;

  constructor() { super('ProfileScene'); }

  create() {
    const save = loadSave();
    const p = save.profile;
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 112, 'PLAYER PROFILE & FRIENDS', { fontFamily: 'monospace', fontSize: '72px', fontStyle: 'bold', color: '#00ffff' }).setOrigin(0.5);

    const card = this.add.graphics();
    card.fillStyle(0x0b1021, 0.94).fillRoundedRect(64, 192, this.scale.width - 128, 780, 48);
    card.lineStyle(6, Phaser.Display.Color.HexStringToColor(p.avatarColor).color, 1).strokeRoundedRect(64, 192, this.scale.width - 128, 780, 48);

    draw3DCell(card, 128, 264, 176, Phaser.Display.Color.HexStringToColor(p.avatarColor).color, 1);

    const rank = getRankBadge(p.mmr);
    const wr = getWinRate(p.wins, p.losses);
    this.add.text(360, 264, p.username, { fontFamily: 'monospace', fontSize: '66px', fontStyle: 'bold', color: '#ffffff' });
    this.add.text(360, 352, `${rank.title} TIER  •  ${p.mmr} MMR`, { fontFamily: 'monospace', fontSize: '46px', fontStyle: 'bold', color: rank.color });
    this.add.text(360, 424, `"${p.bio}"`, { fontFamily: 'monospace', fontSize: '40px', color: '#94a3b8' });

    this.add.text(128, 536, `RECORD: ${p.wins}W - ${p.losses}L (${wr} WINRATE)\nPEAK MMR: ${p.peakMmr}   |   LINES: ${p.totalLines}`, {
      fontFamily: 'monospace', fontSize: '44px', color: '#e2e8f0', lineSpacing: 20
    });

    makeButton(this, cx - 304, 848, 576, 136, 'CYCLE AVATAR COLOR', 0x1e293b, '#00ffff', () => {
      const colors = ['#00ffff', '#ffe600', '#ff1744', '#d500f9', '#39ff14', '#ff7b00'];
      const next = colors[(colors.indexOf(p.avatarColor) + 1) % colors.length];
      save.profile.avatarColor = next;
      writeSave(save);
      this.scene.restart();
    }, 38);

    makeButton(this, cx + 304, 848, 576, 136, 'EDIT BIO TAGLINE', 0x1e293b, '#e2e8f0', () => {
      const bio = window.prompt('Enter your profile tagline (max 32 chars):', p.bio);
      if (bio && bio.trim()) {
        save.profile.bio = bio.trim().substring(0, 32);
        writeSave(save);
        this.scene.restart();
      }
    }, 38);

    this.add.text(88, 1064, `FRIENDS LIST (${save.friends.length})`, { fontFamily: 'monospace', fontSize: '54px', fontStyle: 'bold', color: '#ffe600' });
    makeButton(this, this.scale.width - 312, 1096, 496, 120, '+ ADD BY NAME', 0x059669, '#ffffff', () => {
      const fname = window.prompt('Enter friend Arena Username:');
      if (fname && fname.trim()) {
        const clean = fname.trim().toUpperCase().substring(0, 14);
        if (!save.friends.some(f => f.name === clean)) {
          save.friends.push({ id: clean, name: clean, mmr: 1000 });
          writeSave(save);
          this.scene.restart();
        }
      }
    }, 40);

    if (save.friends.length === 0) {
      this.add.text(cx, 1460, 'No friends added yet.\nAdd rivals after 1v1 duels or tap + ADD BY NAME!', {
        fontFamily: 'monospace', fontSize: '42px', color: '#64748b', align: 'center', lineSpacing: 20
      }).setOrigin(0.5);
    } else {
      save.friends.slice(0, 5).forEach((fr, idx) => {
        const fy = 1272 + idx * 184;
        const fCard = this.add.graphics();
        fCard.fillStyle(0x1e293b, 0.88).fillRoundedRect(72, fy - 64, this.scale.width - 144, 144, 32);
        this.add.text(120, fy, `${fr.name}  •  ${getRankBadge(fr.mmr).title}`, {
          fontFamily: 'monospace', fontSize: '46px', color: '#f8fafc'
        }).setOrigin(0, 0.5);

        makeButton(this, this.scale.width - 216, fy, 224, 96, 'REMOVE', 0x991b1b, '#fecaca', () => {
          save.friends = save.friends.filter(x => x.name !== fr.name);
          writeSave(save);
          this.scene.restart();
        }, 36);
      });
    }

    makeButton(this, cx, 2500, 720, 165, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 7. CAMPAIGN STAGE SELECT SCENE
// ==========================================
class CampaignScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('CampaignScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 140, 'CAMPAIGN STAGES', { fontFamily: 'monospace', fontSize: '86px', fontStyle: 'bold', color: '#00ffff' }).setOrigin(0.5);

    STAGES.forEach((st, idx) => {
      const y = 380 + idx * 328;
      const earned = save.stars[st.id] || 0;
      const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
      const unlocked = st.id === 1 || (save.stars[st.id - 1] || 0) >= 1;

      const label = unlocked ? `${st.name}  [${starStr}]\nGoal: ${st.goalLines} Lines | 3★ < ${st.star3Sec}s` : `LOCKED - Clear Stage ${st.id - 1}`;
      makeButton(this, cx, y, 1240, 260, label, unlocked ? 0x1e293b : 0x0f172a, unlocked ? '#f8fafc' : '#475569', () => {
        if (unlocked) this.scene.start('GameScene', { mode: 'campaign', stage: st });
      }, 48);
    });

    makeButton(this, cx, 2540, 720, 165, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 8. DUAL-CURRENCY CUSTOMIZATION SHOP (WITH 3D CUBE ICONS)
// ==========================================
class ShopScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('ShopScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 100, 'CUSTOMIZATION SHOP', { fontFamily: 'monospace', fontSize: '78px', fontStyle: 'bold', color: '#ffe600' }).setOrigin(0.5);
    renderCurrencyHud(this, save, 240);

    SHOP_ITEMS.forEach((item, idx) => {
      const y = 435 + idx * 205;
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
        status = `${item.price}`;
        btnColor = item.currency === 'gold' ? 0xb45309 : 0x0284c7;
      }

      const tag = item.category.toUpperCase();
      makeButton(this, cx, y, 1280, 172, `[${tag}] ${item.name} — ${status}`, btnColor, '#ffffff', () => {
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
      }, 46);

      // Draw 3D Gold Cube or Glowing Bluish Diamond Cube right on unpurchased buttons
      if (!isUnlocked) {
        const iconGfx = this.add.graphics();
        drawCurrencyCube(iconGfx, cx + 530, y, 54, item.currency === 'gold' ? 'gold' : 'diamond');
      }
    });

    makeButton(this, cx, 2320, 1120, 136, '+500 GOLD CUBES / +25 DIA CUBES', 0x4c1d95, '#e9d5ff', () => {
      save.gold += 500;
      save.diamonds += 25;
      writeSave(save);
      this.scene.restart();
    }, 42);

    makeButton(this, cx, 2530, 720, 160, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 9. PREFERENCES & CONTROLS SCENE
// ==========================================
class PrefsScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('PrefsScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 180, 'PLAYER PREFERENCES', { fontFamily: 'monospace', fontSize: '80px', fontStyle: 'bold', color: '#00ffff' }).setOrigin(0.5);

    makeButton(this, cx, 520, 1120, 185, `GHOST PIECE: ${save.prefs.ghost ? 'ON' : 'OFF'}`, 0x1e293b, '#ffffff', () => {
      save.prefs.ghost = !save.prefs.ghost;
      writeSave(save);
      this.scene.restart();
    }, 50);

    makeButton(this, cx, 776, 1120, 185, `BOARD GRID LINES: ${save.prefs.grid ? 'ON' : 'OFF'}`, 0x1e293b, '#ffffff', () => {
      save.prefs.grid = !save.prefs.grid;
      writeSave(save);
      this.scene.restart();
    }, 50);

    const sensLabel = save.prefs.sensitivity <= 0.75 ? 'HIGH (FAST)' : save.prefs.sensitivity >= 1.05 ? 'LOW (PRECISE)' : 'NORMAL';
    makeButton(this, cx, 1032, 1120, 185, `HORIZONTAL SENS: ${sensLabel}`, 0x1e293b, '#ffffff', () => {
      save.prefs.sensitivity = save.prefs.sensitivity === 0.9 ? 0.72 : save.prefs.sensitivity === 0.72 ? 1.1 : 0.9;
      writeSave(save);
      this.scene.restart();
    }, 50);

    this.add.text(cx, 1580, 'CALIBRATED QHD TOUCH CONTROLS:\n• Tap Anywhere: Rotate Piece\n• [ HOLD ] Button: Swap Hold Piece\n• Drag Left/Right: Axis-Locked Move\n• Steady Drag Down: Controlled Soft Drop\n• Fast Flick Down: Straight Hard Drop\n• 1.0s Floor Delay: Slide & Spin to Tuck!', {
      fontFamily: 'monospace', fontSize: '46px', color: '#cbd5e1', lineSpacing: 24
    }).setOrigin(0.5);

    makeButton(this, cx, 2260, 720, 175, '< BACK TO MENU', 0x334155, '#ffffff', () => {
      this.scene.start('MenuScene');
    }, 50);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 10. QHD 90FPS CORE GAMEPLAY SCENE
// ==========================================
class GameScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  save!: SaveData;
  mode: 'endless' | 'campaign' | 'multiplayer' = 'endless';
  pvpQueue: PvpQueue = 'casual';
  arcadeMutator?: ArcadeMutator;
  stage?: StageDef;
  isBot = false;
  channel: any = null;
  playerId = '';
  opponentId = 'RIVAL';
  opponentMmr = 1000;
  botAttackTimer = 0;
  botHp = 100;

  arcadeCycleTimer = 0;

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

  dropTimer = 0;
  dropInterval = 680;
  softDropping = false;
  lockDelayTimer = 0;
  readonly LOCK_DELAY_MS = 1000;
  lockMoveResets = 0;
  readonly MAX_LOCK_RESETS = 15;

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

  constructor() { super('GameScene'); }

  init(data: any) {
    this.mode = data.mode || 'endless';
    this.pvpQueue = data.pvpQueue || 'casual';
    this.arcadeMutator = data.arcadeMutator;
    this.stage = data.stage;
    this.isBot = !!data.isBot;
    this.channel = data.channel || null;
    this.playerId = data.playerId || 'PLAYER';
    this.opponentId = data.opponentId || (this.isBot ? 'CYBER_BOT' : 'RIVAL');
    this.opponentMmr = data.opponentMmr || 1000;
  }

  create() {
    this.backdrop = new LiveCyberBackdrop(this, false);
    this.save = loadSave();
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.offsetX = (this.scale.width - COLS * CELL) / 2;
    this.offsetY = 126 * QHD;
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
    this.arcadeCycleTimer = 0;

    if (this.stage) this.dropInterval = this.stage.speedMs;
    else if (this.mode === 'multiplayer' && this.pvpQueue === 'arcade' && this.arcadeMutator === 'HYPER_GRAVITY') {
      this.dropInterval = 300;
    } else {
      this.dropInterval = 680;
    }

    if (!this.textures.exists('spark')) {
      const gfx = this.make.graphics({ x: 0, y: 0, add: false });
      gfx.fillStyle(0xffffff, 1).fillRect(0, 0, 24, 24);
      gfx.generateTexture('spark', 24, 24);
    }

    this.uiGfx = this.add.graphics();
    this.boardGfx = this.add.graphics();

    this.add.text(this.offsetX + 27 * QHD, 14 * QHD, 'HOLD', { fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#94a3b8' }).setOrigin(0.5, 0);

    const holdBtn = makeButton(
      this,
      this.offsetX + 27 * QHD,
      96 * QHD,
      54 * QHD,
      22 * QHD,
      'HOLD',
      0x1e293b,
      '#00ffff',
      () => {
        if (!this.gameOver) this.holdPiece();
      },
      38
    );
    this.holdBtnTxt = holdBtn.txt;

    this.add.text(this.offsetX + COLS * CELL - 27 * QHD, 14 * QHD, 'NEXT', { fontFamily: 'monospace', fontSize: '42px', fontStyle: 'bold', color: '#94a3b8' }).setOrigin(0.5, 0);

    this.topText = this.add.text(this.scale.width / 2, 34 * QHD, '', {
      fontFamily: 'monospace', fontSize: '54px', fontStyle: 'bold', color: '#ffe600'
    }).setOrigin(0.5);

    this.statusText = this.add.text(this.scale.width / 2, 58 * QHD, 'READY', {
      fontFamily: 'monospace', fontSize: '42px', color: '#00ffff'
    }).setOrigin(0.5);

    const exitBtn = this.add.text(this.scale.width / 2, 86 * QHD, '[ EXIT ]', {
      fontFamily: 'monospace', fontSize: '46px', fontStyle: 'bold', color: '#ff2a55'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    exitBtn.on('pointerdown', (_p: any, _lx: number, _ly: number, ev: any) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      this.leaveMultiplayer();
      this.scene.start('MenuScene');
    });

    this.bannerText = this.add.text(this.scale.width / 2, this.scale.height / 2, '', {
      fontFamily: 'monospace', fontSize: '92px', fontStyle: 'bold', color: '#00ffff', align: 'center',
      stroke: '#05070e', strokeThickness: 22
    }).setOrigin(0.5).setAlpha(0).setDepth(15);

    if (this.mode === 'multiplayer' && this.pvpQueue === 'arcade' && this.arcadeMutator) {
      const mDef = ARCADE_MUTATORS.find(m => m.id === this.arcadeMutator);
      if (mDef) this.showBanner(`ARCADE CHAOS:\n${mDef.label}!`, mDef.color);
    }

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
            this.showFloatingEmote(`${this.opponentId}: "${payload.text}"`, '#00ffff');
          } else if (payload.type === 'friend_req') {
            this.showFloatingEmote(`${this.opponentId} ADDED YOU!`, '#39ff14');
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
    else this.showBanner(`INCOMING!\n+${lines} GARBAGE`, '#ff2a55');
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
    const bubble = this.add.text(cx, 132 * QHD, text, {
      fontFamily: 'monospace',
      fontSize: '54px',
      fontStyle: 'bold',
      color,
      backgroundColor: '#0b1021',
      padding: { x: 44, y: 22 },
      stroke: '#ffffff',
      strokeThickness: 4
    }).setOrigin(0.5).setDepth(50).setScale(0.7);

    this.tweens.add({
      targets: bubble,
      y: 105 * QHD,
      scale: 1,
      duration: 260,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(1700, () => {
          this.tweens.add({
            targets: bubble,
            alpha: 0,
            y: 90 * QHD,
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
        this.rematchStatusTxt.setText('BOTH READY! STARTING ROUND...').setColor('#39ff14');
      }
      const nextMutator = this.pvpQueue === 'arcade'
        ? ARCADE_MUTATORS[Math.floor(Math.random() * ARCADE_MUTATORS.length)].id
        : undefined;
      this.time.delayedCall(550, () => {
        this.scene.restart({
          mode: 'multiplayer',
          pvpQueue: this.pvpQueue,
          arcadeMutator: nextMutator,
          isBot: this.isBot,
          channel: this.channel,
          playerId: this.playerId,
          opponentId: this.opponentId,
          opponentMmr: this.opponentMmr
        });
      });
    } else if (this.oppRematchReady && this.rematchStatusTxt) {
      this.rematchStatusTxt.setText('OPPONENT WANTS A REMATCH!').setColor('#ffe600');
    } else if (this.myRematchReady && this.rematchStatusTxt) {
      this.rematchStatusTxt.setText('WAITING FOR OPPONENT...').setColor('#00ffff');
    }
  }

  showMultiplayerEndModal(didWin: boolean) {
    if (this.gameOver) return;
    this.gameOver = true;
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    this.save.profile.totalLines += this.linesCleared;
    let mmrDelta = 0;
    let rewardLine = '';
    let wonGold = 0;
    let wonDia = 0;

    if (this.pvpQueue === 'ranked') {
      const diff = this.opponentMmr - this.save.profile.mmr;
      if (didWin) {
        mmrDelta = Math.max(16, Math.min(35, Math.round(25 + diff * 0.04)));
        this.save.profile.mmr += mmrDelta;
        this.save.profile.peakMmr = Math.max(this.save.profile.peakMmr, this.save.profile.mmr);
        this.save.profile.wins += 1;
        wonGold = 100;
        wonDia = 2;
        this.save.gold += wonGold;
        this.save.diamonds += wonDia;
        rewardLine = `+${mmrDelta} MMR (${this.save.profile.mmr})`;
      } else {
        mmrDelta = -Math.max(14, Math.min(28, Math.round(20 - diff * 0.03)));
        this.save.profile.mmr = Math.max(100, this.save.profile.mmr + mmrDelta);
        this.save.profile.losses += 1;
        rewardLine = `${mmrDelta} MMR (${this.save.profile.mmr})  |  WINRATE: ${getWinRate(this.save.profile.wins, this.save.profile.losses)}`;
      }
    } else {
      if (didWin) {
        wonGold = this.pvpQueue === 'arcade' ? 80 : 50;
        wonDia = this.pvpQueue === 'arcade' ? 1 : 0;
        this.save.gold += wonGold;
        this.save.diamonds += wonDia;
        rewardLine = `${this.pvpQueue.toUpperCase()} VICTORY REWARD`;
      } else {
        rewardLine = `${this.pvpQueue.toUpperCase()} MATCH COMPLETE`;
      }
    }
    writeSave(this.save);

    if (didWin) {
      synth.sfxWinFanfare();
      this.cameras.main.flash(350, 255, 230, 0);
      [0, 350, 700].forEach((delay, i) => {
        this.time.delayedCall(delay, () => {
          const px = cx + (i === 0 ? 0 : i === 1 ? -340 : 340);
          const py = 840 + (i % 2) * 140;
          const p = this.add.particles(px, py, 'spark', {
            speed: { min: 440, max: 1280 },
            scale: { start: 2.2, end: 0 },
            lifespan: 750,
            tint: [0xffe600, 0x00ffff, 0x39ff14, 0xff00ff],
            quantity: 40
          }).setDepth(35);
          this.time.delayedCall(800, () => p.destroy());
        });
      });
    } else {
      synth.sfxLoseFanfare();
      this.cameras.main.shake(320, 0.018);
      this.cameras.main.flash(350, 255, 42, 85);
    }

    const dim = this.add.graphics().setDepth(25);
    dim.fillStyle(0x05070e, 0.86).fillRect(0, 0, this.scale.width, this.scale.height);

    const cardW = 1304;
    const cardH = 1780;
    const card = this.add.graphics().setDepth(26);
    card.fillStyle(0x0b1021, 0.98).fillRoundedRect(cx - cardW / 2, cy - cardH / 2 + 40, cardW, cardH, 64);
    card.lineStyle(10, didWin ? 0xffe600 : 0xff2a55, 1).strokeRoundedRect(cx - cardW / 2, cy - cardH / 2 + 40, cardW, cardH, 64);

    const titleTxt = this.add.text(cx, cy - 670, didWin ? 'YOU WIN!' : 'YOU LOSE', {
      fontFamily: 'monospace',
      fontSize: '164px',
      fontStyle: 'bold',
      color: didWin ? '#ffe600' : '#ff2a55',
      stroke: '#000000',
      strokeThickness: 22
    }).setOrigin(0.5).setDepth(30).setScale(0.2);

    this.tweens.add({ targets: titleTxt, scale: 1, duration: 420, ease: 'Back.easeOut' });

    const subStr = `${this.pvpQueue.toUpperCase()} vs ${this.opponentId}\n${rewardLine}`;
    this.add.text(cx, cy - 455, subStr, {
      fontFamily: 'monospace',
      fontSize: '42px',
      fontStyle: 'bold',
      color: didWin ? '#39ff14' : '#fca5a5',
      align: 'center',
      lineSpacing: 16
    }).setOrigin(0.5).setDepth(30);

    // Draw 3D Cube Reward Icons on Win Modal
    if (didWin && (wonGold > 0 || wonDia > 0)) {
      const iconLayer = this.add.graphics().setDepth(31);
      drawCurrencyCube(iconLayer, cx - 220, cy - 335, 56, 'gold');
      this.add.text(cx - 170, cy - 335, `+${wonGold}`, {
        fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold', color: '#ffe600'
      }).setOrigin(0, 0.5).setDepth(31);

      if (wonDia > 0) {
        drawCurrencyCube(iconLayer, cx + 110, cy - 335, 56, 'diamond');
        this.add.text(cx + 160, cy - 335, `+${wonDia}`, {
          fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold', color: '#00f0ff'
        }).setOrigin(0, 0.5).setDepth(31);
      }
    }

    this.add.text(cx, cy - 255, `LINES CLEARED: ${this.linesCleared}   |   TIME: ${Math.floor(this.elapsedSec)}s`, {
      fontFamily: 'monospace',
      fontSize: '40px',
      color: '#94a3b8'
    }).setOrigin(0.5).setDepth(30);

    this.add.text(cx, cy - 165, 'SEND QUICK MESSAGE:', {
      fontFamily: 'monospace',
      fontSize: '38px',
      color: '#64748b'
    }).setOrigin(0.5).setDepth(30);

    const emotes = ['GG!', 'TOO EZ!', 'CLOSE!', 'AGAIN!'];
    emotes.forEach((msg, idx) => {
      const ex = cx - 456 + idx * 304;
      const btn = makeButton(this, ex, cy - 65, 280, 118, msg, 0x1e293b, '#e2e8f0', () => {
        this.showFloatingEmote(`YOU: "${msg}"`, '#ffe600');
        if (this.channel && !this.isBot) {
          this.channel.send({
            type: 'broadcast',
            event: 'pvp_event',
            payload: { sender: this.playerId, type: 'emote', text: msg }
          });
        }
      }, 42);
      btn.g.setDepth(30);
      btn.txt.setDepth(31);
      btn.zone.setDepth(32);
    });

    this.rematchStatusTxt = this.add.text(cx, cy + 75, 'READY FOR ANOTHER ROUND?', {
      fontFamily: 'monospace',
      fontSize: '42px',
      fontStyle: 'bold',
      color: '#94a3b8'
    }).setOrigin(0.5).setDepth(30);

    const rematchBtn = makeButton(this, cx, cy + 220, 1040,
