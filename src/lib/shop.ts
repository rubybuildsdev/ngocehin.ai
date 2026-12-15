import type { AiPersona } from './schemas';

export type MascotSkinId =
  | 'skin-sky'
  | 'skin-emerald'
  | 'skin-violet'
  | 'skin-gold'
  | 'skin-rose';

export type MascotAccessoryId =
  | 'acc-none'
  | 'acc-glasses'
  | 'acc-headset'
  | 'acc-crown'
  | 'acc-grad';

export type ProfileBorderId =
  | 'border-none'
  | 'border-sky'
  | 'border-gold'
  | 'border-neon'
  | 'border-sakura';

export interface ShopCosmeticItem {
  id: MascotSkinId | MascotAccessoryId | ProfileBorderId;
  category: 'skin' | 'accessory' | 'border';
  name: string;
  desc: string;
  priceXp: number;
  previewColor: string;
}

export interface QuotaPackage {
  id: string;
  minutes: 2 | 5 | 10;
  priceXp: number;
  label: string;
  desc: string;
}

export interface ShopState {
  spentXp: number;
  unlockedIds: string[];
  equippedSkin: MascotSkinId;
  equippedAccessory: MascotAccessoryId;
  equippedBorder: ProfileBorderId;
  updatedAt?: string;
}

export interface LessonProgressRecord {
  completed: boolean;
  xpEarned: number;
  bestAccuracy: number;
}

const SHOP_STORAGE_KEY = 'ngocehin_shop_state';
const LESSON_PROGRESS_KEY = 'ngocehin_lesson_progress_v2';
const LEGACY_COMPLETED_KEY = 'ngocehin_completed_lessons';

export const QUOTA_PACKAGES: QuotaPackage[] = [
  {
    id: 'quota-2m',
    minutes: 2,
    priceXp: 50,
    label: '+2 Menit Ngobrol',
    desc: 'Tambahan waktu live suara hari ini.',
  },
  {
    id: 'quota-5m',
    minutes: 5,
    priceXp: 100,
    label: '+5 Menit Ngobrol',
    desc: 'Paket favorit buat sesi ngobrol lebih lama.',
  },
  {
    id: 'quota-10m',
    minutes: 10,
    priceXp: 180,
    label: '+10 Menit Ngobrol',
    desc: 'Lebih hemat XP untuk latihan maraton.',
  },
];

const REMOVED_SKIN_PRICES: Record<string, number> = {
  'skin-emerald': 80,
  'skin-violet': 120,
  'skin-rose': 150,
  'skin-gold': 200,
};

export function refundRemovedSkinsFromState(state: ShopState): {
  next: ShopState;
  refundedXp: number;
} {
  let refundedXp = 0;
  const remainingUnlocked: string[] = [];
  for (const id of state.unlockedIds) {
    if (id in REMOVED_SKIN_PRICES) {
      refundedXp += REMOVED_SKIN_PRICES[id];
    } else {
      remainingUnlocked.push(id);
    }
  }
  if (refundedXp === 0) {
    return { next: state, refundedXp: 0 };
  }
  return {
    refundedXp,
    next: {
      ...state,
      spentXp: Math.max(0, state.spentXp - refundedXp),
      unlockedIds: remainingUnlocked,
      equippedSkin: 'skin-sky',
      updatedAt: new Date().toISOString(),
    },
  };
}

