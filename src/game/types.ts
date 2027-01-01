export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ActiveModal = 'none' | 'quest' | 'sword' | 'gacha' | 'stats';

export type FruitId = 'flame' | 'ice' | 'rumble' | 'dragon';

export type FruitType = 'Logia' | 'Zoan Thần Thoại';

export type WeaponSlot = 1 | 2 | 3;

export type SkillKey = 'Z' | 'X' | 'C' | 'V';

export type SwordId = 'katana' | 'dual_katana' | 'bisento' | 'dark_blade';

export type IslandId = 'starter' | 'jungle' | 'frozen' | 'colosseum';

export type NpcRole = 'quest' | 'sword' | 'gacha';

export type EnemyKind =
  | 'pirate'
  | 'gorilla'
  | 'gorilla_king'
  | 'snowman'
  | 'ice_admiral'
  | 'bounty_hunter';

export interface Vec2 {
  x: number;
  y: number;
}

export interface FruitSkillDef {
  key: SkillKey;
  name: string;
  desc: string;
  masteryReq: number;
  cooldown: number;
  energyCost: number;
  damageMult: number;
  range: number;
}

export interface FruitDef {
  id: FruitId;
  name: string;
  shortName: string;
  type: FruitType;
  rarity: 'Hiếm' | 'Sử Thi' | 'Thần Thoại';
  weight: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  auraColor: string;
  isLogia: boolean;
  skills: Record<SkillKey, FruitSkillDef>;
}

export interface SwordDef {
  id: SwordId;
  name: string;
  price: number;
  bonusDamage: number;
  range: number;
  cooldown: number;
  bladeColor: string;
  hiltColor: string;
  desc: string;
}

export interface QuestDef {
  id: string;
  title: string;
  enemyKind: EnemyKind;
  targetName: string;
  required: number;
  levelReq: number;
  rewardExp: number;
  rewardBeli: number;
  rewardBounty: number;
  islandId: IslandId;
}

export interface IslandProp {
  x: number;
  y: number;
  kind: 'palm' | 'jungle_tree' | 'pine' | 'rock' | 'shack' | 'igloo' | 'ruin' | 'pillar' | 'dock' | 'crate' | 'pond';
  scale: number;
  angle?: number;
}

export interface IslandDef {
  id: IslandId;
  name: string;
  levelLabel: string;
  cx: number;
  cy: number;
  radius: number;
  beachWidth: number;
  groundColor: string;
  groundAltColor: string;
  beachColor: string;
  shallowColor: string;
  props: IslandProp[];
  docks: { x: number; y: number; angle: number }[];
}

export interface NpcDef {
  id: string;
  name: string;
  role: NpcRole;
  islandId: IslandId;
  x: number;
  y: number;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  hatColor?: string;
}

export interface PlayerStats {
  melee: number;
  defense: number;
  sword: number;
  fruit: number;
}

export interface ActiveQuest {
  questId: string;
  progress: number;
}

export interface PlayerData {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  level: number;
  exp: number;
  expToNext: number;
  beli: number;
  bounty: number;
  statPoints: number;
  stats: PlayerStats;
  weaponSlot: WeaponSlot;
  ownedSwords: SwordId[];
  equippedSword: SwordId;
  fruit: FruitId | null;
  fruitMastery: Record<FruitId, number>;
  fruitMasteryExp: Record<FruitId, number>;
  hakiOn: boolean;
  onBoat: boolean;
  dragonFormTimer: number;
  dragonFormDuration: number;
  attackTimer: number;
  attackCooldown: number;
  attackSwingDir: number;
  hitFlash: number;
  invulnTimer: number;
  walkDist: number;
  squashX: number;
  squashY: number;
  dashTimer: number;
  dashCooldown: number;
  cooldowns: Record<SkillKey, number>;
  activeQuest: ActiveQuest | null;
  defeatedCount: number;
  bossesDefeated: number;
}

