import { SoundEngine } from './audio';
import {
  BOAT_SPEED_MULT,
  ENEMY_SPAWNS,
  FRUITS,
  FRUIT_SPAWN_SPOTS,
  GACHA_COST,
  NPCS,
  QUESTS,
  SWORDS,
  WORLD_SIZE,
} from './data';
import { renderGameWorld, renderMinimap } from './renderer';
import {
  advanceQuestProgress,
  applyIncomingDamage,
  clampToWorld,
  computeFruitSkillDamage,
  computeMaxEnergy,
  computeMaxHp,
  computeMeleeDamage,
  computeSwordDamage,
  createEnemyStats,
  expRequiredForLevel,
  findNearestBoss,
  formatNumber,
  getIslandAt,
  getQuestById,
  grantExpAndLevelUp,
  grantMasteryExp,
  isLogiaImmune,
  isWaterAt,
  loadSavedData,
  masteryExpRequired,
  rollGachaFruit,
  saveGameData,
} from './rules';
import type {
  ActiveModal,
  Enemy,
  FloatingText,
  FruitId,
  GamePhase,
  GroundHazard,
  HudSnapshot,
  Particle,
  PlayerData,
  Projectile,
  SkillKey,
  SwordId,
  ToastMessage,
  WeaponSlot,
  WorldFruit,
} from './types';

const PARTICLE_POOL_SIZE = 320;
const ENEMY_POLICIES: Record<Enemy['kind'], Enemy['policy']> = {
  pirate: 'chaser',
  gorilla: 'charger',
  gorilla_king: 'boss_gorilla',
  snowman: 'kiter',
  ice_admiral: 'boss_ice',
  bounty_hunter: 'hunter',
};

const ENEMY_COLORS: Record<Enemy['kind'], { shirt: string; pants: string; skin: string; hair: string }> = {
  pirate: { shirt: '#dc2626', pants: '#1e293b', skin: '#f1c29b', hair: '#0f172a' },
  gorilla: { shirt: '#44403c', pants: '#292524', skin: '#57534e', hair: '#1c1917' },
  gorilla_king: { shirt: '#292524', pants: '#1c1917', skin: '#44403c', hair: '#0c0a09' },
  snowman: { shirt: '#f8fafc', pants: '#e2e8f0', skin: '#ffffff', hair: '#1e293b' },
  ice_admiral: { shirt: '#1e3a8a', pants: '#0f172a', skin: '#e0f2fe', hair: '#38bdf8' },
  bounty_hunter: { shirt: '#475569', pants: '#0f172a', skin: '#f6d1b1', hair: '#334155' },
};