export const SHOP_COSMETICS: ShopCosmeticItem[] = [
  // Accessories
  {
    id: 'acc-none',
    category: 'accessory',
    name: 'Polos Natural',
    desc: 'Tampilan maskot klasik tanpa aksesori.',
    priceXp: 0,
    previewColor: '#94A3B8',
  },
  {
    id: 'acc-glasses',
    category: 'accessory',
    name: 'Kacamata Cerdas',
    desc: 'Tampil pintar & fokus latihan grammar.',
    priceXp: 90,
    previewColor: '#0284C7',
  },
  {
    id: 'acc-headset',
    category: 'accessory',
    name: 'Headset Pro',
    desc: 'Gaya podcaster siap ngobrol lancar.',
    priceXp: 110,
    previewColor: '#0EA5E9',
  },
  {
    id: 'acc-grad',
    category: 'accessory',
    name: 'Topi Wisuda',
    desc: 'Simbol pembelajar serius anti menyerah.',
    priceXp: 140,
    previewColor: '#1E293B',
  },
  {
    id: 'acc-crown',
    category: 'accessory',
    name: 'Mahkota Raja',
    desc: 'Khusus penakluk jalur belajar.',
    priceXp: 180,
    previewColor: '#F59E0B',
  },

  // Profile Borders
  {
    id: 'border-none',
    category: 'border',
    name: 'Standar Rapi',
    desc: 'Bingkai avatar minimalis bawaan.',
    priceXp: 0,
    previewColor: '#E2E8F0',
  },
  {
    id: 'border-sky',
    category: 'border',
    name: 'Aura Langit',
    desc: 'Cincin biru bercahaya di avatar profil.',
    priceXp: 60,
    previewColor: '#38BDF8',
  },
  {
    id: 'border-gold',
    category: 'border',
    name: 'Emas Juara',
    desc: 'Bingkai emas berkilau tanda konsisten.',
    priceXp: 120,
    previewColor: '#F59E0B',
  },
  {
    id: 'border-neon',
    category: 'border',
    name: 'Cyber Neon',
    desc: 'Gradasi biru-ungu elektrik futuristik.',
    priceXp: 160,
    previewColor: '#6366F1',
  },
  {
    id: 'border-sakura',
    category: 'border',
    name: 'Api Sakura',
    desc: 'Bingkai merah muda-oranye menyala.',
    priceXp: 210,
    previewColor: '#EC4899',
  },
];

const DEFAULT_SHOP_STATE: ShopState = {
  spentXp: 0,
  unlockedIds: ['skin-sky', 'acc-none', 'border-none'],
  equippedSkin: 'skin-sky',
  equippedAccessory: 'acc-none',
  equippedBorder: 'border-none',
};

function notifyShopUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ngocehin:shop-updated'));
  }
}