export type EnemyPolicy = 'chaser' | 'charger' | 'kiter' | 'hunter' | 'boss_gorilla' | 'boss_ice';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  name: string;
  policy: EnemyPolicy;
  islandId: IslandId;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  radius: number;
  level: number;
  hp: number;
  maxHp: number;
  damage: number;
  expReward: number;
  beliReward: number;
  bountyReward: number;
  isBoss: boolean;
  fruit?: FruitId;
  colorShirt: string;
  colorPants: string;
  colorSkin: string;
  colorHair: string;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  telegraphType: 'none' | 'circle' | 'line';
  telegraphRadius: number;
  telegraphX: number;
  telegraphY: number;
  stunTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  hitFlash: number;
  koTimer: number;
  walkDist: number;
  strafeDir: number;
  respawnTimer: number;
  squashX: number;
  squashY: number;
}

export interface Projectile {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  coreColor: string;
  kind: 'fireball' | 'firefly' | 'emperor' | 'ice_spear' | 'ice_bird' | 'lightning' | 'thunder_dragon' | 'dragon_claw' | 'snowball' | 'heat_breath' | 'meteor';
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<number>;
  homing?: boolean;
  freezeSec?: number;
  burnSec?: number;
  explosionRadius?: number;
  targetX?: number;
  targetY?: number;
  angle: number;
  fruitId?: FruitId;
}

export interface GroundHazard {
  id: number;
  fromPlayer: boolean;
  kind: 'flame_pillar' | 'ice_wave' | 'ice_age' | 'thunder_strike' | 'raigo' | 'meteor_warn' | 'boss_slam';
  x: number;
  y: number;
  radius: number;
  damage: number;
  delay: number;
  timer: number;
  duration: number;
  triggered: boolean;
  color: string;
  accent: string;
  freezeSec?: number;
  burnSec?: number;
  fruitId?: FruitId;
}

export interface WorldFruit {
  id: number;
  fruitId: FruitId;
  x: number;
  y: number;
  bobPhase: number;
  islandId: IslandId;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
  shape: 'circle' | 'square' | 'diamond' | 'ring';
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface SaveData {
  version: number;
  level: number;
  exp: number;
  beli: number;
  bounty: number;
  statPoints: number;
  stats: PlayerStats;
  ownedSwords: SwordId[];
  equippedSword: SwordId;
  fruit: FruitId | null;
  fruitMastery: Record<FruitId, number>;
  fruitMasteryExp: Record<FruitId, number>;
  activeQuest: ActiveQuest | null;
  defeatedCount: number;
  bossesDefeated: number;
  x: number;
  y: number;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'gold' | 'danger' | 'fruit';
}

export interface HudSnapshot {
  phase: GamePhase;
  modal: ActiveModal;
  muted: boolean;
  hasSave: boolean;
  lastSavedAt: string | null;
  level: number;
  exp: number;
  expToNext: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  beli: number;
  bounty: number;
  statPoints: number;
  stats: PlayerStats;
  weaponSlot: WeaponSlot;
  ownedSwords: SwordId[];
  equippedSword: SwordId;
  fruit: FruitId | null;
  fruitMastery: number;
  fruitMasteryExp: number;
  fruitMasteryNext: number;
  hakiOn: boolean;
  onBoat: boolean;
  dragonActive: boolean;
  dragonRatio: number;
  cooldowns: Record<SkillKey, number>;
  activeQuest: {
    def: QuestDef;
    progress: number;
  } | null;
  currentIsland: string;
  nearbyPrompt: {
    label: string;
    key: string;
    kind: 'npc' | 'fruit';
  } | null;
  bossHud: {
    name: string;
    level: number;
    hp: number;
    maxHp: number;
    color: string;
  } | null;
  lastGachaFruit: FruitId | null;
  defeatedCount: number;
  bossesDefeated: number;
  toasts: ToastMessage[];
  logiaActive: boolean;
  gameOverSnapshot: {
    level: number;
    beli: number;
    bounty: number;
    defeatedCount: number;
    bossesDefeated: number;
  } | null;
}
