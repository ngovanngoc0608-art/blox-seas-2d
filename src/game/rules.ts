import { FRUITS, FRUIT_LIST, ISLANDS, QUESTS, SAVE_KEY, SWORDS, WORLD_SIZE } from './data';
import type {
  ActiveQuest,
  Enemy,
  EnemyKind,
  FruitId,
  IslandDef,
  PlayerData,
  PlayerStats,
  QuestDef,
  SaveData,
  SkillKey,
  SwordId,
} from './types';

export function expRequiredForLevel(level: number): number {
  return Math.round(120 + (level - 1) * 95 + Math.pow(level - 1, 1.5) * 28);
}

export function masteryExpRequired(mastery: number): number {
  return Math.round(45 + (mastery - 1) * 22);
}

export function computeMaxHp(stats: PlayerStats, level: number): number {
  return Math.round(140 + stats.defense * 22 + (level - 1) * 14);
}

export function computeMaxEnergy(stats: PlayerStats, level: number): number {
  return Math.round(120 + stats.melee * 18 + (level - 1) * 8);
}

export function computeMeleeDamage(stats: PlayerStats, hakiOn: boolean, dragonActive: boolean): number {
  const base = 18 + stats.melee * 4.2;
  return Math.round(base * (hakiOn ? 1.2 : 1) * (dragonActive ? 1.35 : 1));
}

export function computeSwordDamage(
  stats: PlayerStats,
  swordId: SwordId,
  hakiOn: boolean,
  dragonActive: boolean
): number {
  const sword = SWORDS[swordId] ?? SWORDS.katana;
  const base = sword.bonusDamage + stats.sword * 5.0;
  return Math.round(base * (hakiOn ? 1.2 : 1) * (dragonActive ? 1.35 : 1));
}

export function computeFruitSkillDamage(
  stats: PlayerStats,
  fruitId: FruitId,
  skillKey: SkillKey,
  mastery: number,
  hakiOn: boolean,
  dragonActive: boolean
): number {
  const def = FRUITS[fruitId];
  const skill = def.skills[skillKey];
  const base = 24 + stats.fruit * 5.4 + mastery * 0.85;
  return Math.round(base * skill.damageMult * (hakiOn ? 1.2 : 1) * (dragonActive ? 1.35 : 1));
}

export function isLogiaImmune(
  playerFruit: FruitId | null,
  playerLevel: number,
  enemyLevel: number,
  enemyIsBoss: boolean,
  attackIsElemental = false
): boolean {
  if (!playerFruit || enemyIsBoss || attackIsElemental) return false;
  const def = FRUITS[playerFruit];
  if (!def.isLogia) return false;
  return playerLevel >= enemyLevel + 5;
}

export function applyIncomingDamage(
  rawDamage: number,
  dragonActive: boolean
): number {
  const reduced = dragonActive ? rawDamage * 0.65 : rawDamage;
  return Math.max(1, Math.round(reduced));
}

export function grantExpAndLevelUp(
  level: number,
  exp: number,
  statPoints: number,
  gainedExp: number
): { level: number; exp: number; expToNext: number; statPoints: number; leveledUp: number } {
  let nextLevel = level;
  let nextExp = exp + gainedExp;
  let nextPoints = statPoints;
  let leveledUp = 0;

  while (nextExp >= expRequiredForLevel(nextLevel) && nextLevel < 300) {
    nextExp -= expRequiredForLevel(nextLevel);
    nextLevel += 1;
    nextPoints += 3;
    leveledUp += 1;
  }

  return {
    level: nextLevel,
    exp: nextExp,
    expToNext: expRequiredForLevel(nextLevel),
    statPoints: nextPoints,
    leveledUp,
  };
}

export function grantMasteryExp(
  mastery: number,
  masteryExp: number,
  gained: number
): { mastery: number; masteryExp: number; leveledUp: number } {
  let m = mastery;
  let e = masteryExp + gained;
  let leveledUp = 0;
  while (e >= masteryExpRequired(m) && m < 100) {
    e -= masteryExpRequired(m);
    m += 1;
    leveledUp += 1;
  }
  return { mastery: m, masteryExp: e, leveledUp };
}

export function getIslandAt(x: number, y: number): IslandDef | null {
  for (const island of ISLANDS) {
    const dx = x - island.cx;
    const dy = y - island.cy;
    if (dx * dx + dy * dy <= island.radius * island.radius) {
      return island;
    }
  }
  return null;
}

export function isWaterAt(x: number, y: number): boolean {
  for (const island of ISLANDS) {
    const dx = x - island.cx;
    const dy = y - island.cy;
    if (dx * dx + dy * dy <= (island.radius + 14) * (island.radius + 14)) {
      return false;
    }
  }
  return true;
}