export function getShopState(): ShopState {
  if (typeof window === 'undefined') return DEFAULT_SHOP_STATE;
  try {
    const raw = window.localStorage.getItem(SHOP_STORAGE_KEY);
    if (!raw) return DEFAULT_SHOP_STATE;
    const parsed = JSON.parse(raw) as Partial<ShopState>;
    const unlocked = Array.isArray(parsed.unlockedIds)
      ? Array.from(new Set([...DEFAULT_SHOP_STATE.unlockedIds, ...parsed.unlockedIds]))
      : DEFAULT_SHOP_STATE.unlockedIds;
    const base: ShopState = {
      spentXp: typeof parsed.spentXp === 'number' && parsed.spentXp >= 0 ? parsed.spentXp : 0,
      unlockedIds: unlocked,
      equippedSkin: (parsed.equippedSkin as MascotSkinId) || 'skin-sky',
      equippedAccessory: (parsed.equippedAccessory as MascotAccessoryId) || 'acc-none',
      equippedBorder: (parsed.equippedBorder as ProfileBorderId) || 'border-none',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
    const { next, refundedXp } = refundRemovedSkinsFromState(base);
    if (refundedXp > 0) {
      window.localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return DEFAULT_SHOP_STATE;
  }
}

export function saveShopState(next: ShopState, options?: { silent?: boolean }): void {
  if (typeof window === 'undefined') return;
  try {
    const withTs: ShopState = {
      ...next,
      updatedAt: next.updatedAt || new Date().toISOString(),
    };
    window.localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(withTs));
    if (!options?.silent) {
      notifyShopUpdate();
      void import('./firebase').then((m) => m.pushShopAndLessonsToCloud()).catch(() => {});
    }
  } catch {
    // ignore storage errors
  }
}

export function mergeShopStates(
  local: ShopState,
  remote?: Partial<ShopState> | null
): ShopState {
  if (!remote || typeof remote !== 'object') return local;
  const unlockedIds = Array.from(
    new Set([
      ...DEFAULT_SHOP_STATE.unlockedIds,
      ...(Array.isArray(local.unlockedIds) ? local.unlockedIds : []),
      ...(Array.isArray(remote.unlockedIds) ? remote.unlockedIds : []),
    ])
  );
  const localTs = local.updatedAt ? Date.parse(local.updatedAt) : 0;
  const remoteTs = typeof remote.updatedAt === 'string' ? Date.parse(remote.updatedAt) : 0;
  const preferRemoteEquipped = remoteTs > localTs;

  return {
    spentXp: Math.max(local.spentXp || 0, typeof remote.spentXp === 'number' ? remote.spentXp : 0),
    unlockedIds,
    equippedSkin:
      preferRemoteEquipped && remote.equippedSkin ? remote.equippedSkin : local.equippedSkin,
    equippedAccessory:
      preferRemoteEquipped && remote.equippedAccessory
        ? remote.equippedAccessory
        : local.equippedAccessory,
    equippedBorder:
      preferRemoteEquipped && remote.equippedBorder ? remote.equippedBorder : local.equippedBorder,
    updatedAt:
      preferRemoteEquipped && typeof remote.updatedAt === 'string'
        ? remote.updatedAt
        : local.updatedAt || new Date().toISOString(),
  };
}

export function purchaseAndEquipCosmetic(
  item: ShopCosmeticItem,
  availableXp: number
): { ok: boolean; error?: string; state: ShopState } {
  const current = getShopState();
  const alreadyUnlocked = current.unlockedIds.includes(item.id);
  if (!alreadyUnlocked && availableXp < item.priceXp) {
    return {
      ok: false,
      error: `XP belum cukup (butuh ${item.priceXp} XP).`,
      state: current,
    };
  }

  const next: ShopState = {
    ...current,
    spentXp: alreadyUnlocked ? current.spentXp : current.spentXp + item.priceXp,
    unlockedIds: alreadyUnlocked ? current.unlockedIds : [...current.unlockedIds, item.id],
    equippedSkin:
      item.category === 'skin' ? (item.id as MascotSkinId) : current.equippedSkin,
    equippedAccessory:
      item.category === 'accessory'
        ? (item.id as MascotAccessoryId)
        : current.equippedAccessory,
    equippedBorder:
      item.category === 'border' ? (item.id as ProfileBorderId) : current.equippedBorder,
  };
  saveShopState(next);
  return { ok: true, state: next };
}

export function recordQuotaSpend(costXp: number): ShopState {
  const current = getShopState();
  const next: ShopState = {
    ...current,
    spentXp: current.spentXp + Math.max(0, costXp),
  };
  saveShopState(next);
  return next;
}

export function getLessonProgressMap(): Record<string, LessonProgressRecord> {
  if (typeof window === 'undefined') return {};
  const map: Record<string, LessonProgressRecord> = {};
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_COMPLETED_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string') {
            map[id] = { completed: true, xpEarned: 25, bestAccuracy: 100 };
          }
        }
      }
    }
    const raw = window.localStorage.getItem(LESSON_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, LessonProgressRecord>;
      if (parsed && typeof parsed === 'object') {
        Object.assign(map, parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return map;
}

export function saveLessonProgressMap(
  map: Record<string, LessonProgressRecord>,
  options?: { silent?: boolean }
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LESSON_PROGRESS_KEY, JSON.stringify(map));
    const completedIds = Object.keys(map).filter((k) => map[k]?.completed);
    window.localStorage.setItem(LEGACY_COMPLETED_KEY, JSON.stringify(completedIds));
    if (!options?.silent) {
      notifyShopUpdate();
      void import('./firebase').then((m) => m.pushShopAndLessonsToCloud()).catch(() => {});
    }
  } catch {
    // ignore storage errors
  }
}

export function mergeLessonProgressMaps(
  local: Record<string, LessonProgressRecord>,
  remote?: Record<string, LessonProgressRecord> | null
): Record<string, LessonProgressRecord> {
  if (!remote || typeof remote !== 'object') return local;
  const merged: Record<string, LessonProgressRecord> = { ...local };
  for (const [lessonId, r] of Object.entries(remote)) {
    if (!r || typeof r !== 'object') continue;
    const l = merged[lessonId];
    if (!l) {
      merged[lessonId] = r;
    } else {
      merged[lessonId] = {
        completed: Boolean(l.completed || r.completed),
        xpEarned: Math.max(l.xpEarned || 0, r.xpEarned || 0),
        bestAccuracy: Math.max(l.bestAccuracy || 0, r.bestAccuracy || 0),
      };
    }
  }
  return merged;
}