export class BloxSeasEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private hudEmitTimer = 0;
  private minimapTimer = 0;
  private autoSaveTimer = 0;
  private fruitRespawnTimer = 0;
  private wakeSpawnTimer = 0;
  private time = 0;

  private viewportW = 1280;
  private viewportH = 720;

  private phase: GamePhase = 'title';
  private modal: ActiveModal = 'none';
  private sound = new SoundEngine();

  private player: PlayerData;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private hazards: GroundHazard[] = [];
  private worldFruits: WorldFruit[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private floatingTexts: FloatingText[] = [];
  private boatWake: { x: number; y: number; life: number }[] = [];
  private toasts: ToastMessage[] = [];
  private lastGachaFruit: FruitId | null = null;
  private lastSavedAt: string | null = null;
  private gameOverSnapshot: HudSnapshot['gameOverSnapshot'] = null;

  private cameraX = 2000;
  private cameraY = 2000;
  private trauma = 0;
  private hitstop = 0;

  private nextId = 1;
  private keys = new Set<string>();
  private mouseDown = false;
  private mouseScreenX = 640;
  private mouseScreenY = 360;
  private mouseWorldX = 2000;
  private mouseWorldY = 1960;

  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(onHudUpdate: (snap: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    this.initParticlePool();
    this.player = this.createDefaultPlayer();
    this.spawnAllEnemies();
    this.spawnWorldFruits();

    // Sync initial save state flag
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    if (params.get('autostart') === '1') {
      this.setPhase('playing');
    } else {
      this.syncBodyDataset();
    }
  }

  private initParticlePool(): void {
    this.particles = [];
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 5,
        color: '#ffffff',
        life: 0,
        maxLife: 1,
        drag: 0.92,
        shape: 'circle',
      });
    }
  }

  private createDefaultPlayer(): PlayerData {
    const stats = { melee: 1, defense: 1, sword: 1, fruit: 1 };
    const maxHp = computeMaxHp(stats, 1);
    const maxEnergy = computeMaxEnergy(stats, 1);
    return {
      x: 2000,
      y: 2020,
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2,
      hp: maxHp,
      maxHp,
      energy: maxEnergy,
      maxEnergy,
      level: 1,
      exp: 0,
      expToNext: expRequiredForLevel(1),
      beli: 600,
      bounty: 0,
      statPoints: 3,
      stats,
      weaponSlot: 2,
      ownedSwords: ['katana'],
      equippedSword: 'katana',
      fruit: null,
      fruitMastery: { flame: 1, ice: 1, rumble: 1, dragon: 1 },
      fruitMasteryExp: { flame: 0, ice: 0, rumble: 0, dragon: 0 },
      hakiOn: false,
      onBoat: false,
      dragonFormTimer: 0,
      dragonFormDuration: 15,
      attackTimer: 0,
      attackCooldown: 0,
      attackSwingDir: 1,
      hitFlash: 0,
      invulnTimer: 0,
      walkDist: 0,
      squashX: 1,
      squashY: 1,
      dashTimer: 0,
      dashCooldown: 0,
      cooldowns: { Z: 0, X: 0, C: 0, V: 0 },
      activeQuest: null,
      defeatedCount: 0,
      bossesDefeated: 0,
    };
  }

  private spawnAllEnemies(): void {
    this.enemies = ENEMY_SPAWNS.map((t) => {
      const s = createEnemyStats(t.kind, t.level);
      const colors = ENEMY_COLORS[t.kind];
      return {
        id: this.nextId++,
        kind: t.kind,
        name: t.name,
        policy: ENEMY_POLICIES[t.kind],
        islandId: t.islandId,
        homeX: t.x,
        homeY: t.y,
        x: t.x,
        y: t.y,
        vx: 0,
        vy: 0,
        facing: Math.PI / 2,
        radius: s.radius,
        level: t.level,
        hp: s.maxHp,
        maxHp: s.maxHp,
        damage: s.damage,
        expReward: s.expReward,
        beliReward: s.beliReward,
        bountyReward: s.bountyReward,
        isBoss: s.isBoss,
        fruit: t.fruit,
        colorShirt: t.fruit ? FRUITS[t.fruit].primaryColor : colors.shirt,
        colorPants: colors.pants,
        colorSkin: colors.skin,
        colorHair: colors.hair,
        state: 'idle',
        stateTimer: 0,
        attackCooldown: 0.6 + Math.random() * 0.6,
        telegraphType: 'none',
        telegraphRadius: 0,
        telegraphX: t.x,
        telegraphY: t.y,
        stunTimer: 0,
        burnTimer: 0,
        burnTickTimer: 0,
        hitFlash: 0,
        koTimer: 0,
        walkDist: 0,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        respawnTimer: 0,
        squashX: 1,
        squashY: 1,
      };
    });
  }

  private spawnWorldFruits(): void {
    const starterFruits: FruitId[] = ['flame', 'ice', 'rumble', 'dragon'];
    this.worldFruits = FRUIT_SPAWN_SPOTS.map((spot, idx) => ({
      id: this.nextId++,
      fruitId: idx === 0 ? 'flame' : starterFruits[idx % starterFruits.length],
      x: spot.x,
      y: spot.y,
      bobPhase: idx * 1.4,
      islandId: spot.islandId,
    }));
  }

  public mount(canvas: HTMLCanvasElement, minimapCanvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.resizeCanvas();

    this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
    this.resizeObserver.observe(canvas);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.clearInputs);

    this.lastTs = performance.now();
    this.emitHud();
    this.loop(this.lastTs);
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null): void {
    this.minimapCanvas = el;
  }

  public unmount(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.clearInputs);
  }

  private resizeCanvas(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportW = Math.max(320, rect.width);
    this.viewportH = Math.max(240, rect.height);
    this.canvas.width = Math.round(this.viewportW * dpr);
    this.canvas.height = Math.round(this.viewportH * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private clearInputs = (): void => {
    this.keys.clear();
    this.mouseDown = false;
  };

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.syncBodyDataset();
    if (phase === 'playing') {
      this.clearInputs();
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    this.emitHud();
  }

  private syncBodyDataset(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.phase;
    }
  }

  // Public UI actions
  public startNewGame(): void {
    this.sound.unlock();
    this.sound.playLevelUp();
    this.player = this.createDefaultPlayer();
    this.projectiles = [];
    this.hazards = [];
    this.floatingTexts = [];
    this.boatWake = [];
    this.spawnAllEnemies();
    this.spawnWorldFruits();
    this.modal = 'none';
    this.gameOverSnapshot = null;
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.setPhase('playing');
    this.pushToast('Chào mừng đến Đảo Khởi Đầu! Hãy nhận nhiệm vụ ở NPC [E]', 'gold');
  }

  public continueSavedGame(): void {
    this.sound.unlock();
    const saved = loadSavedData();
    if (!saved) {
      this.startNewGame();
      return;
    }
    const base = this.createDefaultPlayer();
    base.level = saved.level;
    base.exp = saved.exp;
    base.expToNext = expRequiredForLevel(saved.level);
    base.beli = saved.beli;
    base.bounty = saved.bounty;
    base.statPoints = saved.statPoints;
    base.stats = { ...saved.stats };
    base.ownedSwords = saved.ownedSwords?.length ? [...saved.ownedSwords] : ['katana'];
    base.equippedSword = base.ownedSwords.includes(saved.equippedSword) ? saved.equippedSword : 'katana';
    base.fruit = saved.fruit ?? null;
    base.fruitMastery = saved.fruitMastery ? { ...base.fruitMastery } : base.fruitMastery;
    base.fruitMasteryExp = saved.fruitMasteryExp ? { ...base.fruitMasteryExp } : base.fruitMasteryExp;
    base.activeQuest = saved.activeQuest ? { ...saved.activeQuest } : null;
    base.defeatedCount = saved.defeatedCount ?? 0;
    base.bossesDefeated = saved.bossesDefeated ?? 0;
    base.maxHp = computeMaxHp(base.stats, base.level);
    base.hp = base.maxHp;
    base.maxEnergy = computeMaxEnergy(base.stats, base.level);
    base.energy = base.maxEnergy;
    const pos = clampToWorld(saved.x ?? 2000, saved.y ?? 2020);
    base.x = pos.x;
    base.y = pos.y;
    if (base.fruit) base.weaponSlot = 3;

    this.player = base;
    this.projectiles = [];
    this.hazards = [];
    this.floatingTexts = [];
    this.boatWake = [];
    this.spawnAllEnemies();
    this.spawnWorldFruits();
    this.modal = 'none';
    this.gameOverSnapshot = null;
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.setPhase('playing');
    this.pushToast('Đã tải bản lưu trước đó!', 'info');
  }

  public respawnAfterDefeat(): void {
    this.sound.unlock();
    this.player.hp = this.player.maxHp;
    this.player.energy = this.player.maxEnergy;
    this.player.x = 2000;
    this.player.y = 2020;
    this.player.onBoat = false;
    this.player.invulnTimer = 1.6;
    this.player.dragonFormTimer = 0;
    this.projectiles = [];
    this.hazards = [];
    this.modal = 'none';
    this.gameOverSnapshot = null;
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.setPhase('playing');
    this.pushToast('Đã hồi sinh tại Đảo Khởi Đầu!', 'info');
  }

  public resumeGame(): void {
    this.sound.unlock();
    this.modal = 'none';
    this.setPhase('playing');
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      if (this.modal !== 'none') {
        this.modal = 'none';
        this.emitHud();
      } else {
        this.setPhase('paused');
      }
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.modal = 'none';
    this.setPhase('title');
  }

  public openModal(modal: ActiveModal): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    this.modal = this.modal === modal ? 'none' : modal;
    if (this.modal !== 'none') {
      this.clearInputs();
    }
    this.emitHud();
  }

  public closeModal(): void {
    this.modal = 'none';
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.toggleMute();
    this.emitHud();
  }

  public manualSave(): void {
    if (saveGameData(this.player)) {
      const now = new Date();
      this.lastSavedAt = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      this.sound.playCoin();
      this.pushToast('Đã lưu tiến trình vào trình duyệt!', 'gold');
    } else {
      this.pushToast('Không thể lưu dữ liệu.', 'danger');
    }
    this.emitHud();
  }

  public selectWeapon(slot: WeaponSlot): void {
    if (slot === 3 && !this.player.fruit) {
      this.pushToast('Bạn chưa ăn Trái Ác Quỷ! Hãy quay Gacha hoặc nhặt dưới gốc cây.', 'info');
      return;
    }
    this.player.weaponSlot = slot;
    this.sound.playPunch();
    this.emitHud();
  }

  public toggleHaki(): void {
    this.sound.unlock();
    this.player.hakiOn = !this.player.hakiOn;
    this.sound.playHaki();
    this.spawnBurst(this.player.x, this.player.y - 16, this.player.hakiOn ? '#312e81' : '#94a3b8', 12, 'diamond');
    this.addFloatingText(
      this.player.x,
      this.player.y - 68,
      this.player.hakiOn ? 'HAKI VŨ TRANG!' : 'TẮT HAKI',
      this.player.hakiOn ? '#c084fc' : '#e2e8f0',
      1.05
    );
    this.emitHud();
  }

  public toggleBoat(): void {
    this.sound.unlock();
    this.player.onBoat = !this.player.onBoat;
    this.sound.playDodge();
    this.spawnBurst(this.player.x, this.player.y + 10, '#e0f2fe', 10, 'circle');
    this.addFloatingText(
      this.player.x,
      this.player.y - 64,
      this.player.onBoat ? 'TRIỆU HỒI THUYỀN GỖ!' : 'CẤT THUYỀN',
      '#bae6fd',
      1.0
    );
    this.emitHud();
  }

  public allocateStat(key: keyof PlayerData['stats'], amount = 1): void {
    if (this.player.statPoints <= 0) return;
    const spend = Math.min(amount, this.player.statPoints);
    this.player.stats[key] += spend;
    this.player.statPoints -= spend;
    const oldMaxHp = this.player.maxHp;
    const oldMaxEn = this.player.maxEnergy;
    this.player.maxHp = computeMaxHp(this.player.stats, this.player.level);
    this.player.maxEnergy = computeMaxEnergy(this.player.stats, this.player.level);
    if (key === 'defense') this.player.hp += this.player.maxHp - oldMaxHp;
    if (key === 'melee') this.player.energy += this.player.maxEnergy - oldMaxEn;
    this.sound.playCoin();
    saveGameData(this.player);
    this.emitHud();
  }

  public acceptQuest(questId: string): void {
    const def = getQuestById(questId);
    if (!def) return;
    this.player.activeQuest = { questId: def.id, progress: 0 };
    this.sound.playCoin();
    this.modal = 'none';
    this.pushToast(`Đã nhận nhiệm vụ: ${def.title} (0/${def.required})`, 'gold');
    saveGameData(this.player);
    this.emitHud();
  }

  public buyOrEquipSword(swordId: SwordId): void {
    const sword = SWORDS[swordId];
    if (!sword) return;
    if (this.player.ownedSwords.includes(swordId)) {
      this.player.equippedSword = swordId;
      this.player.weaponSlot = 2;
      this.sound.playSwordSlash();
      this.pushToast(`Đã trang bị ${sword.name}!`, 'info');
      saveGameData(this.player);
      this.emitHud();
      return;
    }
    if (this.player.beli < sword.price) {
      this.pushToast(`Cần $${formatNumber(sword.price)} Beli để mua ${sword.name}!`, 'danger');
      return;
    }
    this.player.beli -= sword.price;
    this.player.ownedSwords.push(swordId);
    this.player.equippedSword = swordId;
    this.player.weaponSlot = 2;
    this.sound.playLevelUp();
    this.pushToast(`Đã mua thành công ${sword.name}!`, 'gold');
    saveGameData(this.player);
    this.emitHud();
  }

  public rollGacha(): FruitId | null {
    if (this.player.beli < GACHA_COST) {
      this.pushToast(`Cần $${formatNumber(GACHA_COST)} Beli để quay Trái Ác Quỷ!`, 'danger');
      return null;
    }
    this.player.beli -= GACHA_COST;
    const rolled = rollGachaFruit();
    this.lastGachaFruit = rolled;
    this.equipFruit(rolled, true);
    saveGameData(this.player);
    this.emitHud();
    return rolled;
  }

  private equipFruit(fruitId: FruitId, fromGacha = false): void {
    const def = FRUITS[fruitId];
    this.player.fruit = fruitId;
    this.player.weaponSlot = 3;
    this.player.dragonFormTimer = 0;
    this.player.cooldowns = { Z: 0, X: 0, C: 0, V: 0 };
    this.sound.playLevelUp();
    this.spawnBurst(this.player.x, this.player.y - 16, def.primaryColor, 26, 'diamond');
    this.addFloatingText(this.player.x, this.player.y - 78, `ĐÃ ĂN ${def.shortName.toUpperCase()}!`, def.accentColor, 1.35);
    this.pushToast(
      fromGacha
        ? `Quay trúng ${def.name} (${def.rarity})! Đã tự động trang bị.`
        : `Đã nhặt và ăn ${def.name}! Nhấn Z để tung chiêu.`,
      'fruit'
    );
  }

  public triggerSkillFromUi(key: SkillKey): void {
    if (this.phase !== 'playing' || this.modal !== 'none') return;
    this.sound.unlock();
    this.castFruitSkill(key);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const key = e.key.toLowerCase();

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewGame();
      }
      return;
    }

    if (code === 'Escape' || key === 'p') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (key === 'm') {
      e.preventDefault();
      this.openModal('stats');
      return;
    }

    if (this.modal !== 'none') return;

    if (!this.keys.has(code)) {
      // Edge-triggered one-shots
      if (key === '1') this.selectWeapon(1);
      else if (key === '2') this.selectWeapon(2);
      else if (key === '3') this.selectWeapon(3);
      else if (key === 'j') this.toggleHaki();
      else if (key === 'b') this.toggleBoat();
      else if (key === 'e') this.tryInteract();
      else if (key === 'z') this.castFruitSkill('Z');
      else if (key === 'x') this.castFruitSkill('X');
      else if (key === 'c') this.castFruitSkill('C');
      else if (key === 'v') this.castFruitSkill('V');
      else if (code === 'ShiftLeft' || code === 'ShiftRight') this.tryDash();
      else if (code === 'Space') {
        e.preventDefault();
        this.tryBasicAttack();
      }
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.updateMouseWorld();
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0 || this.phase !== 'playing' || this.modal !== 'none') return;
    // Ignore clicks on DOM HUD buttons
    if ((e.target as HTMLElement)?.closest('button')) return;
    this.sound.unlock();
    this.mouseDown = true;
    this.updateMouseWorld();
    this.tryBasicAttack();
  };

  private handleMouseUp = (): void => {
    this.mouseDown = false;
  };

  private updateMouseWorld(): void {
    this.mouseWorldX = this.cameraX - this.viewportW / 2 + this.mouseScreenX;
    this.mouseWorldY = this.cameraY - this.viewportH / 2 + this.mouseScreenY;
  }

  private tryInteract(): void {
    const p = this.player;
    // Priority 1: World dropped fruit
    for (let i = 0; i < this.worldFruits.length; i++) {
      const wf = this.worldFruits[i];
      if (Math.hypot(wf.x - p.x, wf.y - p.y) <= 68) {
        this.worldFruits.splice(i, 1);
        this.equipFruit(wf.fruitId, false);
        saveGameData(this.player);
        this.emitHud();
        return;
      }
    }
    // Priority 2: Nearby NPC
    for (const npc of NPCS) {
      if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 95) {
        if (npc.role === 'quest') this.openModal('quest');
        else if (npc.role === 'sword') this.openModal('sword');
        else if (npc.role === 'gacha') this.openModal('gacha');
        return;
      }
    }
  }

  private tryDash(): void {
    const p = this.player;
    if (p.dashCooldown > 0 || p.energy < 10) return;
    p.energy -= 10;
    p.dashTimer = 0.16;
    p.dashCooldown = 1.05;
    p.squashX = 1.28;
    p.squashY = 0.78;
    this.sound.playDodge();
    this.spawnBurst(p.x, p.y, '#e2e8f0', 8, 'circle');
  }

  private tryBasicAttack(): void {
    const p = this.player;
    if (p.attackCooldown > 0) return;
    this.updateMouseWorld();
    p.facing = Math.atan2(this.mouseWorldY - p.y, this.mouseWorldX - p.x);

    const dragonActive = p.dragonFormTimer > 0;
    p.attackSwingDir *= -1;

    if (p.weaponSlot === 3 && p.fruit) {
      // Quick elemental jab/bolt
      const def = FRUITS[p.fruit];
      p.attackTimer = 0.16;
      p.attackCooldown = 0.34;
      const dmg = Math.round((16 + p.stats.fruit * 3.8) * (p.hakiOn ? 1.2 : 1) * (dragonActive ? 1.35 : 1));
      const speed = 640;
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 26,
        y: p.y - 12 + Math.sin(p.facing) * 26,
        vx: Math.cos(p.facing) * speed,
        vy: Math.sin(p.facing) * speed,
        radius: dragonActive ? 18 : 11,
        damage: dmg,
        color: def.primaryColor,
        coreColor: def.accentColor,
        kind: p.fruit === 'ice' ? 'ice_spear' : p.fruit === 'rumble' ? 'lightning' : 'fireball',
        life: 0.65,
        maxLife: 0.65,
        pierce: 1,
        hitIds: new Set(),
        burnSec: p.fruit === 'flame' || p.fruit === 'dragon' ? 2.5 : undefined,
        angle: p.facing,
        fruitId: p.fruit,
      });
      if (p.fruit === 'ice') this.sound.playIce(false);
      else if (p.fruit === 'rumble') this.sound.playThunder(false);
      else this.sound.playFire(false);
      return;
    }

    const isSword = p.weaponSlot === 2;
    const swordDef = SWORDS[p.equippedSword];
    p.attackTimer = 0.18;
    p.attackCooldown = isSword ? swordDef.cooldown : 0.28;
    p.squashX = 1.18;
    p.squashY = 0.86;

    if (isSword) this.sound.playSwordSlash();
    else this.sound.playPunch();

    const range = (isSword ? swordDef.range : 66) * (dragonActive ? 1.55 : 1);
    const dmg = isSword
      ? computeSwordDamage(p.stats, p.equippedSword, p.hakiOn, dragonActive)
      : computeMeleeDamage(p.stats, p.hakiOn, dragonActive);

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + e.radius) continue;
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - p.facing), Math.cos(ang - p.facing)));
      if (diff <= 1.25 || dist < 44) {
        this.damageEnemy(e, dmg, {
          color: p.hakiOn ? '#c084fc' : isSword ? '#f8fafc' : '#fde047',
          heavy: isSword && swordDef.id === 'dark_blade',
        });
        hitAny = true;
      }
    }

    if (hitAny) {
      this.hitstop = 0.032;
      this.trauma = Math.min(1, this.trauma + 0.18);
    }
  }

  private castFruitSkill(key: SkillKey): void {
    const p = this.player;
    if (!p.fruit) {
      this.pushToast('Bạn cần sở hữu một Trái Ác Quỷ trước!', 'info');
      return;
    }
    const def = FRUITS[p.fruit];
    const skill = def.skills[key];
    const mastery = p.fruitMastery[p.fruit];
    if (mastery < skill.masteryReq) {
      this.pushToast(`Cần Mastery Lv.${skill.masteryReq} để mở khóa chiêu [${key}] ${skill.name}!`, 'info');
      return;
    }
    if (p.cooldowns[key] > 0) return;
    if (p.energy < skill.energyCost) {
      this.pushToast('Không đủ Năng lượng (Energy)!', 'danger');
      return;
    }

    this.updateMouseWorld();
    p.facing = Math.atan2(this.mouseWorldY - p.y, this.mouseWorldX - p.x);
    p.weaponSlot = 3;
    p.energy -= skill.energyCost;
    p.cooldowns[key] = skill.cooldown;
    p.attackTimer = 0.2;

    const dragonActive = p.dragonFormTimer > 0;
    const dmg = computeFruitSkillDamage(p.stats, p.fruit, key, mastery, p.hakiOn, dragonActive);
    const tx = Math.hypot(this.mouseWorldX - p.x, this.mouseWorldY - p.y) <= skill.range
      ? this.mouseWorldX
      : p.x + Math.cos(p.facing) * skill.range;
    const ty = Math.hypot(this.mouseWorldX - p.x, this.mouseWorldY - p.y) <= skill.range
      ? this.mouseWorldY
      : p.y + Math.sin(p.facing) * skill.range;

    this.addFloatingText(p.x, p.y - 76, `${skill.name.toUpperCase()}!`, def.accentColor, key === 'V' ? 1.3 : 1.05);

    // Grant small mastery XP just for casting/hitting
    if (p.fruit === 'flame') this.castFlame(key, dmg, tx, ty);
    else if (p.fruit === 'ice') this.castIce(key, dmg, tx, ty);
    else if (p.fruit === 'rumble') this.castRumble(key, dmg, tx, ty);
    else if (p.fruit === 'dragon') this.castDragon(key, dmg, tx, ty);

    this.emitHud();
  }

  private castFlame(key: SkillKey, dmg: number, tx: number, ty: number): void {
    const p = this.player;
    if (key === 'Z') {
      this.sound.playFire(false);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 28,
        y: p.y - 10 + Math.sin(p.facing) * 28,
        vx: Math.cos(p.facing) * 650,
        vy: Math.sin(p.facing) * 650,
        radius: 18,
        damage: dmg,
        color: '#f97316',
        coreColor: '#fde047',
        kind: 'fireball',
        life: 0.9,
        maxLife: 0.9,
        pierce: 2,
        hitIds: new Set(),
        burnSec: 3,
        explosionRadius: 68,
        angle: p.facing,
        fruitId: 'flame',
      });
    } else if (key === 'X') {
      this.sound.playFire(true);
      this.hazards.push({
        id: this.nextId++,
        fromPlayer: true,
        kind: 'flame_pillar',
        x: tx,
        y: ty,
        radius: 96,
        damage: dmg,
        delay: 0.22,
        timer: 0,
        duration: 0.55,
        triggered: false,
        color: '#f97316',
        accent: '#fde047',
        burnSec: 4,
        fruitId: 'flame',
      });
    } else if (key === 'C') {
      this.sound.playFire(false);
      for (let i = 0; i < 5; i++) {
        const a = p.facing + (i - 2) * 0.34;
        this.projectiles.push({
          id: this.nextId++,
          fromPlayer: true,
          x: p.x + Math.cos(a) * 26,
          y: p.y - 10 + Math.sin(a) * 26,
          vx: Math.cos(a) * 430,
          vy: Math.sin(a) * 430,
          radius: 12,
          damage: dmg,
          color: '#fb923c',
          coreColor: '#fef08a',
          kind: 'firefly',
          life: 1.8,
          maxLife: 1.8,
          pierce: 1,
          hitIds: new Set(),
          homing: true,
          burnSec: 2,
          angle: a,
          fruitId: 'flame',
        });
      }
    } else {
      // V: Đại Viêm Đế
      this.sound.playFire(true);
      this.trauma = Math.min(1, this.trauma + 0.75);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 42,
        y: p.y - 18 + Math.sin(p.facing) * 42,
        vx: Math.cos(p.facing) * 420,
        vy: Math.sin(p.facing) * 420,
        radius: 52,
        damage: dmg,
        color: '#ea580c',
        coreColor: '#fde047',
        kind: 'emperor',
        life: 1.15,
        maxLife: 1.15,
        pierce: 99,
        hitIds: new Set(),
        burnSec: 5,
        explosionRadius: 210,
        angle: p.facing,
        fruitId: 'flame',
      });
    }
  }

  private castIce(key: SkillKey, dmg: number, tx: number, ty: number): void {
    const p = this.player;
    if (key === 'Z') {
      this.sound.playIce(false);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 28,
        y: p.y - 10 + Math.sin(p.facing) * 28,
        vx: Math.cos(p.facing) * 760,
        vy: Math.sin(p.facing) * 760,
        radius: 15,
        damage: dmg,
        color: '#38bdf8',
        coreColor: '#e0f2fe',
        kind: 'ice_spear',
        life: 0.78,
        maxLife: 0.78,
        pierce: 4,
        hitIds: new Set(),
        freezeSec: 0.6,
        angle: p.facing,
        fruitId: 'ice',
      });
    } else if (key === 'X') {
      this.sound.playIce(true);
      this.hazards.push({
        id: this.nextId++,
        fromPlayer: true,
        kind: 'ice_wave',
        x: tx,
        y: ty,
        radius: 112,
        damage: dmg,
        delay: 0.16,
        timer: 0,
        duration: 0.65,
        triggered: false,
        color: '#38bdf8',
        accent: '#e0f2fe',
        freezeSec: 2.0,
        fruitId: 'ice',
      });
    } else if (key === 'C') {
      this.sound.playIce(false);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 32,
        y: p.y - 12 + Math.sin(p.facing) * 32,
        vx: Math.cos(p.facing) * 580,
        vy: Math.sin(p.facing) * 580,
        radius: 26,
        damage: dmg,
        color: '#0ea5e9',
        coreColor: '#e0f2fe',
        kind: 'ice_bird',
        life: 1.1,
        maxLife: 1.1,
        pierce: 6,
        hitIds: new Set(),
        freezeSec: 1.5,
        angle: p.facing,
        fruitId: 'ice',
      });
    } else {
      // V: Kỷ Băng Hà
      this.sound.playIce(true);
      this.trauma = Math.min(1, this.trauma + 0.8);
      this.hazards.push({
        id: this.nextId++,
        fromPlayer: true,
        kind: 'ice_age',
        x: p.x,
        y: p.y,
        radius: 265,
        damage: dmg,
        delay: 0.12,
        timer: 0,
        duration: 1.0,
        triggered: false,
        color: '#38bdf8',
        accent: '#f0f9ff',
        freezeSec: 2.8,
        fruitId: 'ice',
      });
    }
  }

  private castRumble(key: SkillKey, dmg: number, tx: number, ty: number): void {
    const p = this.player;
    if (key === 'Z') {
      this.sound.playThunder(false);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 28,
        y: p.y - 10 + Math.sin(p.facing) * 28,
        vx: Math.cos(p.facing) * 880,
        vy: Math.sin(p.facing) * 880,
        radius: 16,
        damage: dmg,
        color: '#facc15',
        coreColor: '#fef9c3',
        kind: 'lightning',
        life: 0.65,
        maxLife: 0.65,
        pierce: 5,
        hitIds: new Set(),
        angle: p.facing,
        fruitId: 'rumble',
      });
    } else if (key === 'X') {
      this.sound.playThunder(true);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + Math.cos(p.facing) * 32,
        y: p.y - 12 + Math.sin(p.facing) * 32,
        vx: Math.cos(p.facing) * 620,
        vy: Math.sin(p.facing) * 620,
        radius: 28,
        damage: dmg,
        color: '#facc15',
        coreColor: '#38bdf8',
        kind: 'thunder_dragon',
        life: 0.95,
        maxLife: 0.95,
        pierce: 8,
        hitIds: new Set(),
        homing: true,
        angle: p.facing,
        fruitId: 'rumble',
      });
    } else if (key === 'C') {
      this.sound.playThunder(true);
      for (let i = 0; i < 5; i++) {
        const ox = (Math.random() - 0.5) * 190;
        const oy = (Math.random() - 0.5) * 190;
        this.hazards.push({
          id: this.nextId++,
          fromPlayer: true,
          kind: 'thunder_strike',
          x: tx + ox,
          y: ty + oy,
          radius: 74,
          damage: dmg,
          delay: 0.18 + i * 0.12,
          timer: 0,
          duration: 0.4,
          triggered: false,
          color: '#facc15',
          accent: '#38bdf8',
          fruitId: 'rumble',
        });
      }
    } else {
      // V: Lôi Thần Giáng Thế
      this.sound.playThunder(true);
      this.trauma = Math.min(1, this.trauma + 0.9);
      this.hazards.push({
        id: this.nextId++,
        fromPlayer: true,
        kind: 'raigo',
        x: tx,
        y: ty,
        radius: 225,
        damage: dmg,
        delay: 0.42,
        timer: 0,
        duration: 0.85,
        triggered: false,
        color: '#facc15',
        accent: '#0284c7',
        freezeSec: 1.0,
        fruitId: 'rumble',
      });
    }
  }

  private castDragon(key: SkillKey, dmg: number, tx: number, ty: number): void {
    const p = this.player;
    if (key === 'Z') {
      this.sound.playDragonRoar();
      for (let i = -2; i <= 2; i++) {
        const a = p.facing + i * 0.1;
        this.projectiles.push({
          id: this.nextId++,
          fromPlayer: true,
          x: p.x + Math.cos(a) * 34,
          y: p.y - 12 + Math.sin(a) * 34,
          vx: Math.cos(a) * 620,
          vy: Math.sin(a) * 620,
          radius: 17,
          damage: Math.round(dmg * 0.55),
          color: '#ef4444',
          coreColor: '#fbbf24',
          kind: 'fireball',
          life: 0.72,
          maxLife: 0.72,
          pierce: 3,
          hitIds: new Set(),
          burnSec: 3,
          angle: a,
          fruitId: 'dragon',
        });
      }
    } else if (key === 'X') {
      this.sound.playSwordSlash();
      for (let i = -1; i <= 1; i++) {
        const a = p.facing + i * 0.28;
        this.projectiles.push({
          id: this.nextId++,
          fromPlayer: true,
          x: p.x + Math.cos(a) * 30,
          y: p.y - 12 + Math.sin(a) * 30,
          vx: Math.cos(a) * 690,
          vy: Math.sin(a) * 690,
          radius: 26,
          damage: dmg,
          color: '#dc2626',
          coreColor: '#fbbf24',
          kind: 'dragon_claw',
          life: 0.65,
          maxLife: 0.65,
          pierce: 4,
          hitIds: new Set(),
          angle: a,
          fruitId: 'dragon',
        });
      }
    } else if (key === 'C') {
      this.sound.playFire(true);
      this.trauma = Math.min(1, this.trauma + 0.45);
      for (let i = 0; i < 4; i++) {
        const ox = (Math.random() - 0.5) * 200;
        const oy = (Math.random() - 0.5) * 200;
        this.hazards.push({
          id: this.nextId++,
          fromPlayer: true,
          kind: 'flame_pillar',
          x: tx + ox,
          y: ty + oy,
          radius: 86,
          damage: dmg,
          delay: 0.25 + i * 0.14,
          timer: 0,
          duration: 0.55,
          triggered: false,
          color: '#b91c1c',
          accent: '#fbbf24',
          burnSec: 4,
          fruitId: 'dragon',
        });
      }
    } else {
      // V: Biến Hình Rồng Khổng Lồ
      this.sound.playDragonRoar();
      p.dragonFormTimer = p.dragonFormDuration;
      this.trauma = Math.min(1, this.trauma + 0.85);
      this.spawnBurst(p.x, p.y - 12, '#ef4444', 32, 'diamond');
      this.spawnBurst(p.x, p.y - 12, '#fbbf24', 22, 'ring');
      this.pushToast('BIẾN HÌNH RỒNG KHỔNG LỒ! +35% Giáp, +35% Sát Thương, +Tầm Đánh!', 'fruit');
      this.awardFruitMastery('dragon', 18);
    }
  }

  private damageEnemy(
    e: Enemy,
    amount: number,
    opts: { color?: string; heavy?: boolean; fruitId?: FruitId; freezeSec?: number; burnSec?: number } = {}
  ): void {
    if (e.state === 'dead') return;
    e.hp -= amount;
    e.hitFlash = 0.08;
    e.squashX = 1.24;
    e.squashY = 0.78;

    const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
    const kb = e.isBoss ? 110 : 210;
    e.vx += Math.cos(ang) * kb;
    e.vy += Math.sin(ang) * kb;

    if (opts.freezeSec && (!e.isBoss || opts.freezeSec > 1.2)) {
      e.stunTimer = Math.max(e.stunTimer, e.isBoss ? opts.freezeSec * 0.55 : opts.freezeSec);
      this.addFloatingText(e.x, e.y - 76, 'ĐÓNG BĂNG!', '#7dd3fc', 0.95);
    }
    if (opts.burnSec) {
      e.burnTimer = Math.max(e.burnTimer, opts.burnSec);
    }

    this.sound.playHit(opts.heavy);
    this.spawnBurst(e.x, e.y - 16, opts.color ?? '#fde047', opts.heavy ? 18 : 9, 'square');
    this.addFloatingText(e.x + (Math.random() - 0.5) * 18, e.y - 46, `${formatNumber(amount)}`, opts.color ?? '#ffffff', opts.heavy ? 1.2 : 1.0);

    if (opts.fruitId) {
      this.awardFruitMastery(opts.fruitId, 6);
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'dead';
      e.koTimer = 0.4;
      e.respawnTimer = e.isBoss ? 22 : 9;
      this.onEnemyDefeated(e, opts.fruitId);
    }
  }

  private awardFruitMastery(fruitId: FruitId, exp: number): void {
    const res = grantMasteryExp(this.player.fruitMastery[fruitId], this.player.fruitMasteryExp[fruitId], exp);
    this.player.fruitMastery[fruitId] = res.mastery;
    this.player.fruitMasteryExp[fruitId] = res.masteryExp;
    if (res.leveledUp > 0) {
      this.pushToast(`Mastery ${FRUITS[fruitId].shortName} lên Lv.${res.mastery}!`, 'fruit');
    }
  }

  private onEnemyDefeated(e: Enemy, fruitId?: FruitId): void {
    const p = this.player;
    p.defeatedCount += 1;
    if (e.isBoss) p.bossesDefeated += 1;
    p.beli += e.beliReward;
    p.bounty += e.bountyReward;

    const expRes = grantExpAndLevelUp(p.level, p.exp, p.statPoints, e.expReward);
    p.level = expRes.level;
    p.exp = expRes.exp;
    p.expToNext = expRes.expToNext;
    p.statPoints = expRes.statPoints;

    if (fruitId) {
      this.awardFruitMastery(fruitId, e.isBoss ? 55 : 22);
    }

    this.sound.playCoin();
    this.hitstop = e.isBoss ? 0.08 : 0.04;
    this.trauma = Math.min(1, this.trauma + (e.isBoss ? 0.7 : 0.28));
    this.spawnBurst(e.x, e.y - 16, '#fbbf24', e.isBoss ? 32 : 16, 'diamond');
    this.addFloatingText(e.x, e.y - 68, `+$${formatNumber(e.beliReward)}  +${formatNumber(e.expReward)} EXP`, '#fde047', 1.0);

    if (expRes.leveledUp > 0) {
      p.maxHp = computeMaxHp(p.stats, p.level);
      p.hp = p.maxHp;
      p.maxEnergy = computeMaxEnergy(p.stats, p.level);
      p.energy = p.maxEnergy;
      this.sound.playLevelUp();
      this.spawnBurst(p.x, p.y - 18, '#4ade80', 26, 'diamond');
      this.addFloatingText(p.x, p.y - 84, `LÊN CẤP ${p.level}! (+${expRes.leveledUp * 3} ĐIỂM)`, '#4ade80', 1.35);
      this.pushToast(`Lên cấp ${p.level}! Nhấn [M] để nâng chỉ số.`, 'gold');
      saveGameData(p);
    }

    // Quest progress check
    const qr = advanceQuestProgress(p.activeQuest, e.kind);
    p.activeQuest = qr.quest;
    if (qr.completed) {
      const q = qr.completed;
      p.beli += q.rewardBeli;
      p.bounty += q.rewardBounty;
      const qExp = grantExpAndLevelUp(p.level, p.exp, p.statPoints, q.rewardExp);
      p.level = qExp.level;
      p.exp = qExp.exp;
      p.expToNext = qExp.expToNext;
      p.statPoints = qExp.statPoints;
      if (qExp.leveledUp > 0) {
        p.maxHp = computeMaxHp(p.stats, p.level);
        p.hp = p.maxHp;
        p.maxEnergy = computeMaxEnergy(p.stats, p.level);
        p.energy = p.maxEnergy;
      }
      this.sound.playLevelUp();
      this.pushToast(`Hoàn thành NV "${q.title}"! +$${formatNumber(q.rewardBeli)} & +${formatNumber(q.rewardExp)} EXP`, 'gold');
      saveGameData(p);
    }

    this.emitHud();
  }

  private damagePlayer(rawDamage: number, attacker: Enemy | null, elemental = false): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'playing') return;

    // Logia intangibility immunity check!
    if (attacker && isLogiaImmune(p.fruit, p.level, attacker.level, attacker.isBoss, elemental)) {
      const f = FRUITS[p.fruit!];
      p.invulnTimer = 0.25;
      this.sound.playDodge();
      this.spawnBurst(p.x, p.y - 16, f.primaryColor, 14, 'circle');
      this.addFloatingText(p.x, p.y - 68, 'MIỄN NHIỄM!', f.accentColor, 1.08);
      return;
    }

    const dmg = applyIncomingDamage(rawDamage, p.dragonFormTimer > 0);
    p.hp = Math.max(0, p.hp - dmg);
    p.hitFlash = 0.1;
    p.invulnTimer = 0.38;
    p.squashX = 1.2;
    p.squashY = 0.8;
    this.trauma = Math.min(1, this.trauma + 0.32);
    this.sound.playHit(true);
    this.addFloatingText(p.x, p.y - 62, `-${dmg}`, '#f87171', 1.1);

    if (p.hp <= 0) {
      this.gameOverSnapshot = {
        level: p.level,
        beli: p.beli,
        bounty: p.bounty,
        defeatedCount: p.defeatedCount,
        bossesDefeated: p.bossesDefeated,
      };
      this.modal = 'none';
      this.setPhase('gameover');
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    shape: Particle['shape']
  ): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(a) * spd;
      pt.vy = Math.sin(a) * spd;
      pt.size = 4 + Math.random() * 8;
      pt.color = color;
      pt.life = 0.25 + Math.random() * 0.4;
      pt.maxLife = pt.life;
      pt.drag = 0.9;
      pt.shape = shape;
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      id: this.nextId++,
      x,
      y,
      vy: -56,
      text,
      color,
      scale,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.floatingTexts.length > 42) {
      this.floatingTexts.shift();
    }
  }

  private pushToast(text: string, tone: ToastMessage['tone']): void {
    const id = this.nextId++;
    this.toasts.push({ id, text, tone });
    if (this.toasts.length > 3) this.toasts.shift();
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.emitHud();
    }, 3600);
    this.emitHud();
  }

  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.2);

    if (this.phase === 'title') {
      // Frame Starter Island on the left ~58% so right ocean holds title lockup cleanly
      this.cameraX = 2295 + Math.cos(this.time * 0.14) * 55;
      this.cameraY = 2005 + Math.sin(this.time * 0.11) * 45;
    } else if (this.phase === 'playing') {
      if (this.hitstop > 0) {
        this.hitstop -= dt;
      } else if (this.modal === 'none') {
        this.updateSimulation(dt);
      }
      // Smooth camera follow
      const lerp = 1 - Math.exp(-8 * dt);
      this.cameraX += (this.player.x - this.cameraX) * lerp;
      this.cameraY += (this.player.y - this.cameraY) * lerp;
    }

    // Update particles & floating texts even during hitstop for crisp feel
    if (this.phase !== 'paused') {
      this.updateEffects(dt);
    }

    // Render world
    if (this.ctx) {
      const shakeMag = this.trauma * this.trauma * 16;
      const shakeX = (Math.random() * 2 - 1) * shakeMag;
      const shakeY = (Math.random() * 2 - 1) * shakeMag;
      renderGameWorld(this.ctx, this.viewportW, this.viewportH, {
        time: this.time,
        cameraX: this.cameraX,
        cameraY: this.cameraY,
        shakeX,
        shakeY,
        player: this.player,
        enemies: this.enemies,
        projectiles: this.projectiles,
        hazards: this.hazards,
        worldFruits: this.worldFruits,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        mouseWorldX: this.mouseWorldX,
        mouseWorldY: this.mouseWorldY,
        boatWake: this.boatWake,
        showTitleTour: this.phase === 'title',
      });
    }

    if (this.minimapCanvas && this.phase === 'playing') {
      this.minimapTimer -= dt;
      if (this.minimapTimer <= 0) {
        this.minimapTimer = 0.1;
        renderMinimap(this.minimapCanvas, this.player, this.enemies, this.worldFruits);
      }
    }

    // Auto-save every 15s while playing
    if (this.phase === 'playing') {
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 15) {
        this.autoSaveTimer = 0;
        if (saveGameData(this.player)) {
          this.lastSavedAt = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        }
      }
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateSimulation(dt: number): void {
    const p = this.player;

    // Timers
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dragonFormTimer = Math.max(0, p.dragonFormTimer - dt);
    p.cooldowns.Z = Math.max(0, p.cooldowns.Z - dt);
    p.cooldowns.X = Math.max(0, p.cooldowns.X - dt);
    p.cooldowns.C = Math.max(0, p.cooldowns.C - dt);
    p.cooldowns.V = Math.max(0, p.cooldowns.V - dt);

    // Passive energy & slight HP regen
    p.energy = Math.min(p.maxEnergy, p.energy + (12 + p.stats.melee * 0.6) * dt);
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + (2.5 + p.stats.defense * 0.25) * dt);
    }

    // Smooth squash-stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

    // Movement input
    let ix = 0;
    let iy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
    }

    const onWater = isWaterAt(p.x, p.y);
    let speed = 265;
    if (p.dragonFormTimer > 0) speed = 325;
    if (p.onBoat && onWater) speed = 265 * BOAT_SPEED_MULT;
    else if (p.onBoat && !onWater) speed = 225;
    else if (!p.onBoat && onWater) speed = 155;
    if (p.dashTimer > 0) speed = 740;

    p.vx = ix * speed;
    p.vy = iy * speed;
    const clamped = clampToWorld(p.x + p.vx * dt, p.y + p.vy * dt, 70);
    const moved = Math.hypot(clamped.x - p.x, clamped.y - p.y);
    p.x = clamped.x;
    p.y = clamped.y;
    p.walkDist += moved;

    if (len > 0) {
      p.facing = Math.atan2(iy, ix);
    }

    if (p.onBoat && onWater && len > 0) {
      this.wakeSpawnTimer -= dt;
      if (this.wakeSpawnTimer <= 0) {
        this.wakeSpawnTimer = 0.08;
        this.boatWake.push({ x: p.x, y: p.y + 12, life: 1.0 });
      }
    }

    // Hold left click to keep attacking
    if (this.mouseDown && p.attackCooldown <= 0) {
      this.tryBasicAttack();
    }

    // Respawn dropped fruits periodically if fewer than 4 exist
    if (this.worldFruits.length < FRUIT_SPAWN_SPOTS.length) {
      this.fruitRespawnTimer += dt;
      if (this.fruitRespawnTimer >= 35) {
        this.fruitRespawnTimer = 0;
        const spot = FRUIT_SPAWN_SPOTS[Math.floor(Math.random() * FRUIT_SPAWN_SPOTS.length)];
        const occupied = this.worldFruits.some((wf) => Math.hypot(wf.x - spot.x, wf.y - spot.y) < 40);
        if (!occupied) {
          this.worldFruits.push({
            id: this.nextId++,
            fruitId: rollGachaFruit(),
            x: spot.x,
            y: spot.y,
            bobPhase: Math.random() * 6,
            islandId: spot.islandId,
          });
        }
      }
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    let activeAttackers = 0;

    for (const e of this.enemies) {
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.squashX += (1 - e.squashX) * Math.min(1, dt * 12);
      e.squashY += (1 - e.squashY) * Math.min(1, dt * 12);

      if (e.state === 'dead') {
        e.koTimer = Math.max(0, e.koTimer - dt);
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.x = e.homeX;
          e.y = e.homeY;
          e.hp = e.maxHp;
          e.state = 'idle';
          e.stunTimer = 0;
          e.burnTimer = 0;
          e.telegraphType = 'none';
        }
        continue;
      }

      // Apply knockback decay
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.pow(0.004, dt);
      e.vy *= Math.pow(0.004, dt);

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.55;
          const burnDmg = Math.max(6, Math.round(e.maxHp * 0.03));
          e.hp -= burnDmg;
          this.spawnBurst(e.x, e.y - 18, '#f97316', 4, 'circle');
          this.addFloatingText(e.x, e.y - 42, `${burnDmg}`, '#fb923c', 0.8);
          if (e.hp <= 0) {
            e.hp = 0;
            e.state = 'dead';
            e.koTimer = 0.4;
            e.respawnTimer = e.isBoss ? 22 : 9;
            this.onEnemyDefeated(e, p.fruit ?? undefined);
            continue;
          }
        }
      }

      // Stun / Freeze skip
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.telegraphType = 'none';
        continue;
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const homeDist = Math.hypot(p.x - e.homeX, p.y - e.homeY);
      const aggroRadius = e.isBoss ? 480 : 340;

      if (e.state === 'windup') {
        activeAttackers += 1;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          this.executeEnemyAttack(e);
        }
        continue;
      }
      if (e.state === 'attack' || e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'idle';
          e.telegraphType = 'none';
        }
        continue;
      }

      if (dist > aggroRadius || homeDist > 620) {
        // Return gently to spawn home
        const hx = e.homeX - e.x;
        const hy = e.homeY - e.y;
        const hd = Math.hypot(hx, hy);
        if (hd > 18) {
          const spd = 85;
          e.x += (hx / hd) * spd * dt;
          e.y += (hy / hd) * spd * dt;
          e.facing = Math.atan2(hy, hx);
          e.walkDist += spd * dt;
        }
        continue;
      }

      e.facing = Math.atan2(dy, dx);
      const moveSpeed = e.isBoss ? 128 : e.policy === 'charger' ? 140 : e.policy === 'kiter' ? 105 : 118;

      if (e.policy === 'kiter' || e.policy === 'hunter') {
        const desired = e.policy === 'hunter' ? 210 : 230;
        let mx = 0;
        let my = 0;
        if (dist > desired + 45) {
          mx = dx / dist;
          my = dy / dist;
        } else if (dist < desired - 55) {
          mx = -dx / dist;
          my = -dy / dist;
        } else {
          // Orbit strafe
          mx = (-dy / dist) * e.strafeDir;
          my = (dx / dist) * e.strafeDir;
        }
        e.x += mx * moveSpeed * dt;
        e.y += my * moveSpeed * dt;
        e.walkDist += moveSpeed * dt;

        if (e.attackCooldown <= 0 && activeAttackers < 3) {
          activeAttackers += 1;
          e.state = 'windup';
          e.stateTimer = 0.42;
          e.telegraphType = 'none';
        }
      } else {
        // Chaser / Charger / Bosses
        const attackRange = e.isBoss ? 125 : e.policy === 'charger' ? 92 : 60;
        if (dist > attackRange) {
          e.x += (dx / dist) * moveSpeed * dt;
          e.y += (dy / dist) * moveSpeed * dt;
          e.walkDist += moveSpeed * dt;
        } else if (e.attackCooldown <= 0 && activeAttackers < 3) {
          activeAttackers += 1;
          e.state = 'windup';
          e.stateTimer = e.isBoss ? 0.62 : e.policy === 'charger' ? 0.48 : 0.34;
          e.telegraphType = e.isBoss || e.policy === 'charger' ? 'circle' : 'none';
          e.telegraphX = e.isBoss ? e.x : p.x;
          e.telegraphY = e.isBoss ? e.y : p.y;
          e.telegraphRadius = e.isBoss ? 160 : 84;
        }
      }
    }
  }

  private executeEnemyAttack(e: Enemy): void {
    const p = this.player;
    const dist = Math.hypot(p.x - e.x, p.y - e.y);

    if (e.policy === 'kiter') {
      // Snowman throws snowball
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: false,
        x: e.x + Math.cos(a) * 20,
        y: e.y - 12 + Math.sin(a) * 20,
        vx: Math.cos(a) * 340,
        vy: Math.sin(a) * 340,
        radius: 12,
        damage: e.damage,
        color: '#e0f2fe',
        coreColor: '#ffffff',
        kind: 'snowball',
        life: 1.4,
        maxLife: 1.4,
        pierce: 1,
        hitIds: new Set(),
        angle: a,
      });
      e.attackCooldown = 2.0;
    } else if (e.policy === 'hunter' && e.fruit) {
      const f = FRUITS[e.fruit];
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      this.projectiles.push({
        id: this.nextId++,
        fromPlayer: false,
        x: e.x + Math.cos(a) * 22,
        y: e.y - 12 + Math.sin(a) * 22,
        vx: Math.cos(a) * 410,
        vy: Math.sin(a) * 410,
        radius: 15,
        damage: e.damage,
        color: f.primaryColor,
        coreColor: f.accentColor,
        kind: e.fruit === 'ice' ? 'ice_spear' : e.fruit === 'rumble' ? 'lightning' : 'fireball',
        life: 1.35,
        maxLife: 1.35,
        pierce: 1,
        hitIds: new Set(),
        angle: a,
        fruitId: e.fruit,
      });
      e.attackCooldown = 1.85;
    } else if (e.isBoss) {
      const slamDist = Math.hypot(p.x - e.telegraphX, p.y - e.telegraphY);
      this.spawnBurst(
        e.telegraphX,
        e.telegraphY,
        e.kind === 'ice_admiral' ? '#38bdf8' : '#f59e0b',
        26,
        'diamond'
      );
      this.trauma = Math.min(1, this.trauma + 0.42);
      if (slamDist <= e.telegraphRadius) {
        this.damagePlayer(e.damage, e, e.kind === 'ice_admiral');
      }
      e.attackCooldown = e.kind === 'ice_admiral' ? 2.1 : 2.3;
    } else if (e.policy === 'charger') {
      const slamDist = Math.hypot(p.x - e.telegraphX, p.y - e.telegraphY);
      this.spawnBurst(e.telegraphX, e.telegraphY, '#a8a29e', 14, 'square');
      if (slamDist <= e.telegraphRadius) {
        this.damagePlayer(e.damage, e, false);
      }
      e.attackCooldown = 1.75;
    } else {
      if (dist <= 78) {
        this.damagePlayer(e.damage, e, false);
      }
      e.attackCooldown = 1.25;
    }

    e.state = 'recover';
    e.stateTimer = 0.24;
    e.telegraphType = 'none';
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      if (proj.life <= 0) {
        if (proj.explosionRadius) {
          this.triggerExplosion(proj.x, proj.y, proj.explosionRadius, proj.damage, proj.color, proj.fruitId, proj.burnSec);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.homing && proj.fromPlayer) {
        let nearest: Enemy | null = null;
        let minD = 380;
        for (const e of this.enemies) {
          if (e.state === 'dead' || proj.hitIds.has(e.id)) continue;
          const d = Math.hypot(e.x - proj.x, e.y - proj.y);
          if (d < minD) {
            minD = d;
            nearest = e;
          }
        }
        if (nearest) {
          const targetA = Math.atan2(nearest.y - proj.y, nearest.x - proj.x);
          const spd = Math.hypot(proj.vx, proj.vy);
          proj.vx += (Math.cos(targetA) * spd - proj.vx) * Math.min(1, dt * 6);
          proj.vy += (Math.sin(targetA) * spd - proj.vy) * Math.min(1, dt * 6);
          proj.angle = Math.atan2(proj.vy, proj.vx);
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (Math.random() < 0.45) {
        this.spawnBurst(proj.x, proj.y, proj.color, 1, 'circle');
      }

      if (proj.fromPlayer) {
        let consumed = false;
        for (const e of this.enemies) {
          if (e.state === 'dead' || proj.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - proj.x, e.y - proj.y) <= proj.radius + e.radius) {
            proj.hitIds.add(e.id);
            if (proj.explosionRadius && proj.kind === 'emperor') {
              this.triggerExplosion(proj.x, proj.y, proj.explosionRadius, proj.damage, proj.color, proj.fruitId, proj.burnSec);
              consumed = true;
              break;
            }
            this.damageEnemy(e, proj.damage, {
              color: proj.coreColor,
              heavy: proj.kind === 'ice_bird' || proj.kind === 'thunder_dragon' || proj.kind === 'dragon_claw',
              fruitId: proj.fruitId,
              freezeSec: proj.freezeSec,
              burnSec: proj.burnSec,
            });
            proj.pierce -= 1;
            if (proj.pierce <= 0) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (Math.hypot(p.x - proj.x, p.y - proj.y) <= proj.radius + 20) {
          this.damagePlayer(proj.damage, null, Boolean(proj.fruitId));
          this.spawnBurst(proj.x, proj.y, proj.color, 10, 'circle');
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private triggerExplosion(
    x: number,
    y: number,
    radius: number,
    damage: number,
    color: string,
    fruitId?: FruitId,
    burnSec?: number
  ): void {
    this.sound.playFire(true);
    this.trauma = Math.min(1, this.trauma + 0.6);
    this.hitstop = 0.045;
    this.spawnBurst(x, y, color, 28, 'circle');
    this.spawnBurst(x, y, '#fde047', 16, 'ring');
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.radius) {
        this.damageEnemy(e, damage, { color: '#fde047', heavy: true, fruitId, burnSec });
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer += dt;
      if (!h.triggered && h.timer >= h.delay) {
        h.triggered = true;
        this.spawnBurst(h.x, h.y, h.color, h.kind === 'raigo' || h.kind === 'ice_age' ? 34 : 18, 'diamond');
        this.trauma = Math.min(1, this.trauma + (h.kind === 'raigo' || h.kind === 'ice_age' ? 0.68 : 0.25));
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          if (Math.hypot(e.x - h.x, e.y - h.y) <= h.radius + e.radius) {
            this.damageEnemy(e, h.damage, {
              color: h.accent,
              heavy: true,
              fruitId: h.fruitId,
              freezeSec: h.freezeSec,
              burnSec: h.burnSec,
            });
          }
        }
      }
      if (h.timer >= h.delay + h.duration) {
        this.hazards.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const damp = Math.pow(pt.drag, dt * 60);
      pt.vx *= damp;
      pt.vy *= damp;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.94, dt * 60);
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    for (let i = this.boatWake.length - 1; i >= 0; i--) {
      const w = this.boatWake[i];
      w.life -= dt * 1.4;
      if (w.life <= 0) this.boatWake.splice(i, 1);
    }
  }

  private getNearbyPrompt(): HudSnapshot['nearbyPrompt'] {
    const p = this.player;
    for (const wf of this.worldFruits) {
      if (Math.hypot(wf.x - p.x, wf.y - p.y) <= 72) {
        return { label: `Nhặt ${FRUITS[wf.fruitId].shortName}`, key: 'E', kind: 'fruit' };
      }
    }
    for (const npc of NPCS) {
      if (Math.hypot(npc.x - p.x, npc.y - p.y) <= 95) {
        const label =
          npc.role === 'quest' ? 'Nhận Nhiệm Vụ' : npc.role === 'sword' ? 'Cửa Hàng Kiếm' : 'Quay Trái Ác Quỷ';
        return { label, key: 'E', kind: 'npc' };
      }
    }
    return null;
  }

  private emitHud(): void {
    const p = this.player;
    const island = getIslandAt(p.x, p.y);
    const activeQuestDef = p.activeQuest ? getQuestById(p.activeQuest.questId) : null;
    const nearestBoss = findNearestBoss(this.enemies, p.x, p.y, 760);
    const currentFruit = p.fruit;
    const fruitMastery = currentFruit ? p.fruitMastery[currentFruit] : 0;
    const fruitMasteryExp = currentFruit ? p.fruitMasteryExp[currentFruit] : 0;
    const logiaActive = Boolean(currentFruit && FRUITS[currentFruit].isLogia);

    this.onHudUpdate({
      phase: this.phase,
      modal: this.modal,
      muted: this.sound.isMuted(),
      hasSave: loadSavedData() !== null,
      lastSavedAt: this.lastSavedAt,
      level: p.level,
      exp: Math.round(p.exp),
      expToNext: p.expToNext,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      energy: Math.round(p.energy),
      maxEnergy: p.maxEnergy,
      beli: Math.round(p.beli),
      bounty: Math.round(p.bounty),
      statPoints: p.statPoints,
      stats: { ...p.stats },
      weaponSlot: p.weaponSlot,
      ownedSwords: [...p.ownedSwords],
      equippedSword: p.equippedSword,
      fruit: p.fruit,
      fruitMastery,
      fruitMasteryExp,
      fruitMasteryNext: currentFruit ? masteryExpRequired(fruitMastery) : 1,
      hakiOn: p.hakiOn,
      onBoat: p.onBoat,
      dragonActive: p.dragonFormTimer > 0,
      dragonRatio: p.dragonFormTimer / p.dragonFormDuration,
      cooldowns: { ...p.cooldowns },
      activeQuest: activeQuestDef && p.activeQuest ? { def: activeQuestDef, progress: p.activeQuest.progress } : null,
      currentIsland: island ? island.name : 'Đại Dương Xanh',
      nearbyPrompt: this.getNearbyPrompt(),
      bossHud: nearestBoss
        ? {
            name: nearestBoss.name,
            level: nearestBoss.level,
            hp: Math.round(nearestBoss.hp),
            maxHp: nearestBoss.maxHp,
            color: nearestBoss.kind === 'ice_admiral' ? '#38bdf8' : '#ef4444',
          }
        : null,
      lastGachaFruit: this.lastGachaFruit,
      defeatedCount: p.defeatedCount,
      bossesDefeated: p.bossesDefeated,
      toasts: [...this.toasts],
      logiaActive,
      gameOverSnapshot: this.gameOverSnapshot,
    });
  }
}

export { QUESTS };
