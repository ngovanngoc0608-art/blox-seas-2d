import { useState } from 'react';
import { Flame, Snowflake, Sparkles, X, Zap } from 'lucide-react';
import { FRUITS, GACHA_COST, QUESTS, SWORD_LIST } from '../game/data';
import { formatNumber } from '../game/rules';
import type { FruitId, HudSnapshot, PlayerStats, SwordId } from '../game/types';

interface ModalsProps {
  snap: HudSnapshot;
  onCloseModal: () => void;
  onAcceptQuest: (id: string) => void;
  onBuyOrEquipSword: (id: SwordId) => void;
  onRollGacha: () => FruitId | null;
  onAllocateStat: (key: keyof PlayerStats, amount?: number) => void;
  onResume: () => void;
  onSave: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onRespawn: () => void;
}

function FruitBadgeIcon({ id, className }: { id: FruitId; className?: string }) {
  if (id === 'flame') return <Flame className={className} />;
  if (id === 'ice') return <Snowflake className={className} />;
  if (id === 'rumble') return <Zap className={className} />;
  return <Sparkles className={className} />;
}

export function Modals({
  snap,
  onCloseModal,
  onAcceptQuest,
  onBuyOrEquipSword,
  onRollGacha,
  onAllocateStat,
  onResume,
  onSave,
  onRestart,
  onTitle,
  onRespawn,
}: ModalsProps) {
  const [spinning, setSpinning] = useState(false);
  const [revealFruit, setRevealFruit] = useState<FruitId | null>(snap.lastGachaFruit);

  const handleSpin = () => {
    if (spinning || snap.beli < GACHA_COST) return;
    setSpinning(true);
    window.setTimeout(() => {
      const rolled = onRollGacha();
      setRevealFruit(rolled);
      setSpinning(false);
    }, 520);
  };

  if (snap.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
        <div className="w-full max-w-sm rounded-2xl border-4 border-slate-900 bg-slate-100 p-6 text-slate-900 shadow-[0_8px_0_#0f172a]">
          <h2 className="font-display text-center text-3xl font-extrabold text-slate-900">Tạm Dừng</h2>
          <p className="mt-1 text-center text-xs font-semibold text-slate-600 tabular-nums">
            Lv.{snap.level} · ${formatNumber(snap.beli)} Beli · Bounty {formatNumber(snap.bounty)}
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="font-display cursor-pointer rounded-xl border-[3px] border-slate-900 bg-emerald-500 py-2.5 text-lg font-extrabold text-white shadow-[0_4px_0_#0f172a] hover:bg-emerald-400"
            >
              Tiếp Tục
            </button>
            <button
              type="button"
              onClick={onSave}
              className="font-display cursor-pointer rounded-xl border-[3px] border-slate-900 bg-amber-400 py-2.5 text-lg font-extrabold text-slate-950 shadow-[0_4px_0_#0f172a] hover:bg-amber-300"
            >
              Lưu Game
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="font-display cursor-pointer rounded-xl border-[3px] border-slate-900 bg-sky-500 py-2.5 text-lg font-extrabold text-white shadow-[0_4px_0_#0f172a] hover:bg-sky-400"
            >
              Chơi Lại Từ Đầu
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="font-display cursor-pointer rounded-xl border-[3px] border-slate-900 bg-slate-200 py-2.5 text-lg font-extrabold text-slate-800 shadow-[0_4px_0_#0f172a] hover:bg-slate-300"
            >
              Màn Hình Chính
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'gameover') {
    const g = snap.gameOverSnapshot;
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
        <div className="w-full max-w-md rounded-2xl border-4 border-slate-900 bg-slate-100 p-6 text-slate-900 shadow-[0_8px_0_#0f172a]">
          <h2 className="font-display text-center text-4xl font-extrabold text-red-600">Bị Hạ Gục!</h2>
          <p className="mt-1 text-center text-sm font-semibold text-slate-600">
            Bạn vẫn giữ nguyên Level, Beli, Kiếm và Trái Ác Quỷ khi hồi sinh.
          </p>
          {g && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border-2 border-slate-900 bg-white p-2.5">
                <div className="text-[11px] font-bold text-slate-500">Cấp Độ</div>
                <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">{g.level}</div>
              </div>
              <div className="rounded-xl border-2 border-slate-900 bg-white p-2.5">
                <div className="text-[11px] font-bold text-slate-500">Đã Hạ</div>
                <div className="font-display text-2xl font-extrabold text-emerald-600 tabular-nums">{g.defeatedCount}</div>
              </div>
              <div className="rounded-xl border-2 border-slate-900 bg-white p-2.5">
                <div className="text-[11px] font-bold text-slate-500">Bounty</div>
                <div className="font-display text-xl font-extrabold text-amber-600 tabular-nums">{formatNumber(g.bounty)}</div>
              </div>
            </div>
          )}
          <div className="mt-5 flex gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRespawn}
              className="font-display flex-1 cursor-pointer rounded-xl border-[3px] border-slate-900 bg-amber-400 py-3 text-xl font-extrabold text-slate-950 shadow-[0_4px_0_#0f172a] hover:bg-amber-300"
            >
              Hồi Sinh
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="font-display cursor-pointer rounded-xl border-[3px] border-slate-900 bg-slate-200 px-5 py-3 text-lg font-extrabold text-slate-900 shadow-[0_4px_0_#0f172a] hover:bg-slate-300"
            >
              Trang Chủ
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (snap.modal === 'none') return null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="relative w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border-4 border-slate-900 bg-[#fffaf0] p-5 text-slate-900 shadow-[0_8px_0_#0f172a]">
        <button
          type="button"
          onClick={onCloseModal}
          aria-label="Đóng"
          className="absolute right-3.5 top-3.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-2 border-slate-900 bg-red-500 text-white shadow-[0_2px_0_#0f172a] hover:bg-red-400"
        >
          <X className="h-5 w-5" />
        </button>

        {/* QUEST MODAL */}
        {snap.modal === 'quest' && (
          <div>
            <h2 className="font-display text-3xl font-extrabold text-slate-900">Bảng Nhiệm Vụ</h2>
            <p className="text-xs font-semibold text-slate-600">
              Chọn nhiệm vụ để săn quái, nhận thưởng Beli & EXP lên cấp nhanh hơn.
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {QUESTS.map((q) => {
                const isActive = snap.activeQuest?.def.id === q.id;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-3 rounded-xl border-[3px] border-slate-900 bg-white p-3"
                  >
                    <div>
                      <div className="font-display text-lg font-extrabold leading-tight">
                        {q.title} <span className="text-xs font-bold text-slate-500">(Lv.{q.levelReq}+)</span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                        Đánh bại {q.required} {q.targetName} · Thưởng ${formatNumber(q.rewardBeli)} &amp; {formatNumber(q.rewardExp)} EXP
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAcceptQuest(q.id)}
                      className={`cursor-pointer rounded-lg border-2 border-slate-900 px-3.5 py-2 text-xs font-extrabold shadow-[0_3px_0_#0f172a] whitespace-nowrap shrink-0 ${
                        isActive ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      }`}
                    >
                      {isActive ? 'Đang làm' : 'Nhận NV'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SWORD SHOP MODAL */}
        {snap.modal === 'sword' && (
          <div>
            <h2 className="font-display text-3xl font-extrabold text-slate-900">Cửa Hàng Kiếm</h2>
            <p className="text-xs font-semibold text-emerald-700 tabular-nums">
              Số dư hiện tại: ${formatNumber(snap.beli)} Beli
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {SWORD_LIST.map((sw) => {
                const owned = snap.ownedSwords.includes(sw.id);
                const equipped = snap.equippedSword === sw.id;
                const canAfford = snap.beli >= sw.price;
                return (
                  <div
                    key={sw.id}
                    className="flex items-center justify-between gap-3 rounded-xl border-[3px] border-slate-900 bg-white p-3"
                  >
                    <div>
                      <div className="font-display text-lg font-extrabold leading-tight">
                        {sw.name}{' '}
                        <span className="text-xs font-bold text-amber-600">+{sw.bonusDamage} DMG</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-600">{sw.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBuyOrEquipSword(sw.id)}
                      disabled={!owned && !canAfford}
                      className={`cursor-pointer rounded-lg border-2 border-slate-900 px-4 py-2 text-xs font-extrabold shadow-[0_3px_0_#0f172a] whitespace-nowrap shrink-0 ${
                        equipped
                          ? 'bg-emerald-500 text-white'
                          : owned
                            ? 'bg-sky-500 text-white hover:bg-sky-400'
                            : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? 'Đang dùng' : owned ? 'Trang bị' : `$${formatNumber(sw.price)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GACHA FRUIT DEALER COUSIN MODAL */}
        {snap.modal === 'gacha' && (
          <div>
            <h2 className="font-display text-3xl font-extrabold text-violet-800">
              Gacha Trái Ác Quỷ
            </h2>
            <p className="text-xs font-semibold text-slate-600 tabular-nums">
              Mỗi lượt quay: ${formatNumber(GACHA_COST)} Beli · Bạn có ${formatNumber(snap.beli)} Beli
            </p>

            {/* Preview Box */}
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border-[3px] border-slate-900 bg-violet-100 p-5 text-center">
              {revealFruit ? (
                <>
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-slate-900 text-white shadow-[0_4px_0_#0f172a] ${
                      spinning ? 'animate-spin' : ''
                    }`}
                    style={{ backgroundColor: FRUITS[revealFruit].primaryColor }}
                  >
                    <FruitBadgeIcon id={revealFruit} className="h-8 w-8" />
                  </div>
                  <div className="font-display mt-3 text-2xl font-extrabold text-slate-900">
                    {FRUITS[revealFruit].name}
                  </div>
                  <div className="text-xs font-bold text-violet-800">
                    {FRUITS[revealFruit].type} · Độ hiếm: {FRUITS[revealFruit].rarity}
                  </div>
                </>
              ) : (
                <div className="py-3 text-sm font-bold text-slate-700">
                  Nhấn nút bên dưới để quay ngẫu nhiên Lửa, Băng, Sấm Sét hoặc Rồng Thần Thoại!
                </div>
              )}

              <button
                type="button"
                disabled={spinning || snap.beli < GACHA_COST}
                onClick={handleSpin}
                className={`font-display mt-4 cursor-pointer rounded-xl border-[3px] border-slate-900 px-8 py-2.5 text-xl font-extrabold shadow-[0_4px_0_#0f172a] ${
                  snap.beli >= GACHA_COST
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                }`}
              >
                {spinning ? 'Đang quay...' : `Quay Ngay ($${formatNumber(GACHA_COST)})`}
              </button>
            </div>

            {/* Fruit drop rates list */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              {Object.values(FRUITS).map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-2 rounded-lg border-2 border-slate-900 bg-white px-2.5 py-2 text-xs"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-slate-900 text-white"
                    style={{ backgroundColor: f.primaryColor }}
                  >
                    <FruitBadgeIcon id={f.id} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-extrabold text-slate-900">{f.shortName} ({f.rarity})</div>
                    <div className="text-[10px] font-semibold text-slate-500 tabular-nums">{f.type} · {f.weight}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STATS MENU (M) */}
        {snap.modal === 'stats' && (
          <div>
            <h2 className="font-display text-3xl font-extrabold text-slate-900">Nâng Điểm Chỉ Số</h2>
            <p className="mt-0.5 text-sm font-bold text-amber-700 tabular-nums">
              Điểm tiềm năng còn lại: {snap.statPoints} (Mỗi cấp nhận +3 điểm)
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {(
                [
                  { key: 'melee', label: 'Melee (Cận chiến)', desc: 'Tăng Năng lượng tối đa & sát thương đấm', color: 'bg-sky-500' },
                  { key: 'defense', label: 'Defense (Phòng thủ)', desc: 'Tăng Máu tối đa', color: 'bg-emerald-500' },
                  { key: 'sword', label: 'Sword (Kiếm thuật)', desc: 'Tăng sát thương Kiếm', color: 'bg-rose-500' },
                  { key: 'fruit', label: 'Blox Fruit (Trái Ác Quỷ)', desc: 'Tăng sát thương kỹ năng Z, X, C, V', color: 'bg-violet-600' },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border-[3px] border-slate-900 bg-white p-3"
                >
                  <div>
                    <div className="font-display text-lg font-extrabold leading-tight text-slate-900">
                      {item.label}: <span className="tabular-nums text-amber-600">{snap.stats[item.key]}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-600">{item.desc}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={snap.statPoints <= 0}
                      onClick={() => onAllocateStat(item.key, 1)}
                      className={`h-10 cursor-pointer rounded-lg border-2 border-slate-900 px-3 text-sm font-extrabold text-white shadow-[0_3px_0_#0f172a] ${
                        snap.statPoints > 0 ? `${item.color} hover:opacity-90` : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      +1
                    </button>
                    {snap.statPoints >= 3 && (
                      <button
                        type="button"
                        onClick={() => onAllocateStat(item.key, 3)}
                        className="h-10 cursor-pointer rounded-lg border-2 border-slate-900 bg-amber-400 px-3 text-sm font-extrabold text-slate-950 shadow-[0_3px_0_#0f172a] hover:bg-amber-300"
                      >
                        +3
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {snap.fruit && (
              <div className="mt-4 rounded-xl border-2 border-slate-900 bg-violet-50 p-3 text-xs font-bold text-violet-900">
                Trái đang dùng: {FRUITS[snap.fruit].name} · Mastery Lv.{snap.fruitMastery} ({snap.fruitMasteryExp}/{snap.fruitMasteryNext} EXP)
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
