import {
  type FriendEntry,
  type FriendRequest,
  WINDOW_FRAMES,
  AVATAR_FRAMES,
  drawRankCrestBadge,
  drawAvatarFrameDecoration,
  AvatarDomOverlay,
  SocialRealtimeHub
} from './profile';

declare const Phaser: any;
declare const supabase: any;

const SUPABASE_URL = 'https://pcremuzjtfaaehurznug.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBjcmVtdXpqdGZhYWVodXJ6bnVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NTIzMTgsImV4cCI6MjExMTQyODMxOH0.u3sVEnVwiEeVT29B_4LFHdNJ4ACrIl-c1hYvMVgxKbw';
const REDIRECT_URL = 'https://nazerivahid7-afk.github.io/block-protocol/';

const sbClient = (SUPABASE_URL.startsWith('http') && typeof supabase !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const COLS = 10;
const ROWS = 20;
const CELL = 23;

// --- PERSISTENT PLAYER SAVE & PROFILE DATA ---
interface PlayerProfile {
  id: string;
  username: string;
  email: string;
  authMode: 'none' | 'guest' | 'google' | 'email';
  mmr: number;
  peakMmr: number;
  wins: number;
  losses: number;
  totalLines: number;
  hiScore: number;
  avatarColor: string;
  avatarDataUrl: string;
  avatarFrame: string;
  windowFrame: string;
  gender: 'male' | 'female';
  lastNameChangeAt: number;
  bio: string;
}

interface SaveData {
  gold: number;
  diamonds: number;
  equippedBlock: string;
  equippedFrame: string;
  ownedSkins: string[];
  clearedStages: Record<number, number>;
  prefs: Prefs;
  profile: PlayerProfile;
  friends: FriendEntry[];
  friendRequests: FriendRequest[];
}

const DEFAULT_SAVE: SaveData = {
  gold: 250,
  diamonds: 10,
  equippedBlock: 'classic',
  equippedFrame: 'default',
  ownedSkins: ['classic', 'default'],
  clearedStages: {},
  prefs: { dasMs: 145, arrMs: 32, softDropMs: 38, ghost: true, grid: true, audio: true },
  profile: {
    id: '',
    username: 'PLAYER_ONE',
    email: '',
    authMode: 'none',
    mmr: 1000,
    peakMmr: 1000,
    wins: 0,
    losses: 0,
    totalLines: 0,
    hiScore: 0,
    avatarColor: '#00f0f0',
    avatarDataUrl: '',
    avatarFrame: 'crest_gold',
    windowFrame: 'amber',
    gender: 'male',
    lastNameChangeAt: 0,
    bio: 'Ready for Ranked 1v1!'
  },
  friends: [],
  friendRequests: []
};

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem('block_protocol_save_v4');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        equipped: { ...DEFAULT_SAVE.equipped, ...(parsed.equipped || {}) },
        prefs: { ...DEFAULT_SAVE.prefs, ...(parsed.prefs || {}) },
        friends: Array.isArray(parsed.friends) ? parsed.friends : [],
        friendRequests: Array.isArray(parsed.friendRequests) ? parsed.friendRequests : [],
        profile: { ...DEFAULT_SAVE.profile, ...(parsed.profile || {}) }
      };
    }
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem('block_protocol_save_v4', JSON.stringify(data));
  } catch {
    return false;
  }
  if (data.profile.authMode !== 'none' && data.profile.id) {
    syncProfileToCloud(data.profile);
  }
  return true;
}

async function syncProfileToCloud(p: PlayerProfile) {
  if (!sbClient || p.authMode === 'none' || !p.id) return;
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

async function checkActiveSession(): Promise<SaveData> {
  const save = loadSave();
  if (!sbClient) return save;
  try {
    const { data } = await sbClient.auth.getSession();
    const user = data?.session?.user;
    if (user) {
      save.profile.id = user.id;
      save.profile.email = user.email || '';
      save.profile.authMode = user.app_metadata?.provider === 'google' ? 'google' : 'email';

      const { data: prof } = await sbClient.from('profiles').select('*').eq('id', user.id).single();
      if (prof) {
        save.profile.username = prof.username;
        save.profile.mmr = prof.mmr ?? save.profile.mmr;
        save.profile.peakMmr = Math.max(save.profile.peakMmr, save.profile.mmr);
        save.profile.wins = prof.wins ?? save.profile.wins;
        save.profile.losses = prof.losses ?? save.profile.losses;
        if (prof.avatar_color) save.profile.avatarColor = prof.avatar_color;
        if (prof.bio) save.profile.bio = prof.bio;
      } else if (!save.profile.username) {
        const metaName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'PLAYER';
        save.profile.username = metaName.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase().substring(0, 14) || 'PLAYER';
      }
      writeSave(save);
    }
  } catch {}
  return save;
}

function getRankBadge(mmr: number): { title: string; color: string } {
  if (mmr >= 2000) return { title: 'GRANDMASTER', color: '#f43f5e' };
  if (mmr >= 1700) return { title: 'DIAMOND', color: '#38bdf8' };
  if (mmr >= 1450) return { title: 'PLATINUM', color: '#2dd4bf' };
  if (mmr >= 1200) return { title: 'GOLD', color: '#facc15' };
  if (mmr >= 1050) return { title: 'SILVER', color: '#cbd5e1' };
  return { title: 'BRONZE', color: '#fb923c' };
}

function getWinRate(wins: number, losses: number): string {
  const total = wins + losses;
  if (total === 0) return '0%';
  return `${Math.round((wins / total) * 100)}%`;
}

// --- CONSOLE ARCADE PANEL HELPER ---
function drawConsoleFrame(
  gfx: any,
  x: number,
  y: number,
  w: number,
  h: number,
  shellColor = 0xf59e0b,
  headerHeight = 0,
  radius = 12
) {
  const rimHighlight = shadeColor(shellColor, 48);
  const shellShadow = shadeColor(shellColor, -42);

  gfx.fillStyle(0x000000, 0.55).fillRoundedRect(x + 2, y + 5, w, h, radius);
  gfx.fillStyle(shellShadow, 1).fillRoundedRect(x, y + 3, w, h, radius);
  gfx.fillStyle(shellColor, 1).fillRoundedRect(x, y, w, h, radius);
  gfx.lineStyle(2, rimHighlight, 0.95).strokeRoundedRect(x, y, w, h, radius);

  const padX = 5;
  const topOffset = headerHeight > 0 ? headerHeight : 5;
  const innerW = w - padX * 2;
  const innerH = h - topOffset - 5;
  if (innerW > 4 && innerH > 4) {
    gfx.fillStyle(0x090d16, 1).fillRoundedRect(x + padX, y + topOffset, innerW, innerH, Math.max(4, radius - 4));
    gfx.lineStyle(1, 0x1e293b, 0.9).strokeRoundedRect(x + padX, y + topOffset, innerW, innerH, Math.max(4, radius - 4));
  }
}

// --- NATIVE HTML INPUT OVERLAY MANAGER (ZERO BROWSER ALERTS) ---
class ScreenFormOverlay {
  private container: HTMLDivElement | null = null;
  private inputs: Record<string, HTMLInputElement> = {};
  private scene: any;

  constructor(scene: any) {
    this.scene = scene;
    this.destroy();
    this.container = document.createElement('div');
    this.container.style.position = 'fixed';
    this.container.style.left = '0';
    this.container.style.top = '0';
    this.container.style.width = '100%';
    this.container.style.height = '100%';
    this.container.style.pointerEvents = 'none';
    this.container.style.zIndex = '1000';
    document.body.appendChild(this.container);

    this.scene.events.once('shutdown', () => this.destroy());
    this.scene.events.once('destroy', () => this.destroy());
  }

  addField(
    key: string,
    gameX: number,
    gameY: number,
    gameW: number,
    gameH: number,
    placeholder: string,
    type: 'text' | 'email' | 'password' = 'text',
    maxLength = 64,
    initialValue = '',
    autoFocus = false
  ) {
    if (!this.container) return;
    const input = document.createElement('input');
    input.type = type;
    input.placeholder = placeholder;
    input.value = initialValue;
    input.maxLength = maxLength;
    input.autocomplete = type === 'password' ? 'current-password' : type === 'email' ? 'email' : 'off';
    input.style.position = 'fixed';
    input.style.pointerEvents = 'auto';
    input.style.boxSizing = 'border-box';
    input.style.background = '#090d16';
    input.style.color = '#ffffff';
    input.style.border = '2px solid #f59e0b';
    input.style.borderRadius = '8px';
    input.style.fontFamily = 'monospace';
    input.style.fontWeight = 'bold';
    input.style.outline = 'none';
    input.style.boxShadow = 'inset 0 2px 6px rgba(0,0,0,0.7)';

    input.addEventListener('focus', () => {
      input.style.borderColor = '#fef08a';
      input.style.boxShadow = '0 0 10px rgba(250, 204, 21, 0.45)';
    });
    input.addEventListener('blur', () => {
      input.style.borderColor = '#f59e0b';
      input.style.boxShadow = 'inset 0 2px 6px rgba(0,0,0,0.7)';
    });

    this.container.appendChild(input);
    this.inputs[key] = input;

    const reposition = () => {
      const canvas = this.scene.game?.canvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width / this.scene.scale.width;
      const scaleY = rect.height / this.scene.scale.height;

      input.style.left = `${rect.left + (gameX - gameW / 2) * scaleX}px`;
      input.style.top = `${rect.top + (gameY - gameH / 2) * scaleY}px`;
      input.style.width = `${gameW * scaleX}px`;
      input.style.height = `${gameH * scaleY}px`;
      input.style.fontSize = `${Math.max(12, Math.round(13 * scaleY))}px`;
      input.style.padding = `0 ${Math.max(8, Math.round(12 * scaleX))}px`;
    };

    reposition();
    window.addEventListener('resize', reposition);
    this.scene.events.once('shutdown', () => window.removeEventListener('resize', reposition));

    if (autoFocus) {
      setTimeout(() => {
        input.focus();
        input.select();
      }, 60);
    }
  }

  getValue(key: string): string {
    return (this.inputs[key]?.value || '').trim();
  }

  onEnter(key: string, callback: () => void) {
    const el = this.inputs[key];
    if (el) {
      el.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          callback();
        }
      });
    }
  }

  destroy() {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.inputs = {};
  }
}

// --- IN-GAME CONSOLE MODAL WINDOW FOR TEXT INPUT ---
function openInGameInputModal(
  scene: any,
  opts: {
    title: string;
    subtitle: string;
    placeholder: string;
    initialValue?: string;
    maxLength: number;
    accentColor?: number;
    confirmLabel?: string;
    onConfirm: (value: string) => void;
  }
) {
  const cx = scene.scale.width / 2;
  const cy = scene.scale.height / 2 - 40;
  const accent = opts.accentColor ?? 0xf59e0b;
  const nodes: any[] = [];

  const blocker = scene.add.zone(cx, scene.scale.height / 2, scene.scale.width, scene.scale.height)
    .setInteractive()
    .setDepth(90);
  nodes.push(blocker);

  const dim = scene.add.graphics().setDepth(91);
  dim.fillStyle(0x050814, 0.86).fillRect(0, 0, scene.scale.width, scene.scale.height);
  nodes.push(dim);

  const cardW = 318;
  const cardH = 228;
  const card = scene.add.graphics().setDepth(92);
  drawConsoleFrame(card, cx - cardW / 2, cy - cardH / 2, cardW, cardH, accent, 32, 14);
  nodes.push(card);

  const titleTxt = scene.add.text(cx, cy - cardH / 2 + 16, opts.title, {
    fontFamily: 'monospace',
    fontSize: '14px',
    fontStyle: 'bold',
    color: '#ffffff',
    stroke: '#78350f',
    strokeThickness: 3
  }).setOrigin(0.5).setDepth(93);
  nodes.push(titleTxt);

  const subTxt = scene.add.text(cx, cy - 52, opts.subtitle, {
    fontFamily: 'monospace',
    fontSize: '11px',
    color: '#fef08a'
  }).setOrigin(0.5).setDepth(93);
  nodes.push(subTxt);

  const form = new ScreenFormOverlay(scene);
  form.addField('modal_input', cx, cy - 6, 276, 44, opts.placeholder, 'text', opts.maxLength, opts.initialValue || '', true);

  const closeModal = () => {
    form.destroy();
    nodes.forEach(n => n.destroy());
  };

  const submit = () => {
    const val = form.getValue('modal_input');
    closeModal();
    if (val) opts.onConfirm(val);
  };

  form.onEnter('modal_input', submit);

  const cancelBtn = makeButton(scene, cx - 72, cy + 62, 130, 42, 'CANCEL', 0x991b1b, '#ffffff', () => {
    closeModal();
  }, '13px');
  cancelBtn.g.setDepth(93);
  cancelBtn.txt.setDepth(94);
  cancelBtn.zone.setDepth(95);
  nodes.push(cancelBtn.g, cancelBtn.txt, cancelBtn.zone);

  const okBtn = makeButton(scene, cx + 72, cy + 62, 130, 42, opts.confirmLabel || 'SAVE', 0x65a30d, '#ffffff', () => {
    submit();
  }, '13px');
  okBtn.g.setDepth(93);
  okBtn.txt.setDepth(94);
  okBtn.zone.setDepth(95);
  nodes.push(okBtn.g, okBtn.txt, okBtn.zone);
}

// --- COLOR SHADING HELPER ---
function shadeColor(color: number, percent: number): number {
  const r = Math.min(255, Math.max(0, ((color >> 16) & 0xff) + Math.round(255 * (percent / 100))));
  const g = Math.min(255, Math.max(0, ((color >> 8) & 0xff) + Math.round(255 * (percent / 100))));
  const b = Math.min(255, Math.max(0, (color & 0xff) + Math.round(255 * (percent / 100))));
  return (r << 16) | (g << 8) | b;
}

