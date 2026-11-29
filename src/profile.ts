declare const Phaser: any;

export interface FriendEntry {
  id: string;
  name: string;
  mmr: number;
  online?: boolean;
}

export interface FriendRequest {
  fromId: string;
  fromName: string;
  fromMmr: number;
  sentAt: number;
}

export const WINDOW_FRAMES = [
  { id: 'amber', name: 'AMBER GOLD', color: 0xf59e0b },
  { id: 'lime', name: 'LIME ARCADE', color: 0x84cc16 },
  { id: 'violet', name: 'ROYAL VIOLET', color: 0x7c3aed },
  { id: 'ruby', name: 'CRIMSON RUBY', color: 0xe11d48 },
  { id: 'cobalt', name: 'COBALT STEEL', color: 0x0284c7 }
];

export const AVATAR_FRAMES = [
  { id: 'crest_gold', name: 'GOLD CREST', primary: 0xfacc15, secondary: 0xb45309, glow: 0xfef08a },
  { id: 'halo_cyan', name: 'NEON HALO', primary: 0x00f0f0, secondary: 0x0369a1, glow: 0xe0f2fe },
  { id: 'dragon_fire', name: 'DRAGON EMBER', primary: 0xf97316, secondary: 0x991b1b, glow: 0xfed7aa },
  { id: 'void_crown', name: 'VOID CROWN', primary: 0xc084fc, secondary: 0x581c87, glow: 0xf3e8ff },
  { id: 'emerald_rune', name: 'EMERALD RUNE', primary: 0x4ade80, secondary: 0x166534, glow: 0xdcfce7 }
];

// --- CUSTOM TIER RANK CREST RENDERER (BRONZE -> GRANDMASTER) ---
export function drawRankCrestBadge(gfx: any, cx: number, cy: number, mmr: number) {
  let tier = 'BRONZE';
  let mainCol = 0xd97706;
  let darkCol = 0x78350f;
  let lightCol = 0xfcd34d;
  let gemCol = 0xf97316;

  if (mmr >= 2000) {
    tier = 'GRANDMASTER';
    mainCol = 0xf43f5e;
    darkCol = 0x881337;
    lightCol = 0xfecdd3;
    gemCol = 0xfacc15;
  } else if (mmr >= 1700) {
    tier = 'DIAMOND';
    mainCol = 0x38bdf8;
    darkCol = 0x075985;
    lightCol = 0xe0f2fe;
    gemCol = 0x00f0f0;
  } else if (mmr >= 1450) {
    tier = 'PLATINUM';
    mainCol = 0x2dd4bf;
    darkCol = 0x115e59;
    lightCol = 0xccfbf1;
    gemCol = 0x34d399;
  } else if (mmr >= 1200) {
    tier = 'GOLD';
    mainCol = 0xfacc15;
    darkCol = 0xa16207;
    lightCol = 0xfef9c3;
    gemCol = 0xf59e0b;
  } else if (mmr >= 1050) {
    tier = 'SILVER';
    mainCol = 0xcbd5e1;
    darkCol = 0x475569;
    lightCol = 0xf8fafc;
    gemCol = 0x94a3b8;
  }

  // Outer aura glow for Gold+
  if (mmr >= 1200) {
    gfx.fillStyle(mainCol, 0.22).fillCircle(cx, cy, 32);
  }

  // Side armored wings (Silver+)
  if (mmr >= 1050) {
    gfx.fillStyle(darkCol, 1);
    gfx.fillTriangle(cx - 14, cy - 6, cx - 34, cy - 16, cx - 22, cy + 8);
    gfx.fillTriangle(cx + 14, cy - 6, cx + 34, cy - 16, cx + 22, cy + 8);
    gfx.fillStyle(mainCol, 1);
    gfx.fillTriangle(cx - 14, cy - 4, cx - 30, cy - 13, cx - 20, cy + 5);
    gfx.fillTriangle(cx + 14, cy - 4, cx + 30, cy - 13, cx + 20, cy + 5);
  }

  // Upper wing blades (Diamond & Grandmaster)
  if (mmr >= 1700) {
    gfx.fillStyle(lightCol, 0.95);
    gfx.fillTriangle(cx - 16, cy - 12, cx - 36, cy - 26, cx - 24, cy - 4);
    gfx.fillTriangle(cx + 16, cy - 12, cx + 36, cy - 26, cx + 24, cy - 4);
  }

  // Shield base
  gfx.fillStyle(darkCol, 1);
  gfx.beginPath();
  gfx.moveTo(cx, cy - 24);
  gfx.lineTo(cx + 20, cy - 14);
  gfx.lineTo(cx + 16, cy + 12);
  gfx.lineTo(cx, cy + 26);
  gfx.lineTo(cx - 16, cy + 12);
  gfx.lineTo(cx - 20, cy - 14);
  gfx.closePath();
  gfx.fillPath();

  // Inner metallic shield face
  gfx.fillStyle(mainCol, 1);
  gfx.beginPath();
  gfx.moveTo(cx, cy - 20);
  gfx.lineTo(cx + 16, cy - 11);
  gfx.lineTo(cx + 13, cy + 10);
  gfx.lineTo(cx, cy + 22);
  gfx.lineTo(cx - 13, cy + 10);
  gfx.lineTo(cx - 16, cy - 11);
  gfx.closePath();
  gfx.fillPath();

  gfx.lineStyle(1.5, lightCol, 0.95).strokePath();

  // Top Crown Spikes (Platinum+)
  if (mmr >= 1450) {
    gfx.fillStyle(lightCol, 1);
    gfx.fillTriangle(cx - 10, cy - 20, cx - 12, cy - 30, cx - 4, cy - 21);
    gfx.fillTriangle(cx - 4, cy - 21, cx, cy - 33, cx + 4, cy - 21);
    gfx.fillTriangle(cx + 4, cy - 21, cx + 12, cy - 30, cx + 10, cy - 20);
  }

  // Center faceted jewel core
  gfx.fillStyle(gemCol, 1);
  gfx.fillTriangle(cx, cy - 9, cx + 8, cy, cx, cy + 9);
  gfx.fillTriangle(cx, cy - 9, cx - 8, cy, cx, cy + 9);
  gfx.fillStyle(0xffffff, 0.75);
  gfx.fillTriangle(cx, cy - 7, cx + 4, cy - 1, cx - 4, cy - 1);

  return { tier, color: '#' + mainCol.toString(16).padStart(6, '0') };
}

