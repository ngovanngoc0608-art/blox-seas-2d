import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceQuestProgress,
  applyIncomingDamage,
  clampToWorld,
  computeFruitSkillDamage,
  computeMaxEnergy,
  computeMaxHp,
  computeMeleeDamage,
  computeSwordDamage,
  expRequiredForLevel,
  getIslandAt,
  grantExpAndLevelUp,
  grantMasteryExp,
  isLogiaImmune,
  isValidSaveData,
  isWaterAt,
  rollGachaFruit,
} from './rules';
import { WORLD_SIZE } from './data';

test('stat scaling increases HP, energy, and damage accurately', () => {
  const baseStats = { melee: 1, defense: 1, sword: 1, fruit: 1 };
  const highStats = { melee: 10, defense: 10, sword: 10, fruit: 10 };

  assert.ok(computeMaxHp(highStats, 5) > computeMaxHp(baseStats, 1));
  assert.ok(computeMaxEnergy(highStats, 5) > computeMaxEnergy(baseStats, 1));
  assert.ok(computeMeleeDamage(highStats, false, false) > computeMeleeDamage(baseStats, false, false));
  assert.ok(computeSwordDamage(highStats, 'katana', true, false) > computeSwordDamage(highStats, 'katana', false, false));
  assert.ok(computeSwordDamage(highStats, 'dark_blade', false, false) > computeSwordDamage(highStats, 'katana', false, false));
  assert.ok(
    computeFruitSkillDamage(highStats, 'flame', 'V', 25, true, true) >
      computeFruitSkillDamage(baseStats, 'flame', 'Z', 1, false, false)
  );
});

test('Logia immunity blocks regular enemies 5+ levels below player', () => {
  assert.equal(isLogiaImmune('flame', 10, 5, false, false), true);
  assert.equal(isLogiaImmune('ice', 20, 10, false, false), true);
  assert.equal(isLogiaImmune('rumble', 9, 5, false, false), false);
  // Bosses bypass Logia immunity
  assert.equal(isLogiaImmune('flame', 99, 50, true, false), false);
  // Elemental attacks bypass Logia immunity
  assert.equal(isLogiaImmune('ice', 50, 20, false, true), false);
  // Dragon is Zoan, not Logia
  assert.equal(isLogiaImmune('dragon', 50, 1, false, false), false);
  // No fruit equipped
  assert.equal(isLogiaImmune(null, 50, 1, false, false), false);
});

test('Dragon form grants 35% damage reduction', () => {
  assert.equal(applyIncomingDamage(100, false), 100);
  assert.equal(applyIncomingDamage(100, true), 65);
  assert.equal(applyIncomingDamage(1, true), 1);
});

test('EXP and level up awards 3 stat points per level', () => {
  const req1 = expRequiredForLevel(1);
  const req2 = expRequiredForLevel(2);
  const res = grantExpAndLevelUp(1, 0, 0, req1 + req2 + 25);
  assert.equal(res.level, 3);
  assert.equal(res.leveledUp, 2);
  assert.equal(res.statPoints, 6);
  assert.equal(res.exp, 25);
});

test('fruit mastery levels up smoothly', () => {
  const res = grantMasteryExp(1, 0, 120);
  assert.ok(res.mastery > 1);
  assert.ok(res.leveledUp >= 1);
});

test('island and water lookup detects all 4 islands and open ocean', () => {
  assert.equal(getIslandAt(2000, 2000)?.id, 'starter');
  assert.equal(getIslandAt(3160, 900)?.id, 'jungle');
  assert.equal(getIslandAt(860, 900)?.id, 'frozen');
  assert.equal(getIslandAt(2000, 3200)?.id, 'colosseum');
  assert.equal(getIslandAt(100, 100), null);
  assert.equal(isWaterAt(100, 100), true);
  assert.equal(isWaterAt(2000, 2000), false);
});

test('clampToWorld keeps entities inside 4000x4000 bounds', () => {
  assert.deepEqual(clampToWorld(-50, 4500, 40), { x: 40, y: WORLD_SIZE - 40 });
});

test('quest progress advances and completes cleanly', () => {
  const step1 = advanceQuestProgress({ questId: 'q_pirates', progress: 0 }, 'pirate');
  assert.equal(step1.completed, null);
  assert.equal(step1.quest?.progress, 1);

  const wrongEnemy = advanceQuestProgress(step1.quest, 'gorilla');
  assert.equal(wrongEnemy.quest?.progress, 1);

  const finalStep = advanceQuestProgress({ questId: 'q_pirates', progress: 4 }, 'pirate');
  assert.equal(finalStep.quest, null);
  assert.equal(finalStep.completed?.id, 'q_pirates');
});

test('gacha roll respects weighted distribution and returns valid fruit', () => {
  assert.equal(rollGachaFruit(() => 0.01), 'flame');
  assert.equal(rollGachaFruit(() => 0.45), 'ice');
  assert.equal(rollGachaFruit(() => 0.78), 'rumble');
  assert.equal(rollGachaFruit(() => 0.99), 'dragon');
});

test('save validation rejects corrupted payloads', () => {
  assert.equal(isValidSaveData(null), false);
  assert.equal(isValidSaveData({ version: 2 }), false);
  assert.equal(
    isValidSaveData({
      version: 1,
      level: 5,
      beli: 1000,
      stats: { melee: 2, defense: 3, sword: 1, fruit: 1 },
    }),
    true
  );
});