// --- GLOSSY CONSOLE ARCADE 3D JEWEL-BEVELED BLOCK RENDERER ---
function draw3DCell(gfx: any, px: number, py: number, size: number, color: number, alpha = 1) {
  const bevel = Math.max(3, Math.floor(size * 0.22));
  const topLight = shadeColor(color, 52);
  const leftLight = shadeColor(color, 26);
  const rightDark = shadeColor(color, -28);
  const bottomDark = shadeColor(color, -48);
  const core = shadeColor(color, 6);

  gfx.fillStyle(0x060912, alpha * 0.9);
  gfx.fillRoundedRect(px, py, size, size, 3);

  const ix = px + 0.75;
  const iy = py + 0.75;
  const isz = size - 1.5;

  gfx.fillStyle(color, alpha);
  gfx.fillRoundedRect(ix, iy, isz, isz, 2.5);

  gfx.fillStyle(topLight, alpha * 0.95);
  gfx.fillTriangle(ix, iy, ix + isz, iy, ix + isz - bevel, iy + bevel);
  gfx.fillTriangle(ix, iy, ix + isz - bevel, iy + bevel, ix + bevel, iy + bevel);

  gfx.fillStyle(leftLight, alpha * 0.9);
  gfx.fillTriangle(ix, iy, ix + bevel, iy + bevel, ix + bevel, iy + isz - bevel);
  gfx.fillTriangle(ix, iy, ix + bevel, iy + isz - bevel, ix, iy + isz);

  gfx.fillStyle(rightDark, alpha * 0.95);
  gfx.fillTriangle(ix + isz, iy, ix + isz, iy + isz, ix + isz - bevel, iy + isz - bevel);
  gfx.fillTriangle(ix + isz, iy, ix + isz - bevel, iy + isz - bevel, ix + isz - bevel, iy + bevel);

  gfx.fillStyle(bottomDark, alpha * 0.98);
  gfx.fillTriangle(ix, iy + isz, ix + isz, iy + isz, ix + isz - bevel, iy + isz - bevel);
  gfx.fillTriangle(ix, iy + isz, ix + isz - bevel, iy + isz - bevel, ix + bevel, iy + isz - bevel);

  gfx.fillStyle(core, alpha);
  gfx.fillRect(ix + bevel, iy + bevel, isz - bevel * 2, isz - bevel * 2);

  gfx.fillStyle(0xffffff, alpha * 0.42);
  gfx.fillRect(ix + bevel, iy + bevel, isz - bevel * 2, Math.max(1.5, (isz - bevel * 2) * 0.28));
  gfx.fillStyle(0xffffff, alpha * 0.7);
  gfx.fillRect(ix + 2, iy + 1.5, Math.max(2, isz * 0.35), 1.5);
}

// --- COSMIC STARFIELD + FLOATING JEWEL TETROMINO BACKDROP ---
class LiveCyberBackdrop {
  gfx: any;
  time = 0;
  floaters: { x: number; y: number; speed: number; key: string; scale: number }[] = [];
  stars: { x: number; y: number; r: number; vy: number; alpha: number; color: number }[] = [];

  constructor(scene: any, interactiveMenu = false) {
    this.gfx = scene.add.graphics().setDepth(-10);
    const w = scene.scale.width;
    const h = scene.scale.height;
    const keys = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

    const floaterCount = interactiveMenu ? 8 : 4;
    for (let i = 0; i < floaterCount; i++) {
      this.floaters.push({
        x: Math.random() * w,
        y: Math.random() * h,
        speed: 12 + Math.random() * 18,
        key: keys[i % keys.length],
        scale: interactiveMenu ? 0.65 + Math.random() * 0.35 : 0.5
      });
    }

    const starColors = [0xffffff, 0xfef08a, 0x38bdf8, 0xf97316];
    for (let i = 0; i < 48; i++) {
      this.stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 1.9,
        vy: 5 + Math.random() * 14,
        alpha: 0.25 + Math.random() * 0.65,
        color: starColors[i % starColors.length]
      });
    }
  }

  update(delta: number, w: number, h: number) {
    const dt = delta / 1000;
    this.time += dt;
    this.gfx.clear();

    this.gfx.fillStyle(0x050814, 1).fillRect(0, 0, w, h);
    this.gfx.fillStyle(0x0b152c, 0.58).fillCircle(w * 0.5, h * 0.42, 230);

    this.gfx.lineStyle(1, 0x1e293b, 0.35);
    for (let gx = 24; gx < w; gx += 32) {
      for (let gy = 24; gy < h; gy += 32) {
        this.gfx.lineBetween(gx - 2, gy, gx + 2, gy);
        this.gfx.lineBetween(gx, gy - 2, gx, gy + 2);
      }
    }

    for (const s of this.stars) {
      s.y -= s.vy * dt;
      if (s.y < -8) {
        s.y = h + 8;
        s.x = Math.random() * w;
      }
      const twinkle = 0.65 + Math.sin(this.time * 2.4 + s.x) * 0.35;
      this.gfx.fillStyle(s.color, s.alpha * twinkle);
      this.gfx.fillCircle(s.x, s.y, s.r);
    }

    for (const f of this.floaters) {
      f.y -= f.speed * dt;
      if (f.y < -80) {
        f.y = h + 80;
        f.x = Math.random() * w;
      }
      const def = SHAPES[f.key];
      if (!def) continue;
      const sz = Math.round(15 * f.scale);
      const bobX = Math.sin(this.time * 1.2 + f.y * 0.01) * 10;
      for (let r = 0; r < def.matrix.length; r++) {
        for (let c = 0; c < def.matrix[r].length; c++) {
          if (def.matrix[r][c]) {
            draw3DCell(this.gfx, f.x + bobX + c * sz, f.y + r * sz, sz, def.color, 0.2);
          }
        }
      }
    }
  }
}

// --- CATALOG, CAMPAIGN & ARCADE MUTATOR DEFINITIONS ---
interface ShopItem {
  id: string;
  category: 'block' | 'frame' | 'trail';
  name: string;
  currency: 'gold' | 'diamonds';
  price: number;
  color: number;
}

const SHOP_ITEMS: ShopItem[] = [
  { id: 'block_neon', category: 'block', name: 'Classic Jewel', currency: 'gold', price: 0, color: 0x06b6d4 },
  { id: 'block_gold', category: 'block', name: 'Console Gold', currency: 'gold', price: 150, color: 0xfacc15 },
  { id: 'block_plasma', category: 'block', name: 'Ruby Jewel', currency: 'diamonds', price: 10, color: 0xf43f5e },
  { id: 'frame_slate', category: 'frame', name: 'Console Amber', currency: 'gold', price: 0, color: 0xf59e0b },
  { id: 'frame_solar', category: 'frame', name: 'Lime Arcade', currency: 'gold', price: 120, color: 0x84cc16 },
  { id: 'frame_void', category: 'frame', name: 'Royal Violet', currency: 'diamonds', price: 15, color: 0xa855f7 },
  { id: 'trail_std', category: 'trail', name: 'Standard Beam', currency: 'gold', price: 0, color: 0xffffff },
  { id: 'trail_fire', category: 'trail', name: 'Solar Trail', currency: 'gold', price: 200, color: 0xf97316 },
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
  { id: 1, world: 'W1: AMBER FOUNDRY', name: '1-1 Ignition', goalLines: 6, speedMs: 720, star3Sec: 35, star2Sec: 60, rewardGold: 60 },
  { id: 2, world: 'W1: AMBER FOUNDRY', name: '1-2 Smelter', goalLines: 10, speedMs: 650, star3Sec: 55, star2Sec: 90, rewardGold: 80 },
  { id: 3, world: 'W1: AMBER FOUNDRY', name: '1-3 Core Melt', goalLines: 14, speedMs: 580, star3Sec: 75, star2Sec: 115, rewardGold: 110 },
  { id: 4, world: 'W2: ORBITAL RIG', name: '2-1 Low Grav', goalLines: 16, speedMs: 520, star3Sec: 80, star2Sec: 120, rewardGold: 130 },
  { id: 5, world: 'W2: ORBITAL RIG', name: '2-2 Solar Wind', goalLines: 20, speedMs: 460, star3Sec: 95, star2Sec: 140, rewardGold: 160 },
  { id: 6, world: 'W3: STAR ARENA', name: '3-1 Overclock', goalLines: 24, speedMs: 400, star3Sec: 110, star2Sec: 160, rewardGold: 220 }
];

type PvpQueue = 'casual' | 'ranked' | 'arcade';
type ArcadeMutator = 'HYPER_GRAVITY' | 'TWIST_OVERLOAD' | 'MIRROR_CURSE' | 'SUDDEN_DEATH';

const ARCADE_MUTATORS: { id: ArcadeMutator; label: string; desc: string; color: string }[] = [
  { id: 'HYPER_GRAVITY', label: 'HYPER GRAVITY', desc: '2.2x Drop Speed + Double Garbage!', color: '#facc15' },
  { id: 'TWIST_OVERLOAD', label: 'TWIST OVERLOAD', desc: '65% Power-Up & Power-Down Blocks!', color: '#c084fc' },
  { id: 'MIRROR_CURSE', label: 'MIRROR CURSE', desc: 'Controls Invert Every 15 Seconds!', color: '#a855f7' },
  { id: 'SUDDEN_DEATH', label: 'SUDDEN DEATH', desc: 'Rising Garbage Floor Every 12s!', color: '#f43f5e' }
];