export function recordLessonCompletion(
  lessonId: string,
  accuracyPct: number
): { xpDelta: number; totalLessonXp: number } {
  const map = getLessonProgressMap();
  const prev = map[lessonId];
  const targetXp = accuracyPct >= 100 ? 35 : 25;
  const prevXp = prev?.xpEarned ?? 0;
  const xpDelta = Math.max(0, targetXp - prevXp);

  map[lessonId] = {
    completed: true,
    xpEarned: Math.max(prevXp, targetXp),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracyPct),
  };

  saveLessonProgressMap(map);

  return { xpDelta, totalLessonXp: map[lessonId].xpEarned };
}

export function getLessonXpTotal(): number {
  const map = getLessonProgressMap();
  return Object.values(map).reduce((sum, item) => sum + (item?.xpEarned || 0), 0);
}

export function getPersonaMascotStyle(persona: AiPersona): {
  borderHex: string;
  glowRgba: string;
  shadowRgba: string;
  eyeFill: string;
} {
  switch (persona) {
    case 'netral':
      return {
        borderHex: '#10B981',
        glowRgba: 'rgba(16,185,129,0.28)',
        shadowRgba: 'rgba(5,150,105,0.22)',
        eyeFill: '#064E3B',
      };
    case 'sarkas':
      return {
        borderHex: '#8B5CF6',
        glowRgba: 'rgba(139,92,246,0.30)',
        shadowRgba: 'rgba(109,40,217,0.22)',
        eyeFill: '#2E1065',
      };
    case 'marah':
      return {
        borderHex: '#EF4444',
        glowRgba: 'rgba(239,68,68,0.34)',
        shadowRgba: 'rgba(220,38,38,0.26)',
        eyeFill: '#1E1B18',
      };
    case 'baik':
    default:
      return {
        borderHex: '#38BDF8',
        glowRgba: 'rgba(56,189,248,0.28)',
        shadowRgba: 'rgba(2,132,199,0.18)',
        eyeFill: '#0F172A',
      };
  }
}

export function getMascotSkinStyle(skinId: MascotSkinId): {
  borderHex: string;
  glowRgba: string;
  shadowRgba: string;
  eyeFill: string;
} {
  switch (skinId) {
    case 'skin-emerald':
      return {
        borderHex: '#10B981',
        glowRgba: 'rgba(16,185,129,0.28)',
        shadowRgba: 'rgba(5,150,105,0.22)',
        eyeFill: '#064E3B',
      };
    case 'skin-violet':
      return {
        borderHex: '#8B5CF6',
        glowRgba: 'rgba(139,92,246,0.28)',
        shadowRgba: 'rgba(109,40,217,0.22)',
        eyeFill: '#2E1065',
      };
    case 'skin-rose':
      return {
        borderHex: '#F43F5E',
        glowRgba: 'rgba(244,63,94,0.28)',
        shadowRgba: 'rgba(225,29,72,0.22)',
        eyeFill: '#4C0519',
      };
    case 'skin-gold':
      return {
        borderHex: '#F59E0B',
        glowRgba: 'rgba(245,158,11,0.32)',
        shadowRgba: 'rgba(217,119,6,0.24)',
        eyeFill: '#451A03',
      };
    case 'skin-sky':
    default:
      return {
        borderHex: '#38BDF8',
        glowRgba: 'rgba(56,189,248,0.28)',
        shadowRgba: 'rgba(2,132,199,0.18)',
        eyeFill: '#0F172A',
      };
  }
}

export function getProfileBorderClass(borderId: ProfileBorderId): string {
  switch (borderId) {
    case 'border-sky':
      return 'ring-2 ring-[#38BDF8] ring-offset-2 ring-offset-white shadow-[0_0_12px_rgba(56,189,248,0.45)]';
    case 'border-gold':
      return 'ring-[2.5px] ring-amber-400 ring-offset-2 ring-offset-white shadow-[0_0_14px_rgba(245,158,11,0.5)]';
    case 'border-neon':
      return 'ring-[2.5px] ring-indigo-500 ring-offset-2 ring-offset-cyan-300 shadow-[0_0_14px_rgba(99,102,241,0.55)]';
    case 'border-sakura':
      return 'ring-[2.5px] ring-pink-500 ring-offset-2 ring-offset-amber-200 shadow-[0_0_14px_rgba(236,72,153,0.5)]';
    case 'border-none':
    default:
      return 'border border-slate-200/90 shadow-sm';
  }
}
