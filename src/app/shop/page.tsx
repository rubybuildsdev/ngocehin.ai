'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Clock,
  Crown,
  Palette,
  ShoppingBag,
  Sparkles,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { db, getUserPrefs } from '@/lib/db';
import type { AiPersona } from '@/lib/schemas';
import { computeGamification } from '@/lib/gamification';
import { subscribeAuthState } from '@/lib/firebase';
import {
  getLessonXpTotal,
  getProfileBorderClass,
  getShopState,
  purchaseAndEquipCosmetic,
  QUOTA_PACKAGES,
  recordQuotaSpend,
  SHOP_COSMETICS,
  type QuotaPackage,
  type ShopCosmeticItem,
  type ShopState,
} from '@/lib/shop';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { JELLY_TAP, RELAXED_SPRING, WOBBLE_SPRING } from '@/lib/motion';
import { playBounce, playCoin, playError, playFanfare, playPop } from '@/lib/sfx';

type ShopTab = 'quota' | 'mascot' | 'border';

export default function ShopPage() {
  const [tab, setTab] = useState<ShopTab>('quota');
  const [user, setUser] = useState<User | null>(null);
  const [totalXp, setTotalXp] = useState(0);
  const [level, setLevel] = useState(1);
  const [shop, setShop] = useState<ShopState>(() => getShopState());
  const [previewPersona, setPreviewPersona] = useState<AiPersona>('baik');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const loadShopData = useCallback(async () => {
    const [sessions, vocabs, prefs] = await Promise.all([
      db.speaking_sessions.toArray(),
      db.vocab_items.toArray(),
      getUserPrefs(),
    ]);
    const lessonXp = getLessonXpTotal();
    const summary = computeGamification(sessions, vocabs, lessonXp);
    setTotalXp(summary.totalXp);
    setLevel(summary.level);
    setPreviewPersona(prefs.persona || 'baik');
    setShop(getShopState());
  }, []);

  useEffect(() => {
    void loadShopData();
    const unsub = subscribeAuthState(setUser);
    const onRefresh = () => void loadShopData();
    window.addEventListener('ngocehin:synced', onRefresh);
    window.addEventListener('ngocehin:shop-updated', onRefresh);
    return () => {
      unsub();
      window.removeEventListener('ngocehin:synced', onRefresh);
      window.removeEventListener('ngocehin:shop-updated', onRefresh);
    };
  }, [loadShopData]);

  const availableXp = Math.max(0, totalXp - shop.spentXp);

  async function handleRedeemQuota(pkg: QuotaPackage) {
    if (redeemingId) return;
    if (availableXp < pkg.priceXp) {
      playError();
      setBannerMsg({ type: 'err', text: `XP belum cukup (butuh ${pkg.priceXp} XP).` });
      return;
    }

    playPop();
    setRedeemingId(pkg.id);
    setBannerMsg(null);
    try {
      const idToken = await user?.getIdToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const res = await fetch('/api/live/quota', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'redeem_xp_quota', minutes: pkg.minutes }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; remainingSec?: number };
      if (!res.ok || !data.ok) {
        playError();
        setBannerMsg({ type: 'err', text: data.error || 'Gagal menukar XP ke kuota.' });
        return;
      }

      const nextShop = recordQuotaSpend(pkg.priceXp);
      setShop(nextShop);
      playFanfare();
      setTimeout(() => playCoin(), 240);
      window.dispatchEvent(new CustomEvent('ngocehin:quota-updated'));
      setBannerMsg({
        type: 'ok',
        text: `Berhasil! +${pkg.minutes} menit ditambahkan ke kuota ngobrol hari ini.`,
      });
    } finally {
      setRedeemingId(null);
    }
  }

  function handleBuyOrEquip(item: ShopCosmeticItem) {
    const res = purchaseAndEquipCosmetic(item, availableXp);
    if (!res.ok) {
      playError();
      setBannerMsg({ type: 'err', text: res.error || 'XP belum cukup.' });
      return;
    }
    setShop(res.state);
    if (shop.unlockedIds.includes(item.id)) {
      playBounce();
      setBannerMsg({ type: 'ok', text: `${item.name} sedang dipakai!` });
    } else {
      playCoin();
      setBannerMsg({ type: 'ok', text: `Berhasil membeli & memakai ${item.name}!` });
    }
  }

  const mascotSkins = SHOP_COSMETICS.filter((i) => i.category === 'skin');
  const mascotAccessories = SHOP_COSMETICS.filter((i) => i.category === 'accessory');
  const profileBorders = SHOP_COSMETICS.filter((i) => i.category === 'border');

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-12 pt-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/learn"
            onClick={() => playPop()}
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs active:scale-95 transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-[#0F172A]">Toko XP</h1>
            <p className="text-[11px] text-slate-500">Level {level} &bull; Total {totalXp} XP</p>
          </div>
        </div>

        <motion.div
          key={availableXp}
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          transition={WOBBLE_SPRING}
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs font-black text-amber-800 ring-1 ring-amber-200"
        >
          <Zap className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />
          {availableXp} XP
        </motion.div>
      </div>

      {/* Live Preview Stage */}
      <div className="relative overflow-hidden rounded-3xl border border-[#BAE6FD] bg-gradient-to-br from-[#E0F2FE]/80 via-white to-amber-50/50 p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
            <Sparkles className="h-3 w-3" />
            Pratinjau Langsung
          </span>

          {/* Preview Avatar + Border */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500">Avatar Kamu</span>
            <div
              className={`flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-white text-slate-700 ${getProfileBorderClass(
                shop.equippedBorder
              )}`}
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profil'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-4 w-4" />
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <LiveMascot
            state="idle"
            persona={previewPersona}
            size="sm"
            skinOverride={shop.equippedSkin}
            accessoryOverride={shop.equippedAccessory}
          />
          <div className="mt-1 flex items-center gap-1 rounded-full bg-slate-100 p-1">
            {(
              [
                ['baik', 'Baik'],
                ['netral', 'Netral'],
                ['sarkas', 'Sarkas'],
                ['marah', 'Marah'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  playPop();
                  setPreviewPersona(id);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold transition ${
                  previewPersona === id
                    ? id === 'marah'
                      ? 'bg-rose-500 text-white shadow-xs'
                      : 'bg-white text-[#0369A1] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
            Ketuk maskot atau pilih ekspresi untuk preview!
          </p>
        </div>
      </div>

      {/* Status Toast */}
      <AnimatePresence>
        {bannerMsg && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={WOBBLE_SPRING}
            className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
              bannerMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {bannerMsg.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shop Category Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-bold">
        {(
          [
            ['quota', 'Kuota', Clock],
            ['mascot', 'Maskot', Palette],
            ['border', 'Border', Crown],
          ] as Array<[ShopTab, string, typeof Clock]>
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                playPop();
                setTab(key);
              }}
              className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition-colors ${
                active ? 'text-[#0284C7]' : 'text-slate-600'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="shop-tab-pill"
                  transition={RELAXED_SPRING}
                  className="absolute inset-0 rounded-xl bg-white shadow-xs"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {tab === 'quota' && (
          <motion.div
            key="shop-quota"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={WOBBLE_SPRING}
            className="flex flex-col gap-3"
          >
            {QUOTA_PACKAGES.map((pkg) => {
              const affordable = availableXp >= pkg.priceXp;
              const busy = redeemingId === pkg.id;
              return (
                <div
                  key={pkg.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#0284C7]">
                      <Clock className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A]">{pkg.label}</p>
                      <p className="text-xs text-slate-500">{pkg.desc}</p>
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={JELLY_TAP}
                    transition={WOBBLE_SPRING}
                    disabled={busy || !affordable}
                    onClick={() => void handleRedeemQuota(pkg)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      affordable
                        ? 'bg-[#0284C7] text-white shadow-[0_3px_0_#0369A1]'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    {busy ? 'Proses...' : `${pkg.priceXp} XP`}
                  </motion.button>
                </div>
              );
            })}
            <p className="px-1 text-[11px] text-slate-400">
              Catatan: Kuota bonus dari penukaran XP berlaku untuk hari ini (maks +30 menit/hari).
            </p>
          </motion.div>
        )}

        {tab === 'mascot' && (
          <motion.div
            key="shop-mascot"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={WOBBLE_SPRING}
            className="flex flex-col gap-5"
          >
            <div>
              <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Warna Maskot
              </h2>
              <div className="flex flex-col gap-2.5">
                {mascotSkins.map((item) => {
                  const unlocked = shop.unlockedIds.includes(item.id);
                  const equipped = shop.equippedSkin === item.id;
                  const affordable = availableXp >= item.priceXp;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="h-9 w-9 shrink-0 rounded-xl border-2 border-white shadow-sm ring-1 ring-slate-200"
                          style={{ backgroundColor: item.previewColor }}
                        />
                        <div>
                          <p className="text-sm font-extrabold text-[#0F172A]">{item.name}</p>
                          <p className="text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={JELLY_TAP}
                        transition={WOBBLE_SPRING}
                        disabled={equipped || (!unlocked && !affordable)}
                        onClick={() => handleBuyOrEquip(item)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                          equipped
                            ? 'bg-emerald-50 text-emerald-700'
                            : unlocked
                              ? 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
                              : affordable
                                ? 'bg-amber-500 text-white shadow-[0_3px_0_#d97706]'
                                : 'cursor-not-allowed bg-slate-100 text-slate-400'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Dipakai
                          </>
                        ) : unlocked ? (
                          'Pakai'
                        ) : (
                          `${item.priceXp} XP`
                        )}
                      </motion.button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Aksesori Maskot
              </h2>
              <div className="flex flex-col gap-2.5">
                {mascotAccessories.map((item) => {
                  const unlocked = shop.unlockedIds.includes(item.id);
                  const equipped = shop.equippedAccessory === item.id;
                  const affordable = availableXp >= item.priceXp;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                          style={{ backgroundColor: item.previewColor }}
                        >
                          <ShoppingBag className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-extrabold text-[#0F172A]">{item.name}</p>
                          <p className="text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={JELLY_TAP}
                        transition={WOBBLE_SPRING}
                        disabled={equipped || (!unlocked && !affordable)}
                        onClick={() => handleBuyOrEquip(item)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                          equipped
                            ? 'bg-emerald-50 text-emerald-700'
                            : unlocked
                              ? 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
                              : affordable
                                ? 'bg-amber-500 text-white shadow-[0_3px_0_#d97706]'
                                : 'cursor-not-allowed bg-slate-100 text-slate-400'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Dipakai
                          </>
                        ) : unlocked ? (
                          'Pakai'
                        ) : (
                          `${item.priceXp} XP`
                        )}
                      </motion.button>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {tab === 'border' && (
          <motion.div
            key="shop-border"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={WOBBLE_SPRING}
            className="flex flex-col gap-2.5"
          >
            {profileBorders.map((item) => {
              const unlocked = shop.unlockedIds.includes(item.id);
              const equipped = shop.equippedBorder === item.id;
              const affordable = availableXp >= item.priceXp;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 ${getProfileBorderClass(
                        item.id as ShopState['equippedBorder']
                      )}`}
                    >
                      <UserIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A]">{item.name}</p>
                      <p className="text-[11px] text-slate-500">{item.desc}</p>
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={JELLY_TAP}
                    transition={WOBBLE_SPRING}
                    disabled={equipped || (!unlocked && !affordable)}
                    onClick={() => handleBuyOrEquip(item)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                      equipped
                        ? 'bg-emerald-50 text-emerald-700'
                        : unlocked
                          ? 'bg-sky-50 text-[#0284C7] hover:bg-sky-100'
                          : affordable
                            ? 'bg-amber-500 text-white shadow-[0_3px_0_#d97706]'
                            : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Dipakai
                      </>
                    ) : unlocked ? (
                      'Pakai'
                    ) : (
                      `${item.priceXp} XP`
                    )}
                  </motion.button>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