const SHAPES: Record<string, { color: number; matrix: number[][] }> = {
  I: { color: 0x06b6d4, matrix: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  J: { color: 0x3b82f6, matrix: [[1,0,0],[1,1,1],[0,0,0]] },
  L: { color: 0xf97316, matrix: [[0,0,1],[1,1,1],[0,0,0]] },
  O: { color: 0xfacc15, matrix: [[1,1],[1,1]] },
  S: { color: 0x22c55e, matrix: [[0,1,1],[1,1,0],[0,0,0]] },
  T: { color: 0xa855f7, matrix: [[0,1,0],[1,1,1],[0,0,0]] },
  Z: { color: 0xef4444, matrix: [[1,1,0],[0,1,1],[0,0,0]] },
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

// --- CONSOLE ARCADE 3D GLOSSY BUTTON ---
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
  const topHighlight = shadeColor(bg, 45);

  g.fillStyle(0x000000, 0.5).fillRoundedRect(x - w / 2 + 2, y - h / 2 + 5, w, h, 10);
  g.fillStyle(darkLip, 1).fillRoundedRect(x - w / 2, y - h / 2 + 3, w, h, 10);
  g.fillStyle(bg, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 10);
  g.fillStyle(0xffffff, 0.16).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 2, w - 6, h * 0.42, 7);
  g.lineStyle(1.8, topHighlight, 0.9).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 10);

  const txt = scene.add.text(x, y, label, {
    fontFamily: 'monospace',
    fontSize,
    fontStyle: 'bold',
    color: textColor,
    align: 'center',
    stroke: '#090d16',
    strokeThickness: 2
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
// 1A. MAIN AUTHENTICATION GATE SCREEN
// ==========================================
class LoginScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  statusTxt!: any;
  forceStay = false;

  constructor() { super('LoginScene'); }

  init(data?: any) {
    this.forceStay = !!data?.forceStay;
  }

  async create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    this.add.text(cx + 3, 84, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '40px', fontStyle: 'bold', color: '#b45309', align: 'center'
    }).setOrigin(0.5);

    this.add.text(cx, 80, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '40px', fontStyle: 'bold', color: '#facc15', align: 'center',
      stroke: '#ffffff', strokeThickness: 3
    }).setOrigin(0.5);

    this.add.text(cx, 148, 'CONSOLE ARCADE BLOCK ARENA', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#84cc16'
    }).setOrigin(0.5);

    const panel = this.add.graphics();
    drawConsoleFrame(panel, 18, 174, this.scale.width - 36, 404, 0xf59e0b, 30, 14);

    this.add.text(cx, 189, 'PLAYER AUTHENTICATION', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#78350f', strokeThickness: 3
    }).setOrigin(0.5);

    this.statusTxt = this.add.text(cx, 232, 'Checking saved session...', {
      fontFamily: 'monospace', fontSize: '11px', color: '#fef08a', align: 'center', wordWrap: { width: 290 }
    }).setOrigin(0.5);

    const save = await checkActiveSession();
    if (!this.forceStay && save.profile.authMode !== 'none' && save.profile.username) {
      this.statusTxt.setText(`Signed in as ${save.profile.username} — Entering Arena...`).setColor('#84cc16');
      this.time.delayedCall(450, () => this.scene.start('MenuScene'));
      return;
    }

    this.statusTxt.setText('Choose a sign-in method to enter the Arena').setColor('#cbd5e1');

    makeButton(this, cx, 294, 276, 50, 'G  CONTINUE WITH GOOGLE', 0x2563eb, '#ffffff', () => {
      this.scene.start('GoogleLoginScene');
    }, '14px');

    makeButton(this, cx, 358, 276, 46, 'LOGIN WITH EMAIL', 0xd97706, '#ffffff', () => {
      this.scene.start('EmailLoginScene');
    }, '14px');

    makeButton(this, cx, 418, 276, 46, 'REGISTER NEW ACCOUNT', 0x7c3aed, '#ffffff', () => {
      this.scene.start('RegisterScene');
    }, '14px');

    this.add.text(cx, 468, '────────────  OR  ────────────', {
      fontFamily: 'monospace', fontSize: '11px', color: '#f59e0b'
    }).setOrigin(0.5);

    makeButton(this, cx, 514, 276, 44, 'ENTER AS GUEST', 0x65a30d, '#ffffff', () => {
      const s = loadSave();
      const guestTag = 'GUEST_' + Math.random().toString(36).substring(2, 6).toUpperCase();
      s.profile.id = guestTag;
      s.profile.username = guestTag;
      s.profile.email = '';
      s.profile.authMode = 'guest';
      writeSave(s);
      this.scene.start('MenuScene');
    }, '14px');

    this.add.text(cx, 616, 'v1.0 • Lowkin Games', {
      fontFamily: 'monospace', fontSize: '11px', color: '#fef08a'
    }).setOrigin(0.5);
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 1B. DEDICATED GOOGLE SIGN-IN SCREEN
// ==========================================
class GoogleLoginScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  statusTxt!: any;

  constructor() { super('GoogleLoginScene'); }

  create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    this.add.text(cx, 72, 'GOOGLE ACCOUNT\nSIGN IN', {
      fontFamily: 'monospace', fontSize: '26px', fontStyle: 'bold', color: '#facc15', align: 'center',
      stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    const card = this.add.graphics();
    drawConsoleFrame(card, 18, 138, this.scale.width - 36, 370, 0x2563eb, 30, 14);

    this.add.text(cx, 153, 'CLOUD PROFILE & RANK SYNC', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#1e3a8a', strokeThickness: 2
    }).setOrigin(0.5);

    const badge = this.add.graphics();
    badge.fillStyle(0xf59e0b, 1).fillCircle(cx, 214, 30);
    badge.lineStyle(2.5, 0xfef08a, 1).strokeCircle(cx, 214, 30);
    this.add.text(cx, 214, 'G', {
      fontFamily: 'monospace', fontSize: '30px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);

    this.add.text(cx, 294, '• Syncs Ranked 1v1 MMR & Winrate\n• Preserves Gold, Diamonds & Skins\n• One-tap login across devices', {
      fontFamily: 'monospace', fontSize: '11px', color: '#e2e8f0', lineSpacing: 7
    }).setOrigin(0.5);

    this.statusTxt = this.add.text(cx, 372, 'Ready to authenticate with Google', {
      fontFamily: 'monospace', fontSize: '11px', color: '#fef08a', align: 'center', wordWrap: { width: 280 }
    }).setOrigin(0.5);

    makeButton(this, cx, 434, 276, 52, 'G  PROCEED WITH GOOGLE', 0x2563eb, '#ffffff', async () => {
      if (!sbClient) {
        this.statusTxt.setText('Supabase client missing in index.html').setColor('#f43f5e');
        return;
      }
      this.statusTxt.setText('Opening Google Sign-In...').setColor('#84cc16');
      const { error } = await sbClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: REDIRECT_URL }
      });
      if (error) {
        this.statusTxt.setText(`Google Error: ${error.message}`).setColor('#f43f5e');
      }
    }, '14px');

    makeButton(this, cx, 558, 200, 44, '< BACK TO LOGIN', 0x991b1b, '#ffffff', () => {
      this.scene.start('LoginScene', { forceStay: true });
    }, '13px');
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 1C. DEDICATED EMAIL LOGIN SCREEN
// ==========================================
class EmailLoginScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  form!: ScreenFormOverlay;
  statusTxt!: any;

  constructor() { super('EmailLoginScene'); }

  create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    this.add.text(cx, 66, 'EMAIL LOGIN', {
      fontFamily: 'monospace', fontSize: '28px', fontStyle: 'bold', color: '#facc15',
      stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    const card = this.add.graphics();
    drawConsoleFrame(card, 18, 118, this.scale.width - 36, 415, 0xf59e0b, 30, 14);

    this.add.text(cx, 133, 'SIGN IN TO YOUR ARENA ACCOUNT', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#78350f', strokeThickness: 2
    }).setOrigin(0.5);

    this.add.text(42, 160, 'EMAIL ADDRESS', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
    });

    this.add.text(42, 238, 'PASSWORD', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
    });

    this.form = new ScreenFormOverlay(this);
    this.form.addField('email', cx, 198, 276, 42, 'player@email.com', 'email', 64);
    this.form.addField('password', cx, 276, 276, 42, '••••••••', 'password', 64);

    this.statusTxt = this.add.text(cx, 330, 'Enter your registered email & password', {
      fontFamily: 'monospace', fontSize: '11px', color: '#cbd5e1', align: 'center', wordWrap: { width: 280 }
    }).setOrigin(0.5);

    const submitLogin = async () => {
      if (!sbClient) {
        this.statusTxt.setText('Supabase client missing in index.html').setColor('#f43f5e');
        return;
      }
      const email = this.form.getValue('email');
      const password = this.form.getValue('password');

      if (!email || !email.includes('@')) {
        this.statusTxt.setText('Please enter a valid email address.').setColor('#f43f5e');
        return;
      }
      if (!password) {
        this.statusTxt.setText('Please enter your password.').setColor('#f43f5e');
        return;
      }

      this.statusTxt.setText('Authenticating...').setColor('#facc15');
      const { data, error } = await sbClient.auth.signInWithPassword({ email, password });

      if (error) {
        this.statusTxt.setText(`Login Failed: ${error.message}`).setColor('#f43f5e');
        return;
      }

      if (data?.user) {
        const s = loadSave();
        s.profile.id = data.user.id;
        s.profile.email = data.user.email || email;
        s.profile.authMode = 'email';

        const { data: prof } = await sbClient.from('profiles').select('*').eq('id', data.user.id).single();
        if (prof) {
          s.profile.username = prof.username;
          s.profile.mmr = prof.mmr ?? 1000;
          s.profile.peakMmr = Math.max(s.profile.peakMmr, s.profile.mmr);
          s.profile.wins = prof.wins ?? 0;
          s.profile.losses = prof.losses ?? 0;
          if (prof.avatar_color) s.profile.avatarColor = prof.avatar_color;
          if (prof.bio) s.profile.bio = prof.bio;
        } else {
          s.profile.username = email.split('@')[0].toUpperCase().substring(0, 14);
        }
        writeSave(s);
        this.form.destroy();
        this.statusTxt.setText(`Welcome back, ${s.profile.username}!`).setColor('#84cc16');
        this.time.delayedCall(550, () => this.scene.start('MenuScene'));
      }
    };

    this.form.onEnter('password', submitLogin);
    makeButton(this, cx, 388, 276, 50, 'SIGN IN', 0x65a30d, '#ffffff', submitLogin, '15px');

    makeButton(this, cx, 458, 276, 40, 'NEED AN ACCOUNT? REGISTER >', 0x7c3aed, '#ffffff', () => {
      this.form.destroy();
      this.scene.start('RegisterScene');
    }, '11px');

    makeButton(this, cx, 578, 200, 44, '< BACK TO LOGIN', 0x991b1b, '#ffffff', () => {
      this.form.destroy();
      this.scene.start('LoginScene', { forceStay: true });
    }, '13px');
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 1D. DEDICATED REGISTER ACCOUNT SCREEN
// ==========================================
class RegisterScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  form!: ScreenFormOverlay;
  statusTxt!: any;

  constructor() { super('RegisterScene'); }

  create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    this.add.text(cx, 50, 'CREATE ACCOUNT', {
      fontFamily: 'monospace', fontSize: '26px', fontStyle: 'bold', color: '#84cc16',
      stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    const card = this.add.graphics();
    drawConsoleFrame(card, 18, 92, this.scale.width - 36, 514, 0x84cc16, 30, 14);

    this.add.text(cx, 107, 'REGISTER YOUR COMPETITIVE PROFILE', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff', stroke: '#365314', strokeThickness: 2
    }).setOrigin(0.5);

    this.add.text(42, 130, 'ARENA DISPLAY NAME', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
    });
    this.add.text(42, 202, 'EMAIL ADDRESS', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
    });
    this.add.text(42, 274, 'PASSWORD (MIN 6 CHARS)', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
    });

    this.form = new ScreenFormOverlay(this);
    this.form.addField('username', cx, 166, 276, 38, 'E.G. LOWKIN', 'text', 14);
    this.form.addField('email', cx, 238, 276, 38, 'player@email.com', 'email', 64);
    this.form.addField('password', cx, 310, 276, 38, '••••••••', 'password', 64);

    // Locked Gender Selection (Male ♂ / Female ♀)
    let selectedGender: 'male' | 'female' = 'male';
    this.add.text(42, 344, 'GENDER (LOCKED AFTER SIGNUP)', {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#fef08a'
    });

    const maleBtn = makeButton(this, cx - 54, 376, 96, 30, '♂ MALE', 0x2563eb, '#ffffff', () => {
      selectedGender = 'male';
      maleBtn.g.setAlpha(1);
      femaleBtn.g.setAlpha(0.45);
    }, '11px');

    const femaleBtn = makeButton(this, cx + 54, 376, 96, 30, '♀ FEMALE', 0xdb2777, '#ffffff', () => {
      selectedGender = 'female';
      femaleBtn.g.setAlpha(1);
      maleBtn.g.setAlpha(0.45);
    }, '11px');
    femaleBtn.g.setAlpha(0.45);

    this.statusTxt = this.add.text(cx, 416, 'Fill all fields to create your cloud profile', {
      fontFamily: 'monospace', fontSize: '11px', color: '#cbd5e1', align: 'center', wordWrap: { width: 280 }
    }).setOrigin(0.5);

    const submitRegister = async () => {
      if (!sbClient) {
        this.statusTxt.setText('Supabase client missing in index.html').setColor('#f43f5e');
        return;
      }
      const rawName = this.form.getValue('username');
      const email = this.form.getValue('email');
      const password = this.form.getValue('password');

      if (!rawName || rawName.length < 2) {
        this.statusTxt.setText('Display Name must be at least 2 characters.').setColor('#f43f5e');
        return;
      }
      if (!email || !email.includes('@')) {
        this.statusTxt.setText('Please enter a valid email address.').setColor('#f43f5e');
        return;
      }
      if (!password || password.length < 6) {
        this.statusTxt.setText('Password must be at least 6 characters.').setColor('#f43f5e');
        return;
      }

      const cleanHandle = rawName.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase().substring(0, 14) || 'PLAYER';
      this.statusTxt.setText('Creating your account...').setColor('#facc15');

      const { data, error } = await sbClient.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: REDIRECT_URL }
      });

      if (error) {
        this.statusTxt.setText(`Register Error: ${error.message}`).setColor('#f43f5e');
        return;
      }

      if (data?.user) {
        const s = loadSave();
        s.profile.id = data.user.id;
        s.profile.email = data.user.email || email;
        s.profile.username = cleanHandle;
        s.profile.authMode = 'email';
        s.profile.gender = selectedGender;
        writeSave(s);

        if (data.session) {
          this.form.destroy();
          this.statusTxt.setText(`Registered! Welcome ${cleanHandle}`).setColor('#84cc16');
          this.time.delayedCall(650, () => this.scene.start('MenuScene'));
        } else {
          this.statusTxt.setText('Check your email inbox to confirm, then tap Sign In!').setColor('#facc15');
        }
      }
    };

    this.form.onEnter('password', submitRegister);
    makeButton(this, cx, 464, 276, 48, 'REGISTER ACCOUNT', 0x7c3aed, '#ffffff', submitRegister, '14px');

    makeButton(this, cx, 526, 276, 38, 'ALREADY REGISTERED? SIGN IN >', 0xd97706, '#ffffff', () => {
      this.form.destroy();
      this.scene.start('EmailLoginScene');
    }, '11px');

    makeButton(this, cx, 636, 200, 42, '< BACK TO LOGIN', 0x991b1b, '#ffffff', () => {
      this.form.destroy();
      this.scene.start('LoginScene', { forceStay: true });
    }, '13px');
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}
// ==========================================
// 2. CONSOLE ARCADE MAIN MENU SCENE
// ==========================================
class MenuScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  titleFront!: any;
  titleDepth!: any;

  constructor() { super('MenuScene'); }

  create() {
    const save = loadSave();

    if (save.profile.authMode === 'none' || !save.profile.username) {
      this.scene.start('LoginScene');
      return;
    }

    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, true);

    // Keep real-time friend requests & presence active from the Main Menu
    SocialRealtimeHub.init(sbClient, save.profile.username, (req) => {
      const latest = loadSave();
      if (!latest.friendRequests.some(r => r.fromName === req.fromName) &&
          !latest.friends.some(f => f.name === req.fromName)) {
        latest.friendRequests.unshift(req);
        writeSave(latest);
        synth.sfxEmote();
        const toast = this.add.text(cx, 24, `NEW FRIEND REQUEST: ${req.fromName}!`, {
          fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff',
          backgroundColor: '#15803d', padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setDepth(100);
        this.tweens.add({ targets: toast, y: 42, alpha: 0, delay: 2500, duration: 400, onComplete: () => toast.destroy() });
      }
    });

    const hud = this.add.graphics();
    drawConsoleFrame(hud, 14, 10, 158, 42, 0xf59e0b, 16, 9);
    drawConsoleFrame(hud, this.scale.width - 172, 10, 158, 42, 0x84cc16, 16, 9);

    this.add.text(93, 18, 'GOLD', {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#fef08a', stroke: '#78350f', strokeThickness: 2
    }).setOrigin(0.5);
    this.add.text(93, 37, `${save.gold}`, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);

    this.add.text(this.scale.width - 93, 18, 'DIAMONDS', {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#ecfccb', stroke: '#365314', strokeThickness: 2
    }).setOrigin(0.5);
    this.add.text(this.scale.width - 93, 37, `${save.diamonds}`, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);

    const rank = getRankBadge(save.profile.mmr);
    const wr = getWinRate(save.profile.wins, save.profile.losses);
    const modeTag = save.profile.authMode === 'guest' ? 'GUEST' : rank.title;
    makeButton(
      this,
      cx,
      78,
      this.scale.width - 28,
      36,
      `${save.profile.username}  [${modeTag} • ${save.profile.mmr} MMR • ${wr} WR]`,
      0xd97706,
      '#ffffff',
      () => this.scene.start('ProfileScene'),
      '11px'
    );

    this.titleDepth = this.add.text(cx + 3, 150, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '38px', fontStyle: 'bold', color: '#b45309', align: 'center'
    }).setOrigin(0.5);

    this.titleFront = this.add.text(cx, 146, 'BLOCK\nPROTOCOL', {
      fontFamily: 'monospace', fontSize: '38px', fontStyle: 'bold', color: '#facc15', align: 'center',
      stroke: '#ffffff', strokeThickness: 3
    }).setOrigin(0.5);

    this.tweens.add({
      targets: [this.titleFront, this.titleDepth],
      y: '-=4',
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    makeButton(this, cx, 232, 276, 46, 'MULTIPLAYER ARENA (1v1)', 0x7c3aed, '#ffffff', () => {
      this.scene.start('LobbyScene');
    });

    makeButton(this, cx, 290, 276, 44, 'CAMPAIGN MODE', 0x2563eb, '#ffffff', () => {
      this.scene.start('CampaignScene');
    });

    makeButton(this, cx, 346, 276, 44, 'ENDLESS GRIND', 0x65a30d, '#ffffff', () => {
      this.scene.start('GameScene', { mode: 'endless' });
    });

    makeButton(this, cx - 70, 404, 134, 42, 'LEADERBOARD', 0xd97706, '#ffffff', () => {
      this.scene.start('LeaderboardScene');
    }, '12px');

    makeButton(this, cx + 70, 404, 134, 42, 'GLOBAL CHAT', 0x0284c7, '#ffffff', () => {
      this.scene.start('GlobalChatScene');
    }, '12px');

    const reqBadge = save.friendRequests.length > 0 ? ` (${save.friendRequests.length})` : '';
    makeButton(this, cx - 70, 458, 134, 42, `PROFILE/FRIENDS${reqBadge}`, 0x475569, '#ffffff', () => {
      this.scene.start('ProfileScene');
    }, '10px');

    makeButton(this, cx + 70, 458, 134, 42, 'CUSTOM SHOP', 0xea580c, '#ffffff', () => {
      this.scene.start('ShopScene');
    }, '12px');

    const accountBtnLabel = save.profile.authMode === 'guest'
      ? 'LINK GOOGLE / EMAIL ACCOUNT'
      : `SIGN OUT (${save.profile.authMode.toUpperCase()})`;
    makeButton(this, cx, 514, 276, 40, accountBtnLabel, save.profile.authMode === 'guest' ? 0x1d4ed8 : 0x991b1b, '#ffffff', async () => {
      if (save.profile.authMode === 'guest') {
        this.scene.start('LoginScene', { forceStay: true });
      } else {
        if (sbClient) await sbClient.auth.signOut();
        save.profile.authMode = 'none';
        save.profile.id = '';
        save.profile.username = '';
        save.profile.email = '';
        writeSave(save);
        this.scene.start('LoginScene', { forceStay: true });
      }
    }, '12px');

    makeButton(this, cx - 64, 568, 146, 36, 'CONTROLS & PREFS', 0x334155, '#fef08a', () => {
      this.scene.start('PrefsScene');
    }, '11px');

    const muteLabel = synth.muted ? 'AUDIO: OFF' : 'AUDIO: ON';
    makeButton(this, cx + 76, 568, 122, 36, muteLabel, 0x334155, '#fef08a', () => {
      synth.muted = !synth.muted;
      this.scene.restart();
    }, '11px');
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 3. MULTIPLAYER ARENA LOBBY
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

    this.add.text(cx, 30, '1v1 ARENA LOBBY', {
      fontFamily: 'monospace', fontSize: '21px', fontStyle: 'bold', color: '#facc15', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    const rank = getRankBadge(save.profile.mmr);
    const wr = getWinRate(save.profile.wins, save.profile.losses);
    this.add.text(cx, 56, `${save.profile.username} • ${rank.title} (${save.profile.mmr} MMR • ${wr} WR)`, {
      fontFamily: 'monospace', fontSize: '11px', color: rank.color
    }).setOrigin(0.5);

    const queues: { id: PvpQueue; label: string; color: number }[] = [
      { id: 'casual', label: 'CASUAL', color: 0x65a30d },
      { id: 'ranked', label: 'RANKED', color: 0x7c3aed },
      { id: 'arcade', label: 'ARCADE', color: 0xd97706 }
    ];

    queues.forEach((q, idx) => {
      const bx = cx - 104 + idx * 104;
      const isSel = this.selectedQueue === q.id;
      makeButton(this, bx, 100, 98, 40, q.label, isSel ? q.color : 0x334155, isSel ? '#ffffff' : '#cbd5e1', () => {
        this.selectedQueue = q.id;
        this.scene.restart();
      }, '12px');
    });

    const pod = this.add.graphics();
    drawConsoleFrame(pod, 18, 130, this.scale.width - 36, 198, 0xf59e0b, 26, 12);

    this.add.text(cx, 143, `${this.selectedQueue.toUpperCase()} ARENA ROOM`, {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff', stroke: '#78350f', strokeThickness: 2
    }).setOrigin(0.5);

    const descMap: Record<PvpQueue, string> = {
      casual: 'Standard rules • Zero MMR risk • +50 Gold',
      ranked: 'MMR & Winrate Ladder • +25 MMR & +2 DIA',
      arcade: 'Random Chaos Mutator (Hyper Grav, Fog, Sudden Death!)'
    };
    this.queueDescTxt = this.add.text(cx, 174, descMap[this.selectedQueue], {
      fontFamily: 'monospace', fontSize: '10px', color: '#fef08a', align: 'center', wordWrap: { width: 300 }
    }).setOrigin(0.5);

    const codeTxt = this.add.text(cx, 212, `[ ${this.roomCode} ]`, {
      fontFamily: 'monospace', fontSize: '28px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);

    makeButton(this, cx, 256, 210, 32, 'GENERATE NEW CODE', 0x475569, '#fef08a', () => {
      this.roomCode = String(Math.floor(1000 + Math.random() * 9000));
      codeTxt.setText(`[ ${this.roomCode} ]`);
    }, '11px');

    this.statusTxt = this.add.text(cx, 304, `Ready for ${this.selectedQueue.toUpperCase()} matchmaking`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#84cc16', align: 'center'
    }).setOrigin(0.5);

    const joinColor = this.selectedQueue === 'ranked' ? 0x7c3aed : this.selectedQueue === 'arcade' ? 0xd97706 : 0x65a30d;
    makeButton(this, cx, 366, 276, 50, `FIND ${this.selectedQueue.toUpperCase()} MATCH`, joinColor, '#ffffff', () => {
      this.joinOnlineRoom();
    });

    makeButton(this, cx, 430, 276, 46, `SOLO ${this.selectedQueue.toUpperCase()} vs AI BOT`, 0x0284c7, '#ffffff', () => {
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
    }, '13px');

    makeButton(this, cx - 70, 492, 132, 38, 'LEADERBOARD', 0xd97706, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('LeaderboardScene');
    }, '11px');

    makeButton(this, cx + 70, 492, 132, 38, 'GLOBAL CHAT', 0x0284c7, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('GlobalChatScene');
    }, '11px');

    makeButton(this, cx, 558, 180, 42, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.cleanupChannel();
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }

  startMatch(oppName: string, oppMmr: number, mutator?: ArcadeMutator) {
    if (this.matched) return;
    this.matched = true;
    const save = loadSave();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.statusTxt.setText(`MATCHED vs ${oppName} (${oppMmr} MMR)!`).setColor('#84cc16');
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
      this.statusTxt.setText('Add Supabase CDN tag in index.html\nor play vs AI Bot below!').setColor('#f43f5e');
      return;
    }
    this.cleanupChannel();
    this.matched = false;
    this.statusTxt.setText(`Searching ${this.selectedQueue.toUpperCase()} Room ${this.roomCode}...`).setColor('#facc15');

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
          this.statusTxt.setText(`${this.selectedQueue.toUpperCase()} #${this.roomCode} — Waiting for P2...`).setColor('#38bdf8');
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

    this.add.text(cx, 30, 'GLOBAL MMR LEADERBOARD', {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#facc15', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);
    this.statusTxt = this.add.text(cx, 56, 'Syncing live rankings...', { fontFamily: 'monospace', fontSize: '11px', color: '#84cc16' }).setOrigin(0.5);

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

    makeButton(this, cx, 635, 180, 42, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  async fetchCloudLeaderboard(myName: string) {
    if (!sbClient) {
      this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#fef08a');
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
        this.statusTxt.setText('LIVE CLOUD LEADERBOARD').setColor('#84cc16');
        this.renderRows(merged, myName);
      } else {
        this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#fef08a');
      }
    } catch {
      this.statusTxt.setText('SEASON 1 ARENA STANDINGS').setColor('#fef08a');
    }
  }

  renderRows(list: { username: string; mmr: number; wins: number; losses: number }[], myName: string) {
    const map = new Map<string, { username: string; mmr: number; wins: number; losses: number }>();
    list.forEach(item => map.set(item.username, item));
    const sorted = Array.from(map.values()).sort((a, b) => b.mmr - a.mmr).slice(0, 8);

    const cx = this.scale.width / 2;
    sorted.forEach((row, idx) => {
      const y = 104 + idx * 60;
      const isMe = row.username === myName;
      const rank = getRankBadge(row.mmr);
      const wr = getWinRate(row.wins, row.losses);

      const podColor = isMe ? 0x84cc16 : idx === 0 ? 0xf59e0b : 0xd97706;
      const card = this.add.graphics();
      drawConsoleFrame(card, cx - 164, y - 24, 328, 50, podColor, 0, 10);

      this.add.text(cx - 148, y + 1, `#${idx + 1}`, {
        fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: idx === 0 ? '#facc15' : '#fef08a'
      }).setOrigin(0, 0.5);

      this.add.text(cx - 114, y - 7, `${row.username}${isMe ? ' (YOU)' : ''}`, {
        fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: isMe ? '#84cc16' : '#ffffff'
      }).setOrigin(0, 0.5);

      this.add.text(cx - 114, y + 10, `${rank.title} • ${row.wins}W-${row.losses}L (${wr})`, {
        fontFamily: 'monospace', fontSize: '10px', color: rank.color
      }).setOrigin(0, 0.5);

      this.add.text(cx + 148, y + 1, `${row.mmr}\nMMR`, {
        fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#facc15', align: 'right'
      }).setOrigin(1, 0.5);
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 5. REAL-TIME GLOBAL CHAT SCENE
// ==========================================
class GlobalChatScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  channel: any = null;
  messages: { sender: string; mmr: number; text: string }[] = [
    { sender: 'SYSTEM', mmr: 2000, text: 'Welcome to Global Arena Chat! Drop room codes to duel!' }
  ];
  chatTexts: any[] = [];

  constructor() { super('GlobalChatScene'); }

  create() {
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    const box = this.add.graphics();
    drawConsoleFrame(box, 14, 18, this.scale.width - 28, 432, 0xf59e0b, 32, 14);

    this.add.text(cx, 34, 'GLOBAL ARENA CHAT', {
      fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#ffffff', stroke: '#78350f', strokeThickness: 3
    }).setOrigin(0.5);

    for (let i = 0; i < 9; i++) {
      const t = this.add.text(26, 62 + i * 42, '', {
        fontFamily: 'monospace', fontSize: '11px', color: '#ffffff', wordWrap: { width: this.scale.width - 52 }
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
          this.messages.push({ sender: payload.sender, mmr: payload.mmr || 1000, text: payload.text });
          if (this.messages.length > 9) this.messages.shift();
          this.refreshChatDisplay();
          synth.sfxEmote();
        })
        .subscribe();
    }

    const presets = ['1v1 Room 1024!', 'GG Everyone!', 'Ranked Queue?', 'LF Friends!'];
    presets.forEach((msg, i) => {
      const bx = cx - 82 + (i % 2) * 164;
      const by = 476 + Math.floor(i / 2) * 40;
      makeButton(this, bx, by, 156, 32, msg, 0x334155, '#fef08a', () => {
        this.sendChatMessage(msg);
      }, '11px');
    });

    makeButton(this, cx, 566, 268, 42, 'TYPE CUSTOM MESSAGE...', 0x65a30d, '#ffffff', () => {
      openInGameInputModal(this, {
        title: 'GLOBAL ARENA CHAT',
        subtitle: 'Broadcast a message to online players',
        placeholder: 'Type message (max 60 chars)...',
        maxLength: 60,
        accentColor: 0xf59e0b,
        confirmLabel: 'SEND',
        onConfirm: (typed) => this.sendChatMessage(typed)
      });
    }, '12px');

    makeButton(this, cx, 626, 180, 40, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      if (this.channel && sbClient) sbClient.removeChannel(this.channel);
      this.scene.start('MenuScene');
    });
  }

  sendChatMessage(text: string) {
    const save = loadSave();
    if (this.channel) {
      this.channel.send({
        type: 'broadcast',
        event: 'chat_msg',
        payload: { sender: save.profile.username, mmr: save.profile.mmr, text }
      });
    } else {
      this.messages.push({ sender: save.profile.username, mmr: save.profile.mmr, text });
      if (this.messages.length > 9) this.messages.shift();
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
      txtObj.setText(`[${rank.title[0]}] ${m.sender}: ${m.text}`).setColor(m.sender === 'SYSTEM' ? '#facc15' : '#ffffff');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 6. PROFILE STATS, CUSTOM AVATAR/GIF, CREST & SOCIAL TABS SCENE
// ==========================================
class ProfileScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  activeTab: 'ALL' | 'ONLINE' | 'OFFLINE' | 'REQUESTS' = 'ALL';
  avatarOverlay: AvatarDomOverlay | null = null;

  constructor() { super('ProfileScene'); }

  create() {
    const save = loadSave();
    const p = save.profile;
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

   SocialRealtimeHub.init(
      sbClient,
      save.profile.username,
      (req) => {
        const latest = loadSave();
        if (!latest.friendRequests.some(r => r.fromName === req.fromName) &&
            !latest.friends.some(f => f.name === req.fromName)) {
          latest.friendRequests.unshift(req);
          writeSave(latest);
          synth.sfxEmote();
          const toast = this.add.text(cx, 24, `NEW FRIEND REQUEST: ${req.fromName}!`, {
            fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff',
            backgroundColor: '#15803d', padding: { x: 12, y: 6 }
          }).setOrigin(0.5).setDepth(100);
          this.tweens.add({ targets: toast, y: 42, alpha: 0, delay: 2500, duration: 400, onComplete: () => toast.destroy() });
        }
      },
      undefined,
      (acceptedFriend) => {
        const latest = loadSave();
        if (!latest.friends.some(f => f.name === acceptedFriend.name)) {
          latest.friends.push(acceptedFriend);
          writeSave(latest);
        }
        synth.sfxEmote();
        const toast = this.add.text(cx, 24, `${acceptedFriend.name} ACCEPTED YOUR REQUEST!`, {
          fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff',
          backgroundColor: '#15803d', padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setDepth(100);
        this.tweens.add({ targets: toast, y: 42, alpha: 0, delay: 2500, duration: 400, onComplete: () => toast.destroy() });
      }
    );

    const winTheme = WINDOW_FRAMES.find(w => w.id === p.windowFrame) || WINDOW_FRAMES[0];

    // --- 1. TOP PLAYER PROFILE CONSOLE WINDOW ---
    const card = this.add.graphics();
    drawConsoleFrame(card, 14, 12, this.scale.width - 28, 268, winTheme.color, 26, 14);

    this.add.text(cx, 25, 'PLAYER PROFILE', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#090d16', strokeThickness: 3
    }).setOrigin(0.5);

    // Ornate Avatar Frame + Interactive Image/GIF Upload Overlay
    const avX = 28;
    const avY = 48;
    const avSize = 58;
    drawAvatarFrameDecoration(card, avX, avY, avSize, p.avatarFrame);
    this.avatarOverlay = new AvatarDomOverlay(this, avX + 2, avY + 2, avSize - 4, p.avatarDataUrl, (dataUrl) => {
      const s = loadSave();
      s.profile.avatarDataUrl = dataUrl;
      writeSave(s);
    });

    // Dedicated Custom Rank Crest Showcase (Upper Right of Profile Card)
    const crestX = this.scale.width - 54;
    const crestY = 78;
    const badgeInfo = drawRankCrestBadge(card, crestX, crestY, p.mmr);
    this.add.text(crestX, crestY + 34, `${badgeInfo.tier}\n${p.mmr} MMR`, {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: badgeInfo.color, align: 'center'
    }).setOrigin(0.5);

    // Username, Two-Option Gender Selector (♂ / ♀ Icons Only), & Bio
    const wr = getWinRate(p.wins, p.losses);
    this.add.text(96, 46, p.username, {
      fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold', color: '#ffffff'
    });

    const isMale = p.gender !== 'female';
    makeButton(this, 114, 78, 32, 24, '♂', isMale ? 0x2563eb : 0x1e293b, isMale ? '#ffffff' : '#64748b', () => {
      save.profile.gender = 'male';
      writeSave(save);
      this.scene.restart();
    }, '14px');

    makeButton(this, 152, 78, 32, 24, '♀', !isMale ? 0xdb2777 : 0x1e293b, !isMale ? '#ffffff' : '#64748b', () => {
      save.profile.gender = 'female';
      writeSave(save);
      this.scene.restart();
    }, '14px');

    this.add.text(96, 98, `"${p.bio}"`, {
      fontFamily: 'monospace', fontSize: '10px', color: '#fef08a', wordWrap: { width: 165 }
    });

    this.add.text(28, 128, `RECORD: ${p.wins}W - ${p.losses}L (${wr} WR)  •  PEAK: ${p.peakMmr}`, {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#e2e8f0'
    });

    // Separate Customization Controls: Name, Bio, Window Frame, Avatar Frame
    makeButton(this, cx - 76, 162, 144, 28, 'EDIT DISPLAY NAME', 0x2563eb, '#ffffff', () => {
      openInGameInputModal(this, {
        title: 'EDIT DISPLAY NAME',
        subtitle: 'Max 14 characters (letters, numbers, _)',
        placeholder: 'NEW DISPLAY NAME',
        initialValue: p.username,
        maxLength: 14,
        accentColor: winTheme.color,
        confirmLabel: 'SAVE',
        onConfirm: (nextName) => {
          const clean = nextName.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase().substring(0, 14);
          if (clean.length >= 2) {
            save.profile.username = clean;
            writeSave(save);
            this.scene.restart();
          }
        }
      });
    }, '10px');

    makeButton(this, cx + 76, 162, 144, 28, 'EDIT BIO TAGLINE', 0x334155, '#fef08a', () => {
      openInGameInputModal(this, {
        title: 'EDIT PROFILE BIO',
        subtitle: 'Custom status tagline (max 32 chars)',
        placeholder: 'Enter tagline...',
        initialValue: p.bio,
        maxLength: 32,
        accentColor: winTheme.color,
        confirmLabel: 'SAVE',
        onConfirm: (bio) => {
          save.profile.bio = bio.substring(0, 32);
          writeSave(save);
          this.scene.restart();
        }
      });
    }, '10px');

    const avFrameDef = AVATAR_FRAMES.find(a => a.id === p.avatarFrame) || AVATAR_FRAMES[0];
    makeButton(this, cx - 76, 198, 144, 28, `WINDOW: ${winTheme.name.split(' ')[0]}`, winTheme.color, '#ffffff', () => {
      const nextIdx = (WINDOW_FRAMES.findIndex(w => w.id === p.windowFrame) + 1) % WINDOW_FRAMES.length;
      save.profile.windowFrame = WINDOW_FRAMES[nextIdx].id;
      writeSave(save);
      this.scene.restart();
    }, '10px');

    makeButton(this, cx + 76, 198, 144, 28, `AVATAR: ${avFrameDef.name.split(' ')[0]}`, 0x7c3aed, '#ffffff', () => {
      const nextIdx = (AVATAR_FRAMES.findIndex(a => a.id === p.avatarFrame) + 1) % AVATAR_FRAMES.length;
      save.profile.avatarFrame = AVATAR_FRAMES[nextIdx].id;
      writeSave(save);
      this.scene.restart();
    }, '10px');

    this.add.text(cx, 224, 'TAP AVATAR PORTRAIT TO UPLOAD CUSTOM IMAGE OR GIF', {
      fontFamily: 'monospace', fontSize: '9px', color: '#94a3b8'
    }).setOrigin(0.5);

    // --- 2. FRIENDS & SOCIAL TABS CONSOLE WINDOW ---
    const friendBox = this.add.graphics();
    drawConsoleFrame(friendBox, 14, 288, this.scale.width - 28, 314, winTheme.color, 32, 14);

    this.add.text(26, 304, 'SOCIAL & FRIENDS', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#090d16', strokeThickness: 3
    }).setOrigin(0, 0.5);

    makeButton(this, this.scale.width - 80, 304, 114, 24, '+ SEND REQUEST', 0x15803d, '#ffffff', () => {
      openInGameInputModal(this, {
        title: 'SEND FRIEND REQUEST',
        subtitle: 'Enter player username (max 14 chars)',
        placeholder: 'E.G. TETRA_KING',
        maxLength: 14,
        accentColor: 0x84cc16,
        confirmLabel: 'SEND',
        onConfirm: (targetName) => {
          const clean = targetName.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase().substring(0, 14);
          if (clean && clean !== p.username) {
            SocialRealtimeHub.sendFriendRequest(sbClient, p.id, p.username, p.mmr, clean);
            this.showLiveToast(`FRIEND REQUEST SENT TO ${clean}!`);
          }
        }
      });
    }, '9px');

    const reqCount = save.friendRequests.length;
    const tabs: { id: 'ALL' | 'ONLINE' | 'OFFLINE' | 'REQUESTS'; label: string }[] = [
      { id: 'ALL', label: `ALL (${save.friends.length})` },
      { id: 'ONLINE', label: 'ONLINE' },
      { id: 'OFFLINE', label: 'OFFLINE' },
      { id: 'REQUESTS', label: reqCount > 0 ? `REQ (${reqCount})` : 'REQUESTS' }
    ];

    tabs.forEach((t, idx) => {
      const tx = 58 + idx * 81;
      const isSelected = this.activeTab === t.id;
      const tabBg = isSelected ? 0x2563eb : (t.id === 'REQUESTS' && reqCount > 0 ? 0xd97706 : 0x1e293b);
      makeButton(this, tx, 340, 76, 26, t.label, tabBg, isSelected ? '#ffffff' : '#cbd5e1', () => {
        this.activeTab = t.id;
        this.scene.restart();
      }, '9px');
    });

    if (this.activeTab === 'REQUESTS') {
      if (save.friendRequests.length === 0) {
        this.add.text(cx, 465, 'No pending friend requests.\nIncoming requests appear here in real time!', {
          fontFamily: 'monospace', fontSize: '11px', color: '#94a3b8', align: 'center', lineSpacing: 5
        }).setOrigin(0.5);
      } else {
        save.friendRequests.slice(0, 4).forEach((req, idx) => {
          const ry = 384 + idx * 48;
          const rCard = this.add.graphics();
          rCard.fillStyle(0x1e293b, 0.95).fillRoundedRect(24, ry - 18, this.scale.width - 48, 38, 8);
          this.add.text(34, ry, `${req.fromName} (${req.fromMmr} MMR)`, {
            fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#fef08a'
          }).setOrigin(0, 0.5);

          makeButton(this, this.scale.width - 102, ry, 54, 24, 'ACCEPT', 0x15803d, '#ffffff', () => {
            if (!save.friends.some(f => f.name === req.fromName)) {
              save.friends.push({ id: req.fromId, name: req.fromName, mmr: req.fromMmr });
            }
            save.friendRequests = save.friendRequests.filter(r => r.fromName !== req.fromName);
            writeSave(save);
            SocialRealtimeHub.sendFriendAccepted(p.id, p.username, p.mmr, req.fromName);
            this.scene.restart();
          }, '9px');

          makeButton(this, this.scale.width - 44, ry, 48, 24, 'DENY', 0x991b1b, '#fecaca', () => {
            save.friendRequests = save.friendRequests.filter(r => r.fromName !== req.fromName);
            writeSave(save);
            this.scene.restart();
          }, '9px');
        });
      }
    } else {
      const enriched = save.friends.map(f => ({
        ...f,
        online: SocialRealtimeHub.isUserOnline(f.name)
      }));
      const filtered = this.activeTab === 'ONLINE'
        ? enriched.filter(f => f.online)
        : this.activeTab === 'OFFLINE'
          ? enriched.filter(f => !f.online)
          : enriched;

      if (filtered.length === 0) {
        this.add.text(cx, 465, `No friends in ${this.activeTab} list.`, {
          fontFamily: 'monospace', fontSize: '11px', color: '#94a3b8', align: 'center'
        }).setOrigin(0.5);
      } else {
        filtered.slice(0, 4).forEach((fr, idx) => {
          const fy = 384 + idx * 48;
          const fCard = this.add.graphics();
          fCard.fillStyle(0x1e293b, 0.92).fillRoundedRect(24, fy - 18, this.scale.width - 48, 38, 8);

          fCard.fillStyle(fr.online ? 0x22c55e : 0x64748b, 1).fillCircle(36, fy, 4.5);

          this.add.text(48, fy - 6, fr.name, {
            fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff'
          }).setOrigin(0, 0.5);

          this.add.text(48, fy + 8, `${fr.online ? 'ONLINE' : 'OFFLINE'} • ${getRankBadge(fr.mmr).title}`, {
            fontFamily: 'monospace', fontSize: '9px', color: fr.online ? '#4ade80' : '#94a3b8'
          }).setOrigin(0, 0.5);

          makeButton(this, this.scale.width - 56, fy, 56, 24, 'REMOVE', 0x991b1b, '#fecaca', () => {
            save.friends = save.friends.filter(x => x.name !== fr.name);
            writeSave(save);
            this.scene.restart();
          }, '9px');
        });
      }
    }

    makeButton(this, cx, 636, 180, 42, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  showLiveToast(msg: string) {
    const cx = this.scale.width / 2;
    const toast = this.add.text(cx, 24, msg, {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: '#ffffff',
      backgroundColor: '#15803d', padding: { x: 12, y: 6 }
    }).setOrigin(0.5).setDepth(100);
    this.tweens.add({ targets: toast, y: 40, alpha: 0, delay: 2200, duration: 400, onComplete: () => toast.destroy() });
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

    this.add.text(cx, 32, 'CAMPAIGN STAGES', {
      fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold', color: '#facc15', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    STAGES.forEach((st, idx) => {
      const y = 94 + idx * 82;
      const earned = save.stars[st.id] || 0;
      const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
      const unlocked = st.id === 1 || (save.stars[st.id - 1] || 0) >= 1;

      const label = unlocked
        ? `${st.name}  [${starStr}]\nGoal: ${st.goalLines} Lines | 3★ < ${st.star3Sec}s`
        : `LOCKED - Clear Stage ${st.id - 1}`;
      const btnBg = unlocked ? (earned === 3 ? 0x65a30d : 0xd97706) : 0x1e293b;
      makeButton(this, cx, y, 316, 66, label, btnBg, unlocked ? '#ffffff' : '#64748b', () => {
        if (unlocked) this.scene.start('GameScene', { mode: 'campaign', stage: st });
      });
    });

    makeButton(this, cx, 635, 180, 44, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 8. DUAL-CURRENCY CUSTOMIZATION SHOP
// ==========================================
class ShopScene extends Phaser.Scene {
  backdrop!: LiveCyberBackdrop;
  constructor() { super('ShopScene'); }

  create() {
    const save = loadSave();
    const cx = this.scale.width / 2;
    this.backdrop = new LiveCyberBackdrop(this, false);

    this.add.text(cx, 26, 'CUSTOMIZATION SHOP', {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#facc15', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);
    this.add.text(cx, 52, `GOLD: ${save.gold}   |   DIAMONDS: ${save.diamonds}`, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#fef08a'
    }).setOrigin(0.5);

    SHOP_ITEMS.forEach((item, idx) => {
      const y = 92 + idx * 54;
      const isUnlocked = save.unlocked.includes(item.id);
      const isEquipped = save.equipped[item.category] === item.id;

      let status = '';
      let btnColor = 0x334155;
      if (isEquipped) {
        status = 'EQUIPPED';
        btnColor = 0x65a30d;
      } else if (isUnlocked) {
        status = 'EQUIP';
        btnColor = 0x2563eb;
      } else {
        status = `${item.price} ${item.currency === 'gold' ? 'GOLD' : 'DIA'}`;
        btnColor = item.currency === 'gold' ? 0xd97706 : 0x0284c7;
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

    makeButton(this, cx, 592, 280, 34, '+500 GOLD / +25 DIA (TEST)', 0x7c3aed, '#ffffff', () => {
      save.gold += 500;
      save.diamonds += 25;
      writeSave(save);
      this.scene.restart();
    });

    makeButton(this, cx, 645, 180, 42, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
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

    this.add.text(cx, 38, 'PLAYER PREFERENCES', {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#facc15', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5);

    makeButton(this, cx, 102, 296, 46, `GHOST PIECE: ${save.prefs.ghost ? 'ON' : 'OFF'}`, save.prefs.ghost ? 0x65a30d : 0x334155, '#ffffff', () => {
      save.prefs.ghost = !save.prefs.ghost;
      writeSave(save);
      this.scene.restart();
    });

    makeButton(this, cx, 160, 296, 46, `BOARD GRID CROSSHAIRS: ${save.prefs.grid ? 'ON' : 'OFF'}`, save.prefs.grid ? 0x65a30d : 0x334155, '#ffffff', () => {
      save.prefs.grid = !save.prefs.grid;
      writeSave(save);
      this.scene.restart();
    });

    const sensLabel = save.prefs.sensitivity <= 0.75 ? 'HIGH (FAST)' : save.prefs.sensitivity >= 1.05 ? 'LOW (PRECISE)' : 'NORMAL';
    makeButton(this, cx, 218, 296, 46, `HORIZONTAL SENS: ${sensLabel}`, 0xd97706, '#ffffff', () => {
      save.prefs.sensitivity = save.prefs.sensitivity === 0.9 ? 0.72 : save.prefs.sensitivity === 0.72 ? 1.1 : 0.9;
      writeSave(save);
      this.scene.restart();
    });

    const guidePod = this.add.graphics();
    drawConsoleFrame(guidePod, 18, 266, this.scale.width - 36, 250, 0xf59e0b, 30, 14);

    this.add.text(cx, 281, 'CALIBRATED TOUCH CONTROLS', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#78350f', strokeThickness: 2
    }).setOrigin(0.5);

    this.add.text(cx, 402, '• Tap Anywhere: Rotate Piece\n• Top [ HOLD ] Pod: Swap Hold Piece\n• Drag Left/Right: Axis-Locked Move\n• Steady Drag Down: Soft Drop\n• Fast Flick Down: Hard Drop\n• 1.0s Floor Delay: Slide & Spin!', {
      fontFamily: 'monospace', fontSize: '11px', color: '#fef08a', lineSpacing: 7
    }).setOrigin(0.5);

    makeButton(this, cx, 576, 180, 44, '< BACK TO MENU', 0x991b1b, '#ffffff', () => {
      this.scene.start('MenuScene');
    });
  }

  update(_: number, delta: number) {
    this.backdrop.update(delta, this.scale.width, this.scale.height);
  }
}

// ==========================================
// 10. CONSOLE ARCADE 60–90 FPS GAMEPLAY SCENE
// ==========================================
class GameScene extends Phaser.Scene {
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
  allClears = 0;
  score = 0;
  level = 1;
  elapsedSec = 0;
  combo = 0;
  b2b = false;

  bag: string[] = [];
  nextQueue: string[] = [];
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

  bgGfx!: any;
  starsBg: { x: number; y: number; r: number; speed: number; alpha: number; color: number }[] = [];
  flashingRows: number[] = [];
  flashAlpha = 0;
  mascotBounce = 0;
  animTime = 0;

  boardGfx!: any;
  uiGfx!: any;
  bannerText!: any;
  subBannerText!: any;
  holdBtnTxt!: any;

  valAllClear!: any;
  valLines!: any;
  valLevel!: any;
  valTime!: any;
  valScore!: any;
  valBest!: any;
  statusPillTxt!: any;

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
    this.save = loadSave();
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.offsetX = Math.round((this.scale.width - COLS * CELL) / 2);
    this.offsetY = 122;

    this.linesCleared = 0;
    this.allClears = 0;
    this.score = 0;
    this.level = 1;
    this.elapsedSec = 0;
    this.combo = 0;
    this.b2b = false;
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
    this.flashingRows = [];
    this.flashAlpha = 0;
    this.mascotBounce = 0;
    this.animTime = 0;

    if (this.stage) this.dropInterval = this.stage.speedMs;
    else if (this.mode === 'multiplayer' && this.pvpQueue === 'arcade' && this.arcadeMutator === 'HYPER_GRAVITY') {
      this.dropInterval = 300;
    } else {
      this.dropInterval = 680;
    }

    if (!this.textures.exists('spark')) {
      const gfx = this.make.graphics({ x: 0, y: 0, add: false });
      gfx.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 8);
      gfx.generateTexture('spark', 8, 8);
    }

    this.bgGfx = this.add.graphics().setDepth(-10);
    this.starsBg = [];
    const starColors = [0xffffff, 0x38bdf8, 0xfacc15, 0xa855f7];
    for (let i = 0; i < 42; i++) {
      this.starsBg.push({
        x: Math.random() * this.scale.width,
        y: Math.random() * this.scale.height,
        r: 0.8 + Math.random() * 1.8,
        speed: 4 + Math.random() * 10,
        alpha: 0.25 + Math.random() * 0.65,
        color: starColors[i % starColors.length]
      });
    }

    this.uiGfx = this.add.graphics().setDepth(1);
    this.boardGfx = this.add.graphics().setDepth(2);

    const exitBtn = makeButton(this, 42, 24, 68, 26, '< EXIT', 0x991b1b, '#fecaca', () => {
      this.leaveMultiplayer();
      this.scene.start('MenuScene');
    }, '11px');
    exitBtn.g.setDepth(5);
    exitBtn.txt.setDepth(6);
    exitBtn.zone.setDepth(7);

    this.statusPillTxt = this.add.text(this.scale.width - 12, 24, '', {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold', color: '#facc15'
    }).setOrigin(1, 0.5).setDepth(5);

    const holdBoxX = this.offsetX + 4;
    const nextBoxX = this.offsetX + 106;
    this.add.text(holdBoxX + 46, 52, 'HOLD', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#f43f5e', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5).setDepth(5);

    this.add.text(nextBoxX + 54, 52, 'NEXT', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#f43f5e', stroke: '#ffffff', strokeThickness: 2
    }).setOrigin(0.5).setDepth(5);

    const holdZone = this.add.zone(holdBoxX + 46, 82, 92, 62).setInteractive({ useHandCursor: true }).setDepth(8);
    holdZone.on('pointerdown', (_p: any, _lx: number, _ly: number, ev: any) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (!this.gameOver) this.holdPiece();
    });
    this.holdBtnTxt = this.add.text(holdBoxX + 46, 108, 'TAP TO HOLD', {
      fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: '#fef08a'
    }).setOrigin(0.5).setDepth(5);

    const podFontLabel = { fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#fef08a', stroke: '#78350f', strokeThickness: 2 };
    const podFontVal = { fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#ffffff' };

    const leftPodX = 32;
    this.add.text(leftPodX, 412, 'ALL CLEAR', podFontLabel).setOrigin(0.5).setDepth(5);
    this.valAllClear = this.add.text(leftPodX, 431, '0', podFontVal).setOrigin(0.5).setDepth(5);

    this.add.text(leftPodX, 466, 'LINES', podFontLabel).setOrigin(0.5).setDepth(5);
    this.valLines = this.add.text(leftPodX, 485, '0', podFontVal).setOrigin(0.5).setDepth(5);

    this.add.text(leftPodX, 520, 'LEVEL', podFontLabel).setOrigin(0.5).setDepth(5);
    this.valLevel = this.add.text(leftPodX, 539, '1', podFontVal).setOrigin(0.5).setDepth(5);

    const rightPodX = this.scale.width - 32;
    this.add.text(rightPodX, 412, 'TIME', podFontLabel).setOrigin(0.5).setDepth(5);
    this.valTime = this.add.text(rightPodX, 431, '00:00', { ...podFontVal, fontSize: '11px' }).setOrigin(0.5).setDepth(5);

    this.add.text(rightPodX, 466, 'SCORE', podFontLabel).setOrigin(0.5).setDepth(5);
    this.valScore = this.add.text(rightPodX, 485, '0', { ...podFontVal, fontSize: '11px' }).setOrigin(0.5).setDepth(5);

    const thirdRightLabel = this.mode === 'multiplayer' ? 'RIVAL' : 'HI-SCORE';
    this.add.text(rightPodX, 520, thirdRightLabel, podFontLabel).setOrigin(0.5).setDepth(5);
    this.valBest = this.add.text(rightPodX, 539, this.mode === 'multiplayer' ? (this.isBot ? '100%' : 'LIVE') : `${this.save.profile.hiScore}`, { ...podFontVal, fontSize: '11px' }).setOrigin(0.5).setDepth(5);

    this.subBannerText = this.add.text(this.scale.width / 2, this.offsetY + 215, '', {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#fde047', align: 'center',
      stroke: '#7f1d1d', strokeThickness: 4
    }).setOrigin(0.5).setAlpha(0).setDepth(16);

    this.bannerText = this.add.text(this.scale.width / 2, this.offsetY + 245, '', {
      fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold', color: '#ffffff', align: 'center',
      stroke: '#be185d', strokeThickness: 6
    }).setOrigin(0.5).setAlpha(0).setDepth(16);

    if (this.mode === 'multiplayer' && this.pvpQueue === 'arcade' && this.arcadeMutator) {
      const mDef = ARCADE_MUTATORS.find(m => m.id === this.arcadeMutator);
      if (mDef) this.showBanner(mDef.label, '#facc15', 'ARCADE CHAOS');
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
            this.showFloatingEmote(`${this.opponentId}: "${payload.text}"`, '#38bdf8');
          } else if (payload.type === 'friend_req') {
            this.showFloatingEmote(`${this.opponentId} SENT A FRIEND REQUEST!`, '#84cc16');
          } else if (payload.type === 'rematch_req') {
            this.oppRematchReady = true;
            this.checkRematchStart();
          }
        })
        .subscribe();
    }

    this.nextQueue = [];
    for (let i = 0; i < 5; i++) {
      this.nextQueue.push(this.drawFromBag());
    }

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
    else this.showBanner(`+${lines} GARBAGE`, '#f43f5e', 'INCOMING ATTACK!');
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
      backgroundColor: '#090d16',
      padding: { x: 12, y: 6 },
      stroke: '#f59e0b',
      strokeThickness: 2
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
        this.rematchStatusTxt.setText('BOTH READY! STARTING ROUND...').setColor('#84cc16');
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

    this.save.profile.totalLines += this.linesCleared;
    if (this.score > this.save.profile.hiScore) {
      this.save.profile.hiScore = this.score;
    }

    let mmrDelta = 0;
    let rewardLine = '';

    if (this.pvpQueue === 'ranked') {
      const diff = this.opponentMmr - this.save.profile.mmr;
      if (didWin) {
        mmrDelta = Math.max(16, Math.min(35, Math.round(25 + diff * 0.04)));
        this.save.profile.mmr += mmrDelta;
        this.save.profile.peakMmr = Math.max(this.save.profile.peakMmr, this.save.profile.mmr);
        this.save.profile.wins += 1;
        this.save.gold += 100;
        this.save.diamonds += 2;
        rewardLine = `+${mmrDelta} MMR (${this.save.profile.mmr})  |  +100 GOLD & +2 DIA`;
      } else {
        mmrDelta = -Math.max(14, Math.min(28, Math.round(20 - diff * 0.03)));
        this.save.profile.mmr = Math.max(100, this.save.profile.mmr + mmrDelta);
        this.save.profile.losses += 1;
        rewardLine = `${mmrDelta} MMR (${this.save.profile.mmr})  |  WINRATE: ${getWinRate(this.save.profile.wins, this.save.profile.losses)}`;
      }
    } else {
      if (didWin) {
        this.save.gold += this.pvpQueue === 'arcade' ? 80 : 50;
        this.save.diamonds += this.pvpQueue === 'arcade' ? 1 : 0;
        rewardLine = this.pvpQueue === 'arcade' ? '+80 GOLD & +1 DIA (ARCADE)' : '+50 GOLD (CASUAL)';
      } else {
        rewardLine = `${this.pvpQueue.toUpperCase()} MATCH COMPLETE`;
      }
    }
    writeSave(this.save);

    if (didWin) {
      synth.sfxWinFanfare();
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
    dim.fillStyle(0x050814, 0.86).fillRect(0, 0, this.scale.width, this.scale.height);

    const cardW = 328;
    const cardH = 442;
    const card = this.add.graphics().setDepth(26);
    drawConsoleFrame(card, cx - cardW / 2, cy - cardH / 2 + 10, cardW, cardH, didWin ? 0xf59e0b : 0xdc2626, 30, 16);

    this.add.text(cx, cy - cardH / 2 + 25, 'MATCH RESULTS', {
      fontFamily: 'monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#090d16',
      strokeThickness: 2
    }).setOrigin(0.5).setDepth(30);

    const titleTxt = this.add.text(cx, cy - 156, didWin ? 'YOU WIN!' : 'YOU LOSE', {
      fontFamily: 'monospace',
      fontSize: '40px',
      fontStyle: 'bold',
      color: didWin ? '#facc15' : '#f43f5e',
      stroke: '#ffffff',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(30).setScale(0.2);

    this.tweens.add({ targets: titleTxt, scale: 1, duration: 420, ease: 'Back.easeOut' });

    const subStr = `${this.pvpQueue.toUpperCase()} vs ${this.opponentId}\n${rewardLine}`;
    this.add.text(cx, cy - 102, subStr, {
      fontFamily: 'monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: didWin ? '#84cc16' : '#fca5a5',
      align: 'center',
      lineSpacing: 5
    }).setOrigin(0.5).setDepth(30);

    this.add.text(cx, cy - 64, `LINES: ${this.linesCleared}  |  SCORE: ${this.score}`, {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#fef08a'
    }).setOrigin(0.5).setDepth(30);

    this.add.text(cx, cy - 40, 'SEND QUICK MESSAGE:', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#94a3b8'
    }).setOrigin(0.5).setDepth(30);

    const emotes = ['GG!', 'TOO EZ!', 'CLOSE!', 'AGAIN!'];
    emotes.forEach((msg, idx) => {
      const ex = cx - 114 + idx * 76;
      const btn = makeButton(this, ex, cy - 14, 70, 30, msg, 0x334155, '#fef08a', () => {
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
      color: '#fef08a'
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

    const alreadyFriend = this.save.friends.some(f => f.name === this.opponentId);
    const friendLabel = alreadyFriend ? `FRIEND ADDED (${this.opponentId}) ✓` : `SEND FRIEND REQUEST (${this.opponentId})`;
    const friendBtn = makeButton(
      this,
      cx,
      cy + 112,
      260,
      40,
      friendLabel,
      alreadyFriend ? 0x65a30d : 0xd97706,
      '#ffffff',
      () => {
        if (!this.save.friends.some(f => f.name === this.opponentId)) {
          SocialRealtimeHub.sendFriendRequest(sbClient, p.id, p.username, p.mmr, clean);
          friendBtn.txt.setText(`REQUEST SENT (${this.opponentId}) ✓`);
          this.showFloatingEmote(`REQUEST SENT TO ${this.opponentId}!`, '#84cc16');
          if (this.channel && !this.isBot) {
            this.channel.send({
              type: 'broadcast',
              event: 'pvp_event',
              payload: { sender: this.playerId, type: 'friend_req' }
            });
          }
        }
      },
      '11px'
    );
    friendBtn.g.setDepth(30);
    friendBtn.txt.setDepth(31);
    friendBtn.zone.setDepth(32);

    const exitModalBtn = makeButton(this, cx, cy + 166, 260, 40, 'EXIT TO MENU', 0x991b1b, '#ffffff', () => {
      this.leaveMultiplayer();
      this.scene.start('MenuScene');
    }, '13px');
    exitModalBtn.g.setDepth(30);
    exitModalBtn.txt.setDepth(31);
    exitModalBtn.zone.setDepth(32);
  }

  getEquippedColor(category: 'block' | 'frame' | 'trail'): number {
    const id = this.save.equipped[category];
    return SHOP_ITEMS.find(i => i.id === id)?.color ?? 0xf59e0b;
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
    this.softDropping = false;
    this.gestureAxis = 'NONE';
    this.lockDelayTimer = 0;
    this.lockMoveResets = 0;

    if (forcedKey) {
      this.currKey = forcedKey;
    } else if (this.nextIsOmniDot) {
      this.currKey = 'DOT';
      this.nextIsOmniDot = false;
    } else {
      this.currKey = this.nextQueue.shift() || this.drawFromBag();
      while (this.nextQueue.length < 5) {
        this.nextQueue.push(this.drawFromBag());
      }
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
      this.holdBtnTxt.setText('TAP TO HOLD').setColor('#fef08a').setAlpha(1);
    } else {
      this.holdBtnTxt.setText('LOCKED').setColor('#64748b').setAlpha(0.7);
    }
  }

  registerFloorAdjustment() {
    if (this.collides(this.currX, this.currY + 1, this.currMatrix) && this.lockMoveResets < this.MAX_LOCK_RESETS) {
      this.lockDelayTimer = 0;
      this.lockMoveResets++;
    }
  }

  handleTopOut() {
    if (this.score > this.save.profile.hiScore) {
      this.save.profile.hiScore = this.score;
      writeSave(this.save);
    }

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
      this.b2b = false;
      this.score = 0;
      this.linesCleared = 0;
      this.level = 1;
      this.freezeTimer = this.fogTimer = this.invertTimer = 0;
      this.showBanner('BOARD RESET!', '#f43f5e');
    }
  }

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

      if (this.gestureAxis === 'NONE') {
        if (Math.abs(totalDx) >= 14 || Math.abs(totalDy) >= 14) {
          if (totalDy > 16 && Math.abs(totalDy) > Math.abs(totalDx) * 1.15) {
            this.gestureAxis = 'V';
          } else if (Math.abs(totalDx) >= 14) {
            this.gestureAxis = 'H';
            lastMoveX = startX;
          }
        }
      }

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

      if (this.gestureAxis === 'V') {
        this.softDropping = totalDy > 38;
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

      if (this.gestureAxis === 'V' && totalDy > 58 && velocityY > 0.68) {
        this.gestureAxis = 'NONE';
        this.hardDrop();
        return;
      }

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
    const dist = this.currY - startDropY;
    if (dist > 0) {
      this.score += dist * 2;
      const trailColor = this.save.equipped.trail === 'trail_std' ? this.currColor : this.getEquippedColor('trail');
      const trail = this.add.graphics().setDepth(4);
      trail.fillStyle(trailColor, 0.34);
      trail.fillRect(
        this.offsetX + this.currX * CELL,
        this.offsetY + startDropY * CELL,
        this.currMatrix[0].length * CELL,
        (dist + 1) * CELL
      );
      this.tweens.add({ targets: trail, alpha: 0, duration: 220, onComplete: () => trail.destroy() });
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
    const twistRate = (this.mode === 'multiplayer' && this.pvpQueue === 'arcade' && this.arcadeMutator === 'TWIST_OVERLOAD') ? 0.65 : 0.28;
    const spawnTwist = Math.random() < twistRate;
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
    const fullRows: number[] = [];
    const triggeredTwists: TwistType[] = [];

    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].every(cell => cell !== null)) {
        fullRows.push(r);
        for (const cell of this.board[r]) {
          if (cell?.twist) triggeredTwists.push(cell.twist);
        }
      }
    }

    const cleared = fullRows.length;
    if (cleared > 0) {
      this.flashingRows = [...fullRows];
      this.flashAlpha = 1;
      this.mascotBounce = 1;

      fullRows.forEach(r => {
        const p = this.add.particles(this.offsetX + (COLS * CELL) / 2, this.offsetY + r * CELL + CELL / 2, 'spark', {
          speed: { min: 70, max: 220 },
          scale: { start: 1.2, end: 0 },
          lifespan: 420,
          tint: [0xffffff, 0xfacc15, 0x00f0f0],
          quantity: 14
        }).setDepth(12);
        this.time.delayedCall(450, () => p.destroy());
      });

      for (let i = fullRows.length - 1; i >= 0; i--) {
        this.board.splice(fullRows[i], 1);
      }
      for (let i = 0; i < cleared; i++) {
        this.board.unshift(Array(COLS).fill(null));
      }

      this.linesCleared += cleared;
      this.level = 1 + Math.floor(this.linesCleared / 10);
      this.combo++;
      synth.sfxClear(this.combo);

      const basePts = [0, 100, 300, 500, 800][cleared] || 800;
      const isQuad = cleared >= 4;
      const b2bMult = (isQuad && this.b2b) ? 1.5 : 1;
      this.score += Math.round(basePts * this.level * b2bMult) + (this.combo - 1) * 50;

      if (this.score > this.save.profile.hiScore) {
        this.save.profile.hiScore = this.score;
        writeSave(this.save);
      }

      const boardEmpty = this.board.every(row => row.every(c => c === null));
      if (boardEmpty) {
        this.allClears++;
        this.score += 1200 * this.level;
        this.showBanner('ALL CLEAR!', '#00f0f0', '+1200 BONUS');
      } else if (isQuad) {
        this.showBanner('QUAD CLEAR!', '#f43f5e', this.b2b ? 'BACK-TO-BACK' : undefined);
      } else if (this.combo >= 3) {
        this.showBanner(`${this.combo}x COMBO!`, '#facc15', this.b2b ? 'BACK-TO-BACK' : undefined);
      }

      if (isQuad) this.b2b = true;
      else if (cleared < 4) this.b2b = false;

      if (this.mode === 'multiplayer' && (cleared >= 2 || this.combo >= 3)) {
        let garbageCount = cleared >= 4 ? 4 : cleared >= 2 ? cleared - 1 : 1;
        if (this.pvpQueue === 'arcade' && this.arcadeMutator === 'HYPER_GRAVITY') garbageCount *= 2;
        const debuff: TwistType | undefined = Math.random() < 0.25 ? (Math.random() < 0.5 ? 'FOG' : 'INVERT') : undefined;
        this.sendMultiplayerAttack(garbageCount, debuff);
        if (!isQuad && !boardEmpty) this.showBanner(`+${garbageCount} GARBAGE`, '#c084fc', 'ATTACK SENT!');
      }

      if (cleared >= 4 || this.combo >= 4) {
        this.triggerComboBurst();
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
    this.save.profile.totalLines += this.linesCleared;
    writeSave(this.save);

    const starIcons = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    this.showBanner(`STAGE CLEAR!\n${starIcons}`, '#facc15', `+${goldAward} GOLD${diaAward ? ` +${diaAward} DIA` : ''}`);
    this.time.delayedCall(2600, () => this.scene.start('CampaignScene'));
  }

  activateTwist(twist: TwistType) {
    if (twist === 'LASER') {
      synth.sfxPowerUp();
      this.board.splice(ROWS - 2, 2);
      this.board.unshift(Array(COLS).fill(null), Array(COLS).fill(null));
      this.linesCleared += 2;
      this.showBanner('LASER ROW!', '#00f0f0', 'POWER-UP');
    } else if (twist === 'FREEZE') {
      synth.sfxPowerUp();
      this.freezeTimer = 7000;
      this.showBanner('TIME FREEZE!', '#38bdf8', 'POWER-UP');
    } else if (twist === 'OMNIDOT') {
      synth.sfxPowerUp();
      this.nextIsOmniDot = true;
      this.showBanner('1x1 OMNI-DOT!', '#facc15', 'POWER-UP');
    } else if (twist === 'FOG') {
      synth.sfxPowerDown();
      this.fogTimer = 6000;
      this.showBanner('FOG OF WAR!', '#f43f5e', 'POWER-DOWN');
    } else if (twist === 'INVERT') {
      synth.sfxPowerDown();
      this.invertTimer = 6000;
      this.showBanner('INVERTED SWIPE!', '#a855f7', 'POWER-DOWN');
    }
  }

  triggerComboBurst() {
    this.cameras.main.shake(170, 0.011);
    if (this.mode === 'endless' && Math.random() < 0.25) {
      const bonus = Phaser.Math.Between(12, 28);
      this.save.gold += bonus;
      writeSave(this.save);
      this.showBanner(`+${bonus} GOLD!`, '#facc15', 'BONUS DROP');
    }
  }

  showBanner(mainText: string, color: string, subText?: string) {
    this.bannerText.setText(mainText).setColor(color).setAlpha(1).setScale(0.75);
    this.tweens.killTweensOf(this.bannerText);
    this.tweens.add({ targets: this.bannerText, scale: 1.08, alpha: 0, duration: 1250, ease: 'Back.easeOut' });

    if (subText) {
      this.subBannerText.setText(subText).setAlpha(1).setScale(0.85);
      this.tweens.killTweensOf(this.subBannerText);
      this.tweens.add({ targets: this.subBannerText, scale: 1.05, alpha: 0, duration: 1250, ease: 'Back.easeOut' });
    }
  }

  update(_: number, delta: number) {
    this.animTime += delta / 1000;
    this.drawCosmicBackdrop(delta);

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - delta / 220);
    }
    if (this.mascotBounce > 0) {
      this.mascotBounce = Math.max(0, this.mascotBounce - delta / 550);
    }

    if (this.gameOver) return;
    this.elapsedSec += delta / 1000;

    if (this.mode === 'multiplayer' && this.pvpQueue === 'arcade') {
      this.arcadeCycleTimer += delta;
      if (this.arcadeMutator === 'MIRROR_CURSE' && this.arcadeCycleTimer >= 15000) {
        this.arcadeCycleTimer = 0;
        this.invertTimer = 4000;
        this.showBanner('CONTROLS INVERTED!', '#a855f7', 'MIRROR CURSE');
      } else if (this.arcadeMutator === 'SUDDEN_DEATH' && this.arcadeCycleTimer >= 12000) {
        this.arcadeCycleTimer = 0;
        this.receiveGarbage(1);
      }
    }

    if (this.mode === 'multiplayer' && this.isBot) {
      this.botAttackTimer += delta;
      if (this.botAttackTimer >= 11000) {
        this.botAttackTimer = 0;
        this.receiveGarbage(Phaser.Math.Between(1, 2));
      }
    }

    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - delta);
    if (this.fogTimer > 0) this.fogTimer = Math.max(0, this.fogTimer - delta);
    if (this.invertTimer > 0) this.invertTimer = Math.max(0, this.invertTimer - delta);

    this.valAllClear.setText(`${this.allClears}`);
    this.valLines.setText(this.mode === 'campaign' && this.stage ? `${this.linesCleared}/${this.stage.goalLines}` : `${this.linesCleared}`);
    this.valLevel.setText(`${this.level}`);

    const mins = String(Math.floor(this.elapsedSec / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedSec % 60)).padStart(2, '0');
    this.valTime.setText(`${mins}:${secs}`);
    this.valScore.setText(`${this.score}`);
    if (this.mode === 'multiplayer') {
      this.valBest.setText(this.isBot ? `${this.botHp}%` : `${this.opponentMmr}`);
    } else {
      this.valBest.setText(`${this.save.profile.hiScore}`);
    }

    if (this.freezeTimer > 0) this.statusPillTxt.setText(`FREEZE ${(this.freezeTimer / 1000).toFixed(1)}s`).setColor('#38bdf8');
    else if (this.invertTimer > 0) this.statusPillTxt.setText(`INVERT ${(this.invertTimer / 1000).toFixed(1)}s`).setColor('#c084fc');
    else if (this.fogTimer > 0) this.statusPillTxt.setText(`FOG ${(this.fogTimer / 1000).toFixed(1)}s`).setColor('#f43f5e');
    else if (this.mode === 'multiplayer') {
      this.statusPillTxt.setText(`${this.pvpQueue.toUpperCase()} vs ${this.opponentId}`).setColor('#facc15');
    } else if (this.mode === 'campaign' && this.stage) {
      this.statusPillTxt.setText(`${this.stage.name}`).setColor('#38bdf8');
    } else {
      this.statusPillTxt.setText(`GOLD: ${this.save.gold}`).setColor('#facc15');
    }

    const isGrounded = this.collides(this.currX, this.currY + 1, this.currMatrix);

    if (isGrounded) {
      this.lockDelayTimer += delta;
      if (this.lockDelayTimer >= this.LOCK_DELAY_MS) {
        this.lockPiece();
      }
    } else {
      this.lockDelayTimer = 0;
      if (this.freezeTimer === 0 || this.softDropping) {
        this.dropTimer += delta;
        const speed = this.softDropping ? 95 : Math.max(140, this.dropInterval - (this.level - 1) * 32);
        if (this.dropTimer >= speed) {
          this.dropTimer = 0;
          this.currY++;
        }
      }
    }

    this.drawConsoleArcadeHUD();
    this.drawBoard();
  }

  drawCosmicBackdrop(delta: number) {
    const dt = delta / 1000;
    const w = this.scale.width;
    const h = this.scale.height;
    this.bgGfx.clear();

    this.bgGfx.fillStyle(0x050814, 1).fillRect(0, 0, w, h);
    this.bgGfx.fillStyle(0x0b152c, 0.55).fillCircle(w * 0.5, h * 0.42, 220);

    for (const s of this.starsBg) {
      s.y -= s.speed * dt;
      if (s.y < -6) {
        s.y = h + 6;
        s.x = Math.random() * w;
      }
      const pulse = 0.65 + Math.sin(this.animTime * 2.5 + s.x) * 0.35;
      this.bgGfx.fillStyle(s.color, s.alpha * pulse);
      this.bgGfx.fillCircle(s.x, s.y, s.r);
    }
  }

  drawConsolePod(x: number, y: number, w: number, h: number, borderCol = 0xf59e0b) {
    this.uiGfx.fillStyle(0x000000, 0.5).fillRoundedRect(x - w / 2 + 2, y - h / 2 + 3, w, h, 8);
    this.uiGfx.fillStyle(borderCol, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 8);
    this.uiGfx.fillStyle(0x0a0f1d, 1).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 16, w - 6, h - 19, 5);
    this.uiGfx.lineStyle(1, 0xfef08a, 0.7).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 8);
  }

  drawConsoleArcadeHUD() {
    this.uiGfx.clear();

    const boardW = COLS * CELL;
    const boardH = ROWS * CELL;
    const holdBoxX = this.offsetX + 4;
    const nextBoxX = this.offsetX + 106;

    this.uiGfx.fillStyle(0xf59e0b, 1).fillRoundedRect(holdBoxX, 44, 92, 72, 10);
    this.uiGfx.lineStyle(2, 0xfef08a, 0.9).strokeRoundedRect(holdBoxX, 44, 92, 72, 10);
    this.uiGfx.fillStyle(0x090d16, 1).fillRoundedRect(holdBoxX + 6, 60, 80, 40, 6);
    this.drawMiniMatrix(holdBoxX + 6, 60, 80, 40, this.holdKey, 12);

    const queueX = this.offsetX + boardW + 6;
    this.uiGfx.fillStyle(0x84cc16, 1).fillRoundedRect(nextBoxX, 44, 152, 72, 10);
    this.uiGfx.fillStyle(0x84cc16, 1).fillRoundedRect(queueX, 64, 46, 214, 10);
    this.uiGfx.lineStyle(2, 0xd9f99d, 0.9).strokeRoundedRect(nextBoxX, 44, 152, 72, 10);
    this.uiGfx.lineStyle(2, 0xd9f99d, 0.9).strokeRoundedRect(queueX, 64, 46, 214, 10);

    const primaryNext = this.nextIsOmniDot ? 'DOT' : (this.nextQueue[0] || null);
    this.uiGfx.fillStyle(0x090d16, 1).fillRoundedRect(nextBoxX + 6, 60, 98, 46, 6);
    this.drawMiniMatrix(nextBoxX + 6, 60, 98, 46, primaryNext, 13);

    for (let i = 0; i < 4; i++) {
      const slotY = 68 + i * 50;
      this.uiGfx.fillStyle(0x090d16, 1).fillRoundedRect(queueX + 4, slotY, 38, 44, 5);
      const qKey = this.nextQueue[i + 1] || null;
      this.drawMiniMatrix(queueX + 4, slotY, 38, 44, qKey, 8);
    }

    const leftPodX = 32;
    const bounceY = Math.sin(this.animTime * 4) * 2 - this.mascotBounce * 12;
    this.uiGfx.fillStyle(0xf59e0b, 1).fillRoundedRect(leftPodX - 26, 200, 52, 56, 10);
    this.uiGfx.fillStyle(0xdc2626, 1).fillRoundedRect(leftPodX - 22, 204, 44, 48, 7);
    this.uiGfx.lineStyle(2, 0xfef08a, 0.9).strokeRoundedRect(leftPodX - 26, 200, 52, 56, 10);

    const avCol = Phaser.Display.Color.HexStringToColor(this.save.profile.avatarColor).color;
    const my = 216 + bounceY;
    this.uiGfx.fillStyle(avCol, 1).fillRoundedRect(leftPodX - 10, my + 8, 20, 18, 6);
    this.uiGfx.fillStyle(0xfde68a, 1).fillCircle(leftPodX, my, 12);
    this.uiGfx.fillStyle(0x451a03, 1).fillRoundedRect(leftPodX - 12, my - 13, 24, 7, 3);
    this.uiGfx.lineStyle(2, 0x0f172a, 1);
    this.uiGfx.lineBetween(leftPodX - 6, my - 1, leftPodX - 2, my - 3);
    this.uiGfx.lineBetween(leftPodX + 2, my - 3, leftPodX + 6, my - 1);

    this.drawConsolePod(leftPodX, 424, 58, 44, 0xf59e0b);
    this.drawConsolePod(leftPodX, 478, 58, 44, 0xf59e0b);
    this.drawConsolePod(leftPodX, 532, 58, 44, 0xf59e0b);

    const rightPodX = this.scale.width - 32;
    this.drawConsolePod(rightPodX, 424, 58, 44, 0xf97316);
    this.drawConsolePod(rightPodX, 478, 58, 44, 0xf97316);
    this.drawConsolePod(rightPodX, 532, 58, 44, 0xf97316);

    const frameColor = this.freezeTimer > 0 ? 0x38bdf8 : this.getEquippedColor('frame');
    this.uiGfx.lineStyle(5, shadeColor(frameColor, -30), 1).strokeRoundedRect(this.offsetX - 4, this.offsetY - 4, boardW + 8, boardH + 8, 6);
    this.uiGfx.lineStyle(2, 0xfef08a, 0.95).strokeRoundedRect(this.offsetX - 2, this.offsetY - 2, boardW + 4, boardH + 4, 4);

    [this.offsetX + 34, this.offsetX + boardW / 2, this.offsetX + boardW - 34].forEach(fx => {
      this.uiGfx.fillStyle(0xf59e0b, 1).fillRect(fx - 12, this.offsetY + boardH + 3, 24, 7);
      this.uiGfx.fillStyle(0x38bdf8, 1).fillRect(fx - 4, this.offsetY + boardH + 4, 8, 4);
    });
  }

  drawMiniMatrix(boxX: number, boxY: number, boxW: number, boxH: number, key: string | null, miniSize: number) {
    if (!key || !SHAPES[key]) return;
    const def = SHAPES[key];
    let minR = 99, maxR = -1, minC = 99, maxC = -1;
    for (let r = 0; r < def.matrix.length; r++) {
      for (let c = 0; c < def.matrix[r].length; c++) {
        if (def.matrix[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }
    const pieceW = (maxC - minC + 1) * miniSize;
    const pieceH = (maxR - minR + 1) * miniSize;
    const ox = boxX + (boxW - pieceW) / 2;
    const oy = boxY + (boxH - pieceH) / 2;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (def.matrix[r][c]) {
          draw3DCell(this.uiGfx, ox + (c - minC) * miniSize, oy + (r - minR) * miniSize, miniSize, def.color, 1);
        }
      }
    }
  }

  drawBoard() {
    this.boardGfx.clear();

    const boardW = COLS * CELL;
    const boardH = ROWS * CELL;

    this.boardGfx.fillStyle(0x070b14, 0.94).fillRect(this.offsetX, this.offsetY, boardW, boardH);

    if (this.save.prefs.grid) {
      this.boardGfx.lineStyle(1, 0x334155, 0.55);
      for (let c = 1; c < COLS; c++) {
        for (let r = 1; r < ROWS; r++) {
          const gx = this.offsetX + c * CELL;
          const gy = this.offsetY + r * CELL;
          this.boardGfx.lineBetween(gx - 2.5, gy, gx + 2.5, gy);
          this.boardGfx.lineBetween(gx, gy - 2.5, gx, gy + 2.5);
        }
      }
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.board[r][c];
        if (cell) {
          this.drawCell(c, r, cell.color, 1);
          if (cell.twist) {
            const isGood = cell.twist === 'LASER' || cell.twist === 'FREEZE' || cell.twist === 'OMNIDOT';
            this.boardGfx.fillStyle(isGood ? 0xffffff : 0x0b0e14, 0.94);
            this.boardGfx.fillCircle(this.offsetX + c * CELL + CELL / 2, this.offsetY + r * CELL + CELL / 2, 4.5);
          }
        }
      }
    }

    if (this.save.prefs.ghost) {
      let ghostY = this.currY;
      while (!this.collides(this.currX, ghostY + 1, this.currMatrix)) ghostY++;
      for (let r = 0; r < this.currMatrix.length; r++) {
        for (let c = 0; c < this.currMatrix[r].length; c++) {
          if (this.currMatrix[r][c]) {
            const gx = this.offsetX + (this.currX + c) * CELL;
            const gy = this.offsetY + (ghostY + r) * CELL;
            this.boardGfx.fillStyle(this.currColor, 0.16).fillRect(gx + 1, gy + 1, CELL - 2, CELL - 2);
            this.boardGfx.lineStyle(1.5, 0x38bdf8, 0.75).strokeRect(gx + 1, gy + 1, CELL - 2, CELL - 2);
          }
        }
      }
    }

    const lockAlpha = this.lockDelayTimer > 0 ? 0.78 + Math.sin(this.lockDelayTimer * 0.025) * 0.22 : 1;
    for (let r = 0; r < this.currMatrix.length; r++) {
      for (let c = 0; c < this.currMatrix[r].length; c++) {
        if (this.currMatrix[r][c]) this.drawCell(this.currX + c, this.currY + r, this.currColor, lockAlpha);
      }
    }

    if (this.flashAlpha > 0 && this.flashingRows.length > 0) {
      this.boardGfx.fillStyle(0xffffff, this.flashAlpha * 0.85);
      for (const r of this.flashingRows) {
        this.boardGfx.fillRect(this.offsetX, this.offsetY + r * CELL, boardW, CELL);
      }
    }

    if (this.lockDelayTimer > 0) {
      const pct = Math.max(0, 1 - this.lockDelayTimer / this.LOCK_DELAY_MS);
      this.boardGfx.fillStyle(0x00f0f0, 0.9).fillRect(this.offsetX, this.offsetY + boardH + 12, boardW * pct, 3);
    }

    if (this.fogTimer > 0) {
      this.boardGfx.fillStyle(0x0f172a, 0.96);
      this.boardGfx.fillRect(this.offsetX, this.offsetY + (ROWS - 6) * CELL, boardW, 6 * CELL);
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
  backgroundColor: '#050814',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 90, forceSetTimeOut: false },
  scene: [
    LoginScene,
    GoogleLoginScene,
    EmailLoginScene,
    RegisterScene,
    MenuScene,
    LobbyScene,
    LeaderboardScene,
    GlobalChatScene,
    ProfileScene,
    CampaignScene,
    ShopScene,
    PrefsScene,
    GameScene
  ]
});
