import { useEffect, useRef } from 'react';
import { Anchor, Award, Flame, Pause, Save, Shield, Snowflake, Sparkles, Sword, Volume2, VolumeX, Zap } from 'lucide-react';
import { FRUITS, SWORDS } from '../game/data';
import { formatNumber } from '../game/rules';
import type { FruitId, HudSnapshot, SkillKey, WeaponSlot } from '../game/types';

interface HudProps {
  snap: HudSnapshot;
  onBindMinimap: (el: HTMLCanvasElement | null) => void;
  onSelectWeapon: (slot: WeaponSlot) => void;
  onCastSkill: (key: SkillKey) => void;
  onToggleHaki: () => void;
  onToggleBoat: () => void;
  onOpenStats: () => void;
  onSave: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

function FruitIcon({ id, className }: { id: FruitId; className?: string }) {
  if (id === 'flame') return <Flame className={className} />;
  if (id === 'ice') return <Snowflake className={className} />;
  if (id === 'rumble') return <Zap className={className} />;
  return <Sparkles className={className} />;
}

export function Hud({
  snap,
  onBindMinimap,
  onSelectWeapon,
  onCastSkill,
  onToggleHaki,
  onToggleBoat,
  onOpenStats,
  onSave,
  onToggleMute,
  onPause,
}: HudProps) {
  const miniRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onBindMinimap(miniRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
  const enPct = Math.max(0, Math.min(100, (snap.energy / Math.max(1, snap.maxEnergy)) * 100));
  const expPct = Math.max(0, Math.min(100, (snap.exp / Math.max(1, snap.expToNext)) * 100));
  const fruitDef = snap.fruit ? FRUITS[snap.fruit] : null;
  const skillKeys: SkillKey[] = ['Z', 'X', 'C', 'V'];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Location / Boss HP / Minimap & Utilities */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Current Island & Active Quest Tracker */}
        <div className="flex flex-col gap-2">
          <div className="rounded-lg border-[3px] border-slate-900 bg-slate-900/85 px-3 py-1.5 text-white shadow-[0_4px_0_rgba(15,23,42,0.85)]">
            <div className="font-display text-base font-extrabold leading-tight text-amber-300">
              {snap.currentIsland}
            </div>
            <div className="text-[11px] font-semibold text-slate-200 tabular-nums">
              {snap.onBoat ? 'Đang lái Thuyền Gỗ' : snap.dragonActive ? 'Dạng Rồng Khổng Lồ' : snap.logiaActive ? 'Hệ Logia (Miễn nhiễm)' : 'Sẵn sàng chiến đấu'}
            </div>
          </div>

          {snap.activeQuest && (
            <div className="w-60 rounded-lg border-[3px] border-slate-900 bg-[#1e293b]/92 p-2.5 text-white shadow-[0_4px_0_rgba(15,23,42,0.85)]">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-amber-300">
                <span className="truncate">{snap.activeQuest.def.title}</span>
                <span className="tabular-nums shrink-0">
                  {snap.activeQuest.progress}/{snap.activeQuest.def.required}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded bg-slate-950 border border-slate-700">
                <div
                  className="h-full bg-amber-400 transition-transform duration-150 origin-left"
                  style={{
                    transform: `scaleX(${Math.min(1, snap.activeQuest.progress / snap.activeQuest.def.required)})`,
                  }}
                />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-slate-300 tabular-nums">
                Thưởng: ${formatNumber(snap.activeQuest.def.rewardBeli)} · {formatNumber(snap.activeQuest.def.rewardExp)} EXP
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Boss Bar & Toasts */}
        <div className="flex flex-1 flex-col items-center gap-2 px-2">
          {snap.bossHud && (
            <div className="w-full max-w-md rounded-xl border-[3px] border-slate-900 bg-slate-950/90 px-3.5 py-2 text-white shadow-[0_5px_0_rgba(15,23,42,0.9)]">
              <div className="flex items-center justify-between text-sm font-extrabold">
                <span className="font-display text-amber-300">{snap.bossHud.name}</span>
                <span className="text-xs text-slate-300 tabular-nums">
                  Lv.{snap.bossHud.level} · {formatNumber(snap.bossHud.hp)}/{formatNumber(snap.bossHud.maxHp)}
                </span>
              </div>
              <div className="mt-1 h-3.5 w-full overflow-hidden rounded bg-slate-800 border border-slate-700">
                <div
                  className="h-full origin-left transition-transform duration-100"
                  style={{
                    backgroundColor: snap.bossHud.color,
                    transform: `scaleX(${Math.max(0, snap.bossHud.hp / Math.max(1, snap.bossHud.maxHp))})`,
                  }}
                />
              </div>
            </div>
          )}

          {snap.toasts.length > 0 && (
            <div className="flex flex-col items-center gap-1.5">
              {snap.toasts.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-lg border-2 border-slate-900 px-3.5 py-1.5 text-center text-xs font-extrabold shadow-[0_3px_0_#0f172a] sm:text-sm ${
                    t.tone === 'gold'
                      ? 'bg-amber-400 text-slate-950'
                      : t.tone === 'fruit'
                        ? 'bg-violet-600 text-white'
                        : t.tone === 'danger'
                          ? 'bg-red-600 text-white'
                          : 'bg-sky-600 text-white'
                  }`}
                >
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top-Right: Minimap & Utility Icon Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenStats();
              }}
              aria-label="Mở bảng chỉ số (M)"
              title="Chỉ số (M)"
              className="relative flex h-9 items-center gap-1.5 cursor-pointer rounded-lg border-[3px] border-slate-900 bg-amber-400 px-2.5 text-xs font-extrabold text-slate-950 shadow-[0_3px_0_#0f172a] hover:bg-amber-300 active:translate-y-0.5 whitespace-nowrap shrink-0"
            >
              <span>Chỉ Số [M]</span>
              {snap.statPoints > 0 && (
                <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                  +{snap.statPoints}
                </span>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSave();
              }}
              aria-label="Lưu Game"
              title={snap.lastSavedAt ? `Lưu Game (Lần cuối: ${snap.lastSavedAt})` : 'Lưu Game'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-[3px] border-slate-900 bg-emerald-500 text-white shadow-[0_3px_0_#0f172a] hover:bg-emerald-400 active:translate-y-0.5"
            >
              <Save className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={snap.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              title={snap.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-[3px] border-slate-900 bg-slate-800 text-white shadow-[0_3px_0_#0f172a] hover:bg-slate-700 active:translate-y-0.5"
            >
              {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Tạm dừng (P)"
              title="Tạm dừng (P)"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-[3px] border-slate-900 bg-slate-800 text-white shadow-[0_3px_0_#0f172a] hover:bg-slate-700 active:translate-y-0.5"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border-[3px] border-slate-900 bg-[#0e69a1] shadow-[0_4px_0_rgba(15,23,42,0.9)]">
            <canvas ref={miniRef} width={132} height={132} className="block h-[132px] w-[132px]" />
          </div>
        </div>
      </div>

      {/* Interaction prompt floating above bottom bar */}
      {snap.nearbyPrompt && (
        <div className="pointer-events-none flex justify-center pb-2">
          <div className="rounded-lg border-[3px] border-slate-900 bg-amber-300 px-4 py-1.5 text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#0f172a]">
            [{snap.nearbyPrompt.key}] {snap.nearbyPrompt.label}
          </div>
        </div>
      )}

      {/* Bottom Row: Classic Blox Fruits Stats (left) + Weapon & Skill Hotbar (center) + Quick Actions (right) */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* Bottom-Left: Level, HP (Green), Energy (Blue), Beli ($) & Bounty */}
        <div className="w-[260px] rounded-xl border-[3px] border-slate-900 bg-slate-950/90 p-2.5 text-white shadow-[0_5px_0_rgba(15,23,42,0.9)]">
          <div className="flex items-center justify-between">
            <div className="font-display text-lg font-extrabold leading-none text-amber-300 tabular-nums">
              Lv. {snap.level}
            </div>
            <div className="text-[11px] font-bold text-slate-300 tabular-nums">
              EXP {formatNumber(snap.exp)}/{formatNumber(snap.expToNext)}
            </div>
          </div>

          {/* Thin EXP bar */}
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-slate-800">
            <div className="h-full origin-left bg-amber-400" style={{ transform: `scaleX(${expPct / 100})` }} />
          </div>

          {/* HP Bar (Green) */}
          <div className="relative mt-2 h-5 w-full overflow-hidden rounded-md border-2 border-slate-900 bg-slate-800">
            <div
              className="h-full origin-left bg-emerald-500 transition-transform duration-100"
              style={{ transform: `scaleX(${hpPct / 100})` }}
            />
            <span className="text-stroke-sm absolute inset-0 flex items-center justify-between px-2 text-[11px] font-extrabold text-white tabular-nums">
              <span>MÁU</span>
              <span>
                {formatNumber(snap.hp)}/{formatNumber(snap.maxHp)}
              </span>
            </span>
          </div>

          {/* Energy Bar (Blue) */}
          <div className="relative mt-1.5 h-5 w-full overflow-hidden rounded-md border-2 border-slate-900 bg-slate-800">
            <div
              className="h-full origin-left bg-sky-500 transition-transform duration-100"
              style={{ transform: `scaleX(${enPct / 100})` }}
            />
            <span className="text-stroke-sm absolute inset-0 flex items-center justify-between px-2 text-[11px] font-extrabold text-white tabular-nums">
              <span>NĂNG LƯỢNG</span>
              <span>
                {formatNumber(snap.energy)}/{formatNumber(snap.maxEnergy)}
              </span>
            </span>
          </div>

          {/* Beli & Bounty */}
          <div className="mt-2 flex items-center justify-between text-xs font-extrabold tabular-nums">
            <span className="text-emerald-400">${formatNumber(snap.beli)} Beli</span>
            <span className="flex items-center gap-1 text-amber-300">
              <Award className="h-3.5 w-3.5" />
              {formatNumber(snap.bounty)}
            </span>
          </div>
        </div>

        {/* Bottom-Center: Weapon Slots (1,2,3) + Skill Slots (Z,X,C,V) */}
        <div className="pointer-events-auto mx-auto flex items-end gap-1.5 rounded-xl border-[3px] border-slate-900 bg-slate-950/90 p-2 shadow-[0_5px_0_rgba(15,23,42,0.9)]">
          {/* Slot 1: Melee */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon(1);
            }}
            className={`relative flex h-14 w-14 cursor-pointer flex-col items-center justify-center rounded-lg border-[3px] transition-transform ${
              snap.weaponSlot === 1
                ? 'border-amber-300 bg-amber-500/30 text-amber-200 -translate-y-1'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span className="absolute left-1 top-0.5 text-[10px] font-extrabold text-slate-300">1</span>
            <Shield className="h-5 w-5" />
            <span className="mt-0.5 text-[9px] font-bold">Tay</span>
          </button>

          {/* Slot 2: Sword */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon(2);
            }}
            className={`relative flex h-14 w-14 cursor-pointer flex-col items-center justify-center rounded-lg border-[3px] transition-transform ${
              snap.weaponSlot === 2
                ? 'border-amber-300 bg-sky-500/30 text-sky-100 -translate-y-1'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span className="absolute left-1 top-0.5 text-[10px] font-extrabold text-slate-300">2</span>
            <Sword className="h-5 w-5" />
            <span className="mt-0.5 max-w-[48px] truncate text-[9px] font-bold">
              {SWORDS[snap.equippedSword].name.split(' ')[0]}
            </span>
          </button>

          {/* Slot 3: Blox Fruit */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon(3);
            }}
            className={`relative flex h-14 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border-[3px] transition-transform ${
              snap.weaponSlot === 3
                ? 'border-amber-300 bg-violet-600/50 text-white -translate-y-1'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span className="absolute left-1 top-0.5 text-[10px] font-extrabold text-slate-300">3</span>
            {snap.fruit ? (
              <>
                <FruitIcon id={snap.fruit} className="h-5 w-5" />
                <span className="mt-0.5 text-[9px] font-extrabold">{fruitDef?.shortName}</span>
                <span className="text-[8px] font-bold text-amber-300 tabular-nums">M.{snap.fruitMastery}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5 opacity-40" />
                <span className="mt-0.5 text-[9px] font-bold opacity-60">Trống</span>
              </>
            )}
          </button>

          {/* Divider */}
          <div className="mx-1 h-11 w-[2px] bg-slate-700" />

          {/* Fruit Skill Slots: Z, X, C, V */}
          {skillKeys.map((k) => {
            const skill = fruitDef?.skills[k];
            const locked = !fruitDef || snap.fruitMastery < (skill?.masteryReq ?? 999);
            const cd = snap.cooldowns[k];
            const onCd = cd > 0.05;
            return (
              <button
                key={k}
                type="button"
                tabIndex={-1}
                disabled={!fruitDef}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCastSkill(k);
                }}
                title={skill ? `[${k}] ${skill.name} — ${skill.desc} (M.${skill.masteryReq})` : 'Chưa có Trái Ác Quỷ'}
                className={`relative flex h-14 w-14 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border-[3px] text-white transition-transform ${
                  locked
                    ? 'border-slate-700 bg-slate-900/90 text-slate-500 cursor-not-allowed'
                    : onCd
                      ? 'border-slate-600 bg-slate-800'
                      : 'border-amber-400/90 bg-slate-800 hover:-translate-y-0.5 hover:bg-slate-700'
                }`}
              >
                <span className="absolute left-1 top-0.5 text-[10px] font-extrabold text-amber-300">{k}</span>
                {onCd && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-sm font-extrabold text-white tabular-nums">
                    {cd.toFixed(1)}
                  </div>
                )}
                <span className="mt-1.5 text-[10px] font-extrabold leading-tight text-center px-0.5 line-clamp-2">
                  {skill ? (locked ? `M.${skill.masteryReq}` : skill.name.split(' ').slice(0, 2).join(' ')) : '--'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Right: Haki [J] & Wooden Boat [B] Toggles */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHaki();
            }}
            className={`flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl border-[3px] border-slate-900 px-3 text-xs font-extrabold shadow-[0_4px_0_#0f172a] active:translate-y-0.5 whitespace-nowrap shrink-0 ${
              snap.hakiOn ? 'bg-indigo-900 text-purple-200 ring-2 ring-purple-400' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            <span>Haki [J]</span>
            <span className="text-[10px] opacity-80">{snap.hakiOn ? '+20% DMG' : 'Đang tắt'}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBoat();
            }}
            className={`flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl border-[3px] border-slate-900 px-3 text-xs font-extrabold shadow-[0_4px_0_#0f172a] active:translate-y-0.5 whitespace-nowrap shrink-0 ${
              snap.onBoat ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
          >
            <Anchor className="h-4 w-4" />
            <span className="text-[10px]">Thuyền [B]</span>
          </button>
        </div>
      </div>
    </div>
  );
}