export function clampToWorld(x: number, y: number, pad = 60): { x: number; y: number } {
  return {
    x: Math.max(pad, Math.min(WORLD_SIZE - pad, x)),
    y: Math.max(pad, Math.min(WORLD_SIZE - pad, y)),
  };
}

export function rollGachaFruit(rng: () => number = Math.random): FruitId {
  const totalWeight = FRUIT_LIST.reduce((acc, f) => acc + f.weight, 0);
  let r = rng() * totalWeight;
  for (const fruit of FRUIT_LIST) {
    r -= fruit.weight;
    if (r <= 0) return fruit.id;
  }
  return 'flame';
}

export function getQuestById(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

export function advanceQuestProgress(
  quest: ActiveQuest | null,
  killedKind: EnemyKind
): { quest: ActiveQuest | null; completed: QuestDef | null } {
  if (!quest) return { quest: null, completed: null };
  const def = getQuestById(quest.questId);
  if (!def || def.enemyKind !== killedKind) {
    return { quest, completed: null };
  }
  const nextProgress = Math.min(def.required, quest.progress + 1);
  if (nextProgress >= def.required) {
    return { quest: null, completed: def };
  }
  return { quest: { questId: quest.questId, progress: nextProgress }, completed: null };
}

export function createEnemyStats(kind: EnemyKind, level: number): {
  maxHp: number;
  damage: number;
  expReward: number;
  beliReward: number;
  bountyReward: number;
  radius: number;
  isBoss: boolean;
} {
  switch (kind) {
    case 'pirate':
      return {
        maxHp: Math.round(90 + level * 20),
        damage: Math.round(10 + level * 1.9),
        expReward: Math.round(70 + level * 16),
        beliReward: Math.round(45 + level * 12),
        bountyReward: 250,
        radius: 22,
        isBoss: false,
      };
    case 'gorilla':
      return {
        maxHp: Math.round(160 + level * 24),
        damage: Math.round(14 + level * 2.2),
        expReward: Math.round(140 + level * 18),
        beliReward: Math.round(95 + level * 10),
        bountyReward: 650,
        radius: 26,
        isBoss: false,
      };
    case 'gorilla_king':
      return {
        maxHp: 2200,
        damage: 58,
        expReward: 1600,
        beliReward: 950,
        bountyReward: 12000,
        radius: 44,
        isBoss: true,
      };
    case 'snowman':
      return {
        maxHp: Math.round(240 + level * 26),
        damage: Math.round(18 + level * 2.1),
        expReward: Math.round(220 + level * 20),
        beliReward: Math.round(140 + level * 11),
        bountyReward: 1100,
        radius: 25,
        isBoss: false,
      };
    case 'ice_admiral':
      return {
        maxHp: 4600,
        damage: 86,
        expReward: 3800,
        beliReward: 2200,
        bountyReward: 28000,
        radius: 42,
        isBoss: true,
      };
    case 'bounty_hunter':
      return {
        maxHp: Math.round(320 + level * 28),
        damage: Math.round(18 + level * 1.6),
        expReward: Math.round(360 + level * 22),
        beliReward: Math.round(260 + level * 14),
        bountyReward: 4200,
        radius: 24,
        isBoss: false,
      };
  }
}

export function serializePlayer(player: PlayerData): SaveData {
  return {
    version: 1,
    level: player.level,
    exp: player.exp,
    beli: player.beli,
    bounty: player.bounty,
    statPoints: player.statPoints,
    stats: { ...player.stats },
    ownedSwords: [...player.ownedSwords],
    equippedSword: player.equippedSword,
    fruit: player.fruit,
    fruitMastery: { ...player.fruitMastery },
    fruitMasteryExp: { ...player.fruitMasteryExp },
    activeQuest: player.activeQuest ? { ...player.activeQuest } : null,
    defeatedCount: player.defeatedCount,
    bossesDefeated: player.bossesDefeated,
    x: Math.round(player.x),
    y: Math.round(player.y),
  };
}

export function isValidSaveData(raw: unknown): raw is SaveData {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Record<string, unknown>;
  if (d.version !== 1) return false;
  if (typeof d.level !== 'number' || d.level < 1) return false;
  if (typeof d.beli !== 'number' || d.beli < 0) return false;
  if (!d.stats || typeof d.stats !== 'object') return false;
  return true;
}

export function loadSavedData(): SaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidSaveData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGameData(player: PlayerData): boolean {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(serializePlayer(player)));
    return true;
  } catch {
    return false;
  }
}

export function findNearestBoss(enemies: Enemy[], px: number, py: number, maxDist = 760): Enemy | null {
  let best: Enemy | null = null;
  let bestDist = maxDist;
  for (const e of enemies) {
    if (!e.isBoss || e.state === 'dead') continue;
    const d = Math.hypot(e.x - px, e.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('vi-VN');
}