// --- ORNATE AVATAR PORTRAIT FRAME RENDERER ---
export function drawAvatarFrameDecoration(gfx: any, x: number, y: number, size: number, frameId: string) {
  const def = AVATAR_FRAMES.find(f => f.id === frameId) || AVATAR_FRAMES[0];

  // Outer shadow & glowing aura
  gfx.fillStyle(0x000000, 0.6).fillRoundedRect(x - 2, y + 2, size + 4, size + 4, 12);
  gfx.lineStyle(4, def.secondary, 1).strokeRoundedRect(x - 2, y - 2, size + 4, size + 4, 12);
  gfx.lineStyle(2.5, def.primary, 1).strokeRoundedRect(x, y, size, size, 10);
  gfx.lineStyle(1, def.glow, 0.9).strokeRoundedRect(x + 2, y + 2, size - 4, size - 4, 8);

  // Corner studs / crown accents
  const cx = x + size / 2;
  if (def.id === 'void_crown' || def.id === 'crest_gold') {
    gfx.fillStyle(def.primary, 1);
    gfx.fillTriangle(cx - 8, y - 1, cx - 10, y - 8, cx - 3, y - 1);
    gfx.fillTriangle(cx - 3, y - 1, cx, y - 10, cx + 3, y - 1);
    gfx.fillTriangle(cx + 3, y - 1, cx + 10, y - 8, cx + 8, y - 1);
  } else {
    gfx.fillStyle(def.glow, 1);
    gfx.fillCircle(x, y, 3);
    gfx.fillCircle(x + size, y, 3);
    gfx.fillCircle(x, y + size, 3);
    gfx.fillCircle(x + size, y + size, 3);
  }
}

// --- HTML DOM AVATAR OVERLAY (SUPPORTS ANIMATED GIFS & CUSTOM IMAGES) ---
export class AvatarDomOverlay {
  private wrapper: HTMLDivElement | null = null;
  private img: HTMLImageElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private scene: any;

