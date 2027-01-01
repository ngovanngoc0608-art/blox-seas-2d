import { useCallback, useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { Modals } from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { BloxSeasEngine } from './game/engine';
import { expRequiredForLevel, loadSavedData } from './game/rules';
import type { HudSnapshot } from './game/types';

function createInitialSnapshot(): HudSnapshot {
  const hasSave = typeof window !== 'undefined' && loadSavedData() !== null;
  return {
    phase: 'title',
    modal: 'none',
    muted: false,
    hasSave,
    lastSavedAt: null,
    level: 1,
    exp: 0,
    expToNext: expRequiredForLevel(1),
    hp: 162,
    maxHp: 162,
    energy: 138,
    maxEnergy: 138,
    beli: 600,
    bounty: 0,
    statPoints: 3,
    stats: { melee: 1, defense: 1, sword: 1, fruit: 1 },
    weaponSlot: 2,
    ownedSwords: ['katana'],
    equippedSword: 'katana',
    fruit: null,
    fruitMastery: 0,
    fruitMasteryExp: 0,
    fruitMasteryNext: 1,
    hakiOn: false,
    onBoat: false,
    dragonActive: false,
    dragonRatio: 0,
    cooldowns: { Z: 0, X: 0, C: 0, V: 0 },
    activeQuest: null,
    currentIsland: 'Đảo Khởi Đầu',
    nearbyPrompt: null,
    bossHud: null,
    lastGachaFruit: null,
    defeatedCount: 0,
    bossesDefeated: 0,
    toasts: [],
    logiaActive: false,
    gameOverSnapshot: null,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BloxSeasEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot>(() => createInitialSnapshot());

  useEffect(() => {
    const engine = new BloxSeasEngine((next) => setSnap(next));
    engineRef.current = engine;
    if (canvasRef.current) {
      engine.mount(canvasRef.current, null);
    }
    return () => {
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  const handleBindMinimap = useCallback((el: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(el);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#1482c4]">
      {/* Isolated full-bleed live gameplay canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="block h-full w-full cursor-crosshair"
      />

      {snap.phase === 'title' && (
        <TitleScreen
          hasSave={snap.hasSave}
          onStart={() => engineRef.current?.startNewGame()}
          onContinue={() => engineRef.current?.continueSavedGame()}
        />
      )}

      {snap.phase === 'playing' && (
        <Hud
          snap={snap}
          onBindMinimap={handleBindMinimap}
          onSelectWeapon={(s) => engineRef.current?.selectWeapon(s)}
          onCastSkill={(k) => engineRef.current?.triggerSkillFromUi(k)}
          onToggleHaki={() => engineRef.current?.toggleHaki()}
          onToggleBoat={() => engineRef.current?.toggleBoat()}
          onOpenStats={() => engineRef.current?.openModal('stats')}
          onSave={() => engineRef.current?.manualSave()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.togglePause()}
        />
      )}

      <Modals
        snap={snap}
        onCloseModal={() => engineRef.current?.closeModal()}
        onAcceptQuest={(id) => engineRef.current?.acceptQuest(id)}
        onBuyOrEquipSword={(id) => engineRef.current?.buyOrEquipSword(id)}
        onRollGacha={() => engineRef.current?.rollGacha() ?? null}
        onAllocateStat={(key, amount) => engineRef.current?.allocateStat(key, amount)}
        onResume={() => engineRef.current?.resumeGame()}
        onSave={() => engineRef.current?.manualSave()}
        onRestart={() => engineRef.current?.startNewGame()}
        onTitle={() => engineRef.current?.returnToTitle()}
        onRespawn={() => engineRef.current?.respawnAfterDefeat()}
      />
    </main>
  );
}