  constructor(
    scene: any,
    gameX: number,
    gameY: number,
    size: number,
    currentDataUrl: string,
    onUpload: (dataUrl: string) => void
  ) {
    this.scene = scene;
    this.destroy();

    this.wrapper = document.createElement('div');
    this.wrapper.style.position = 'fixed';
    this.wrapper.style.overflow = 'hidden';
    this.wrapper.style.borderRadius = '8px';
    this.wrapper.style.background = '#090d16';
    this.wrapper.style.cursor = 'pointer';
    this.wrapper.style.zIndex = '900';
    this.wrapper.style.display = 'flex';
    this.wrapper.style.alignItems = 'center';
    this.wrapper.style.justifyContent = 'center';
    this.wrapper.title = 'Tap to upload custom avatar or GIF';

    this.img = document.createElement('img');
    this.img.style.width = '100%';
    this.img.style.height = '100%';
    this.img.style.objectFit = 'cover';
    this.img.style.display = currentDataUrl ? 'block' : 'none';
    if (currentDataUrl) this.img.src = currentDataUrl;

    const badge = document.createElement('div');
    badge.innerText = 'UPLOAD\nIMG/GIF';
    badge.style.color = '#fef08a';
    badge.style.fontFamily = 'monospace';
    badge.style.fontSize = '9px';
    badge.style.fontWeight = 'bold';
    badge.style.textAlign = 'center';
    badge.style.lineHeight = '1.2';
    badge.style.pointerEvents = 'none';
    badge.style.display = currentDataUrl ? 'none' : 'block';

    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif';
    this.fileInput.style.display = 'none';

    this.wrapper.addEventListener('click', () => {
      this.fileInput?.click();
    });

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput?.files?.[0];
      if (!file) return;
      // Limit to 1.8MB so localStorage & GIF playback stay silky smooth
      if (file.size > 1.8 * 1024 * 1024) {
        badge.style.display = 'block';
        badge.innerText = 'MAX 1.8MB!';
        badge.style.color = '#f43f5e';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        if (result && this.img) {
          this.img.src = result;
          this.img.style.display = 'block';
          badge.style.display = 'none';
          onUpload(result);
        }
      };
      reader.readAsDataURL(file);
    });

    this.wrapper.appendChild(this.img);
    this.wrapper.appendChild(badge);
    this.wrapper.appendChild(this.fileInput);
    document.body.appendChild(this.wrapper);

    const reposition = () => {
      const canvas = this.scene.game?.canvas;
      if (!canvas || !this.wrapper) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width / this.scene.scale.width;
      const scaleY = rect.height / this.scene.scale.height;
      this.wrapper.style.left = `${rect.left + gameX * scaleX}px`;
      this.wrapper.style.top = `${rect.top + gameY * scaleY}px`;
      this.wrapper.style.width = `${size * scaleX}px`;
      this.wrapper.style.height = `${size * scaleY}px`;
    };

    reposition();
    window.addEventListener('resize', reposition);
    this.scene.events.once('shutdown', () => {
      window.removeEventListener('resize', reposition);
      this.destroy();
    });
  }

  destroy() {
    if (this.wrapper && this.wrapper.parentNode) {
      this.wrapper.parentNode.removeChild(this.wrapper);
    }
    this.wrapper = null;
    this.img = null;
    this.fileInput = null;
  }
}

// --- REAL-TIME FRIEND REQUEST NOTIFICATION MANAGER ---
// --- REAL-TIME FRIEND REQUEST NOTIFICATION MANAGER ---
export class SocialRealtimeHub {
  private static channel: any = null;
  private static onlineUsers = new Set<string>();
  private static onIncomingReqCb: ((req: FriendRequest) => void) | null = null;
  private static onFriendAcceptedCb: ((friend: FriendEntry) => void) | null = null;
  private static onPresenceUpdateCb: (() => void) | null = null;

  static init(
    sbClient: any,
    myUsername: string,
    onIncomingRequest: (req: FriendRequest) => void,
    onPresenceUpdate?: () => void,
    onFriendAccepted?: (friend: FriendEntry) => void
  ) {
    if (!sbClient || !myUsername) return;
    this.onIncomingReqCb = onIncomingRequest;
    if (onPresenceUpdate) this.onPresenceUpdateCb = onPresenceUpdate;
    if (onFriendAccepted) this.onFriendAcceptedCb = onFriendAccepted;

    if (this.channel) return;

    this.channel = sbClient.channel('global_social_hub', {
      config: {
        broadcast: { self: false },
        presence: { key: myUsername }
      }
    });

    this.channel
      .on('broadcast', { event: 'friend_request' }, ({ payload }: any) => {
        if (payload.toName === myUsername && this.onIncomingReqCb) {
          this.onIncomingReqCb({
            fromId: payload.fromId || payload.fromName,
            fromName: payload.fromName,
            fromMmr: payload.fromMmr || 1000,
            sentAt: Date.now()
          });
        }
      })
      .on('broadcast', { event: 'friend_accept' }, ({ payload }: any) => {
        if (payload.toName === myUsername) {
          if (this.onFriendAcceptedCb) {
            this.onFriendAcceptedCb({
              id: payload.fromId || payload.fromName,
              name: payload.fromName,
              mmr: payload.fromMmr || 1000
            });
          }
          if (this.onPresenceUpdateCb) this.onPresenceUpdateCb();
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel.presenceState();
        this.onlineUsers = new Set(Object.keys(state));
        if (this.onPresenceUpdateCb) this.onPresenceUpdateCb();
      })
      .subscribe(async (status: string) => {
        if (status === 'SUBSCRIBED') {
          await this.channel.track({ online_at: Date.now() });
        }
      });
  }

  static isUserOnline(username: string): boolean {
    return this.onlineUsers.has(username);
  }

  static sendFriendRequest(fromId: string, fromName: string, fromMmr: number, toName: string) {
    if (!this.channel) return;
    this.channel.send({
      type: 'broadcast',
      event: 'friend_request',
      payload: { fromId, fromName, fromMmr, toName }
    });
  }

  static sendFriendAccepted(fromId: string, fromName: string, fromMmr: number, toName: string) {
    if (!this.channel) return;
    this.channel.send({
      type: 'broadcast',
      event: 'friend_accept',
      payload: { fromId, fromName, fromMmr, toName }
    });
  }
}
