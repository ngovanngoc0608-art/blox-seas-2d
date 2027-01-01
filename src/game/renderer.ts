import { FRUITS, ISLANDS, NPCS, SWORDS, WORLD_SIZE } from './data';
import type {
  Enemy,
  FloatingText,
  FruitId,
  GroundHazard,
  IslandDef,
  IslandProp,
  NpcDef,
  Particle,
  PlayerData,
  Projectile,
  WorldFruit,
} from './types';

export interface RenderState {
  time: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  player: PlayerData;
  enemies: Enemy[];
  projectiles: Projectile[];
  hazards: GroundHazard[];
  worldFruits: WorldFruit[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  mouseWorldX: number;
  mouseWorldY: number;
  boatWake: { x: number; y: number; life: number }[];
  showTitleTour: boolean;
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
): void {
  const { time, cameraX, cameraY, shakeX, shakeY } = state;

  ctx.save();
  // Base sunlit ocean
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#1482c4');
  oceanGrad.addColorStop(0.5, '#1990d1');
  oceanGrad.addColorStop(1, '#1071ad');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  const viewLeft = cameraX - width / 2 + shakeX;
  const viewTop = cameraY - height / 2 + shakeY;

  ctx.translate(-viewLeft, -viewTop);

  // Subtle animated ocean waves inside viewport
  drawOceanWaves(ctx, viewLeft, viewTop, width, height, time);

  // Boat wake ripples
  for (const w of state.boatWake) {
    const r = (1 - w.life) * 28 + 10;
    ctx.strokeStyle = `rgba(240, 252, 255, ${w.life * 0.6})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw islands (shallows, beach, ground, docks, details)
  for (const island of ISLANDS) {
    if (
      island.cx + island.radius + 160 < viewLeft ||
      island.cx - island.radius - 160 > viewLeft + width ||
      island.cy + island.radius + 160 < viewTop ||
      island.cy - island.radius - 160 > viewTop + height
    ) {
      continue;
    }
    drawIsland(ctx, island, time);
  }

  // Ground hazards / attack telegraphs beneath characters
  for (const h of state.hazards) {
    drawHazard(ctx, h, time);
  }

  // Enemy attack telegraphs
  for (const e of state.enemies) {
    if (e.state === 'windup' && e.telegraphType === 'circle') {
      drawTelegraphCircle(ctx, e.telegraphX, e.telegraphY, e.telegraphRadius, e.stateTimer);
    }
  }

  // Ground props (pond, crates, rocks, ruins) drawn under entities
  for (const island of ISLANDS) {
    if (
      island.cx + island.radius + 140 < viewLeft ||
      island.cx - island.radius - 140 > viewLeft + width ||
      island.cy + island.radius + 140 < viewTop ||
      island.cy - island.radius - 140 > viewTop + height
    ) {
      continue;
    }
    for (const p of island.props) {
      if (p.kind === 'pond' || p.kind === 'ruin' || p.kind === 'rock' || p.kind === 'crate') {
        drawProp(ctx, p, time);
      }
    }
  }

  // World dropped Blox Fruits
  for (const wf of state.worldFruits) {
    drawWorldFruit(ctx, wf, time);
  }

  // Depth-sorted actors (NPCs, Enemies, Player, tall props)
  interface DrawItem {
    y: number;
    draw: () => void;
  }
  const drawList: DrawItem[] = [];

  for (const npc of NPCS) {
    if (npc.x < viewLeft - 80 || npc.x > viewLeft + width + 80 || npc.y < viewTop - 100 || npc.y > viewTop + height + 100) continue;
    drawList.push({
      y: npc.y,
      draw: () => drawNpc(ctx, npc, time),
    });
  }

  for (const enemy of state.enemies) {
    if (enemy.state === 'dead' && enemy.koTimer <= 0) continue;
    if (enemy.x < viewLeft - 120 || enemy.x > viewLeft + width + 120 || enemy.y < viewTop - 140 || enemy.y > viewTop + height + 120) continue;
    drawList.push({
      y: enemy.y,
      draw: () => drawEnemy(ctx, enemy, time, !state.showTitleTour),
    });
  }

  drawList.push({
    y: state.player.y,
    draw: () => drawPlayer(ctx, state.player, time),
  });

  // Tall props (trees, shacks, igloos, pillars)
  for (const island of ISLANDS) {
    if (
      island.cx + island.radius + 140 < viewLeft ||
      island.cx - island.radius - 140 > viewLeft + width ||
      island.cy + island.radius + 140 < viewTop ||
      island.cy - island.radius - 140 > viewTop + height
    ) {
      continue;
    }
    for (const p of island.props) {
      if (p.kind !== 'pond' && p.kind !== 'ruin' && p.kind !== 'rock' && p.kind !== 'crate') {
        drawList.push({
          y: p.y + (p.kind === 'shack' || p.kind === 'igloo' ? 14 : 6),
          draw: () => drawProp(ctx, p, time),
        });
      }
    }
  }

  drawList.sort((a, b) => a.y - b.y);
  for (const item of drawList) {
    item.draw();
  }

  // Projectiles
  for (const proj of state.projectiles) {
    drawProjectile(ctx, proj, time);
  }

  // Particles
  drawParticles(ctx, state.particles);

  // Floating combat numbers & status callouts
  for (const ft of state.floatingTexts) {
    drawFloatingText(ctx, ft);
  }

  // Subtle world boundary rope/buoys warning
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 22]);
  ctx.strokeRect(48, 48, WORLD_SIZE - 96, WORLD_SIZE - 96);
  ctx.setLineDash([]);

  ctx.restore();

  // Gentle sunlit vignette (very subtle warm horizon glare, NO neon)
  if (!state.showTitleTour && state.player.hp / state.player.maxHp < 0.28) {
    const pulse = 0.2 + Math.sin(time * 7) * 0.08;
    const vg = ctx.createRadialGradient(width / 2, height / 2, width * 0.28, width / 2, height / 2, width * 0.72);
    vg.addColorStop(0, 'rgba(220, 38, 38, 0)');
    vg.addColorStop(1, `rgba(220, 38, 38, ${pulse})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawOceanWaves(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  time: number
): void {
  const stepX = 140;
  const stepY = 110;
  const startX = Math.floor(left / stepX) * stepX;
  const startY = Math.floor(top / stepY) * stepY;

  ctx.strokeStyle = 'rgba(215, 244, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();

  for (let y = startY; y < top + height + stepY; y += stepY) {
    for (let x = startX; x < left + width + stepX; x += stepX) {
      const shift = ((y / stepY) % 2) * 55;
      const wx = x + shift + Math.sin(time * 1.1 + y * 0.015 + x * 0.008) * 18;
      const wy = y + Math.cos(time * 0.9 + x * 0.01) * 7;
      ctx.moveTo(wx - 22, wy);
      ctx.quadraticCurveTo(wx, wy - 7, wx + 22, wy);
    }
  }
  ctx.stroke();
}

function drawIsland(ctx: CanvasRenderingContext2D, island: IslandDef, time: number): void {
  const { cx, cy, radius, beachWidth } = island;

  // Outer turquoise shallow ring
  const foamPulse = Math.sin(time * 2.1 + cx * 0.01) * 5;
  ctx.fillStyle = island.shallowColor;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + beachWidth + 46 + foamPulse, 0, Math.PI * 2);
  ctx.fill();

  // Animated sea foam edge
  ctx.strokeStyle = 'rgba(245, 252, 255, 0.65)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + beachWidth + 8 + foamPulse * 0.7, 0, Math.PI * 2);
  ctx.stroke();

  // Wooden docks
  for (const dock of island.docks) {
    ctx.save();
    ctx.translate(dock.x, dock.y);
    ctx.rotate(dock.angle);
    // Shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(-20, -34, 152, 76);
    // Planks
    ctx.fillStyle = '#925a2b';
    ctx.strokeStyle = '#3b200c';
    ctx.lineWidth = 3;
    ctx.fillRect(-22, -36, 150, 72);
    ctx.strokeRect(-22, -36, 150, 72);
    for (let px = -8; px < 124; px += 15) {
      ctx.beginPath();
      ctx.moveTo(px, -36);
      ctx.lineTo(px, 36);
      ctx.strokeStyle = '#5a3214';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Corner bollards
    ctx.fillStyle = '#6b3e1b';
    ctx.strokeStyle = '#3b200c';
    ctx.lineWidth = 2.5;
    for (const py of [-32, 32]) {
      ctx.beginPath();
      ctx.arc(122, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Beach ring
  ctx.fillStyle = island.beachColor;
  ctx.strokeStyle = 'rgba(146, 104, 48, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + beachWidth, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Main ground plateau with Roblox chunky rim shadow
  ctx.fillStyle = island.groundAltColor;
  ctx.beginPath();
  ctx.arc(cx, cy + 8, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = island.groundColor;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 4, 0, Math.PI * 2);
  ctx.fill();

  // Island-specific terrain details
  if (island.id === 'starter') {
    // Cozy cobblestone plaza for NPCs
    ctx.fillStyle = '#d6c3a1';
    ctx.strokeStyle = '#a8926e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(2000, 1925, 160, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dirt paths to docks
    ctx.strokeStyle = '#d8b67b';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2000, 2080);
    ctx.lineTo(2000, 2490);
    ctx.moveTo(2145, 1955);
    ctx.lineTo(2490, 2000);
    ctx.stroke();

    // Subtle Roblox grass tufts
    ctx.fillStyle = '#409634';
    for (let i = 0; i < 20; i++) {
      const a = i * 1.13;
      const d = 220 + (i % 4) * 52;
      ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 14, 7);
    }
  } else if (island.id === 'jungle') {
    // Mossy stone temple arena ring
    ctx.fillStyle = '#8d9991';
    ctx.strokeStyle = '#4b5950';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 185, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#758279';
    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.fill();
  } else if (island.id === 'frozen') {
    // Soft snow drifts
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i++) {
      const a = i * 0.92;
      const d = 190 + (i % 3) * 70;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 42, 22, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (island.id === 'colosseum') {
    // Grand Colosseum stone floor & battle ring
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 355, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e7c894';
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Island name banner painted subtly on the beach entry (world landmark)
  ctx.save();
  ctx.font = '800 22px "Baloo 2", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillStyle = '#fff9e6';
  const labelY = cy - radius - 26;
  ctx.strokeText(`${island.name} (${island.levelLabel})`, cx, labelY);
  ctx.fillText(`${island.name} (${island.levelLabel})`, cx, labelY);
  ctx.restore();
}

function drawProp(ctx: CanvasRenderingContext2D, p: IslandProp, time: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scale, p.scale);

  if (p.kind === 'pond') {
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 92, 58, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ice reflection streaks
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.lineTo(-10, -28);
    ctx.moveTo(14, 14);
    ctx.lineTo(44, 4);
    ctx.stroke();
  } else if (p.kind === 'rock') {
    ctx.fillStyle = 'rgba(15,23,42,0.18)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, 8);
    ctx.lineTo(-18, -16);
    ctx.lineTo(8, -22);
    ctx.lineTo(28, -4);
    ctx.lineTo(22, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.lineTo(6, -18);
    ctx.lineTo(12, -2);
    ctx.lineTo(-8, -2);
    ctx.closePath();
    ctx.fill();
  } else if (p.kind === 'crate') {
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(-16, -6, 38, 28);
    ctx.fillStyle = '#c27b38';
    ctx.strokeStyle = '#4a280b';
    ctx.lineWidth = 3;
    ctx.fillRect(-18, -18, 36, 36);
    ctx.strokeRect(-18, -18, 36, 36);
    ctx.beginPath();
    ctx.moveTo(-18, -18);
    ctx.lineTo(18, 18);
    ctx.moveTo(18, -18);
    ctx.lineTo(-18, 18);
    ctx.stroke();
  } else if (p.kind === 'palm') {
    const sway = Math.sin(time * 1.4 + p.x * 0.01) * 4;
    ctx.fillStyle = 'rgba(15,23,42,0.18)';
    ctx.beginPath();
    ctx.ellipse(12, 12, 42, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Curved trunk
    ctx.strokeStyle = '#3b200c';
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(10, -28, sway + 6, -54);
    ctx.stroke();
    ctx.strokeStyle = '#a4642a';
    ctx.lineWidth = 11;
    ctx.stroke();
    // Coconuts
    ctx.fillStyle = '#5a3214';
    for (const [cx, cy] of [[-4, -46], [14, -48], [6, -42]]) {
      ctx.beginPath();
      ctx.arc(sway + cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fronds
    ctx.save();
    ctx.translate(sway + 6, -54);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#40c057';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(22, -16, 48, 2);
      ctx.quadraticCurveTo(22, 12, 0, 0);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (p.kind === 'jungle_tree') {
    const sway = Math.sin(time * 1.1 + p.y * 0.01) * 2.5;
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.beginPath();
    ctx.ellipse(6, 16, 56, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d4c2f';
    ctx.strokeStyle = '#2d1c0f';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-13, -38, 26, 52);
    ctx.strokeRect(-13, -38, 26, 52);
    // Blocky lush canopy layers
    ctx.fillStyle = '#1b6b2f';
    ctx.strokeStyle = '#0f3d1a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(sway - 22, -46, 30, 0, Math.PI * 2);
    ctx.arc(sway + 22, -46, 30, 0, Math.PI * 2);
    ctx.arc(sway, -68, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38a147';
    ctx.beginPath();
    ctx.arc(sway, -72, 22, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'pine') {
    ctx.fillStyle = 'rgba(15,23,42,0.16)';
    ctx.beginPath();
    ctx.ellipse(6, 12, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(-8, -14, 16, 24);
    for (let layer = 0; layer < 3; layer++) {
      const ly = -16 - layer * 22;
      const lw = 38 - layer * 8;
      ctx.fillStyle = '#1e5e4f';
      ctx.strokeStyle = '#0f3028';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, ly - 28);
      ctx.lineTo(-lw, ly + 8);
      ctx.lineTo(lw, ly + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Snow cap
      ctx.fillStyle = '#f8fbff';
      ctx.beginPath();
      ctx.moveTo(0, ly - 28);
      ctx.lineTo(-lw * 0.55, ly - 8);
      ctx.lineTo(lw * 0.55, ly - 8);
      ctx.closePath();
      ctx.fill();
    }
  } else if (p.kind === 'shack') {
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(-46, -12, 100, 56);
    // Walls
    ctx.fillStyle = '#d9b382';
    ctx.strokeStyle = '#4a2c10';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-48, -32, 96, 62);
    ctx.strokeRect(-48, -32, 96, 62);
    // Door
    ctx.fillStyle = '#6b3e1b';
    ctx.fillRect(-14, -2, 28, 32);
    ctx.strokeRect(-14, -2, 28, 32);
    // Roof
    ctx.fillStyle = '#c84b31';
    ctx.beginPath();
    ctx.moveTo(-58, -30);
    ctx.lineTo(0, -76);
    ctx.lineTo(58, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Window
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(-38, -16, 16, 16);
    ctx.strokeRect(-38, -16, 16, 16);
    ctx.fillRect(22, -16, 16, 16);
    ctx.strokeRect(22, -16, 16, 16);
  } else if (p.kind === 'igloo') {
    ctx.fillStyle = 'rgba(30,58,138,0.12)';
    ctx.beginPath();
    ctx.ellipse(4, 12, 48, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fbff';
    ctx.strokeStyle = '#648cb0';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 8, 44, Math.PI, 0);
    ctx.lineTo(44, 14);
    ctx.lineTo(-44, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.arc(0, 14, 16, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'ruin') {
    ctx.fillStyle = '#6b7280';
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-68, -28, 26, 46);
    ctx.strokeRect(-68, -28, 26, 46);
    ctx.fillRect(42, -28, 26, 46);
    ctx.strokeRect(42, -28, 26, 46);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(-76, -42, 152, 22);
    ctx.strokeRect(-76, -42, 152, 22);
    // Moss accents
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-62, -42, 24, 9);
    ctx.fillRect(28, -42, 32, 8);
  } else if (p.kind === 'pillar') {
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.beginPath();
    ctx.ellipse(6, 10, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e6cb';
    ctx.strokeStyle = '#785a2d';
    ctx.lineWidth = 3;
    ctx.fillRect(-18, -56, 36, 66);
    ctx.strokeRect(-18, -56, 36, 66);
    ctx.fillStyle = '#e5cfa3';
    ctx.fillRect(-24, -64, 48, 12);
    ctx.strokeRect(-24, -64, 48, 12);
    ctx.fillRect(-24, 4, 48, 10);
    ctx.strokeRect(-24, 4, 48, 10);
  }

  ctx.restore();
}

function drawWorldFruit(ctx: CanvasRenderingContext2D, wf: WorldFruit, time: number): void {
  const def = FRUITS[wf.fruitId];
  const bob = Math.sin(time * 3.2 + wf.bobPhase) * 6;
  ctx.save();
  ctx.translate(wf.x, wf.y);

  // Soft ground aura ring
  ctx.fillStyle = def.auraColor;
  ctx.beginPath();
  ctx.ellipse(0, 12, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob - 8);
  // Fruit body (Roblox cube/rounded fruit)
  ctx.fillStyle = def.primaryColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 28, 8);
  ctx.fill();
  ctx.stroke();

  // Swirl emblem
  ctx.strokeStyle = def.accentColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 1.5);
  ctx.stroke();

  // Leaf & stem
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.quadraticCurveTo(4, -24, 10, -22);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.ellipse(-6, -18, 6, 3.5, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Label
  ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillStyle = '#fef9c3';
  ctx.strokeText(def.shortName, 0, -30);
  ctx.fillText(def.shortName, 0, -30);

  ctx.restore();
}

function drawNpc(ctx: CanvasRenderingContext2D, npc: NpcDef, time: number): void {
  const bob = Math.sin(time * 2.5 + npc.x * 0.02) * 2;
  ctx.save();
  ctx.translate(npc.x, npc.y);

  // Friendly ring under feet
  ctx.strokeStyle = npc.role === 'quest' ? '#facc15' : npc.role === 'sword' ? '#fb7185' : '#a78bfa';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 14, 24, 11, 0, 0, Math.PI * 2);
  ctx.stroke();

  drawBlockyCharacter(ctx, {
    yOffset: bob,
    facing: Math.PI / 2,
    walkDist: 0,
    skin: '#f6d1b1',
    shirt: npc.shirtColor,
    pants: npc.pantsColor,
    hair: npc.hairColor,
    hat: npc.hatColor,
    capeColor: npc.role === 'gacha' ? '#581c87' : undefined,
    scale: 1,
    hakiOn: false,
    attackTimer: 0,
    attackDir: 1,
    weaponColor: npc.role === 'sword' ? '#e2e8f0' : undefined,
    expression: 'happy',
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
  });

  // Floating role marker (!, sword, fruit)
  const markerY = -66 + Math.sin(time * 4) * 4;
  if (npc.role === 'quest') {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, markerY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 18px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, markerY + 1);
  } else {
    const tag = npc.role === 'sword' ? 'KIẾM' : 'GACHA';
    ctx.font = '800 12px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = npc.role === 'sword' ? '#ef4444' : '#7c3aed';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-28, markerY - 11, 56, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag, 0, markerY + 3);
  }

  // Name tag
  ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillStyle = '#f8fafc';
  ctx.strokeText(npc.name, 0, 34);
  ctx.fillText(npc.name, 0, 34);

  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerData, time: number): void {
  const dragonActive = p.dragonFormTimer > 0;
  ctx.save();
  ctx.translate(p.x, p.y);

  // Wooden boat underneath player when sailing
  if (p.onBoat) {
    drawWoodenBoat(ctx, p.facing, time);
  }

  // Elemental aura ring when powering up or using Haki / Fruit
  if (p.fruit && (p.weaponSlot === 3 || p.hakiOn || dragonActive)) {
    const def = FRUITS[p.fruit];
    const auraR = (dragonActive ? 68 : 34) + Math.sin(time * 8) * 5;
    ctx.save();
    ctx.strokeStyle = dragonActive ? '#fbbf24' : def.primaryColor;
    ctx.fillStyle = def.auraColor;
    ctx.lineWidth = dragonActive ? 4.5 : 2.5;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(0, 10, auraR, auraR * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Haki dark lightning flickers
  if (p.hakiOn) {
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * 2.1;
      const rx = Math.cos(a) * 28;
      const ry = Math.sin(a) * 14 - 16;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(a + 1.2) * 10, ry - 12);
      ctx.stroke();
    }
  }

  // Attack swing arc
  if (p.attackTimer > 0) {
    const ratio = p.attackTimer / 0.18;
    const range = (p.weaponSlot === 2 ? SWORDS[p.equippedSword].range : 58) * (dragonActive ? 1.5 : 1);
    const arcColor = p.hakiOn
      ? '#111827'
      : p.weaponSlot === 2
        ? SWORDS[p.equippedSword].id === 'dark_blade'
          ? '#22c55e'
          : '#f8fafc'
        : p.weaponSlot === 3 && p.fruit
          ? FRUITS[p.fruit].primaryColor
          : '#fde047';
    ctx.save();
    ctx.rotate(p.facing);
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = p.weaponSlot === 2 ? 12 * ratio + 4 : 10 * ratio;
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, ratio * 1.4);
    ctx.beginPath();
    ctx.arc(0, 0, range * 0.8, -0.95, 0.95);
    ctx.stroke();
    ctx.restore();
  }

  if (dragonActive) {
    drawDragonHero(ctx, p.facing, time, p.hitFlash);
  } else {
    const swordDef = SWORDS[p.equippedSword];
    drawBlockyCharacter(ctx, {
      yOffset: p.onBoat ? -12 : 0,
      facing: p.facing,
      walkDist: p.onBoat ? 0 : p.walkDist,
      skin: '#f6d1b1',
      shirt: '#ef4444',
      pants: '#1d4ed8',
      hair: '#1e293b',
      hat: '#facc15',
      capeColor: '#b91c1c',
      scale: 1.05,
      hakiOn: p.hakiOn,
      attackTimer: p.attackTimer,
      attackDir: p.attackSwingDir,
      weaponColor: p.weaponSlot === 2 ? swordDef.bladeColor : undefined,
      isSwordEquipped: p.weaponSlot === 2,
      dualSword: p.weaponSlot === 2 && p.equippedSword === 'dual_katana',
      expression: p.attackTimer > 0 ? 'angry' : 'happy',
      hitFlash: p.hitFlash,
      squashX: p.squashX,
      squashY: p.squashY,
    });
  }

  ctx.restore();
}

function drawWoodenBoat(ctx: CanvasRenderingContext2D, facing: number, time: number): void {
  const bob = Math.sin(time * 4) * 2.5;
  ctx.save();
  ctx.translate(0, 12 + bob);
  ctx.rotate(facing);

  // Water shadow
  ctx.fillStyle = 'rgba(12, 74, 110, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 52, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hull
  ctx.fillStyle = '#9a5b25';
  ctx.strokeStyle = '#3b200c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(54, 0);
  ctx.quadraticCurveTo(32, -24, -44, -20);
  ctx.lineTo(-48, 0);
  ctx.lineTo(-44, 20);
  ctx.quadraticCurveTo(32, 24, 54, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Deck interior
  ctx.fillStyle = '#c27b38';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.quadraticCurveTo(24, -16, -36, -14);
  ctx.lineTo(-36, 14);
  ctx.quadraticCurveTo(24, 16, 40, 0);
  ctx.closePath();
  ctx.fill();

  // Billowed white sail
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = '#785a2d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(8, -28);
  ctx.quadraticCurveTo(24, 0, 8, 28);
  ctx.lineTo(0, 28);
  ctx.quadraticCurveTo(10, 0, 0, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mast
  ctx.fillStyle = '#5a3214';
  ctx.beginPath();
  ctx.arc(4, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDragonHero(
  ctx: CanvasRenderingContext2D,
  facing: number,
  time: number,
  hitFlash: number
): void {
  const wingFlap = Math.sin(time * 7.5) * 14;
  ctx.save();

  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 62, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(facing);

  // Sweeping tail
  const tailWag = Math.sin(time * 6) * 12;
  ctx.fillStyle = '#b91c1c';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.quadraticCurveTo(-56, tailWag, -88, -tailWag * 0.6);
  ctx.lineTo(-76, -tailWag * 0.6 - 10);
  ctx.quadraticCurveTo(-50, tailWag - 10, -22, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Giant wings
  ctx.fillStyle = '#dc2626';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(4, side * 16);
    ctx.lineTo(-28, side * (68 + wingFlap));
    ctx.lineTo(12, side * (56 + wingFlap * 0.8));
    ctx.lineTo(24, side * 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold wing trim
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, side * 16);
    ctx.lineTo(-28, side * (68 + wingFlap));
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
  }

  // Blocky armored torso
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(-34, -26, 68, 52, 10);
  ctx.fill();
  ctx.stroke();

  // Gold belly plates
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-14, -18, 28, 36);

  // Fierce blocky dragon head
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#dc2626';
  ctx.beginPath();
  ctx.roundRect(18, -22, 42, 44, 8);
  ctx.fill();
  ctx.stroke();

  // Golden horns
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(24, -18);
  ctx.lineTo(4, -36);
  ctx.lineTo(32, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(24, 18);
  ctx.lineTo(4, 36);
  ctx.lineTo(32, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing golden eyes
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(42, -14, 10, 7);
  ctx.fillRect(42, 7, 10, 7);

  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number, showBars = true): void {
  ctx.save();
  ctx.translate(e.x, e.y);

  if (e.state === 'dead') {
    const t = Math.max(0, e.koTimer / 0.4);
    ctx.globalAlpha = t;
    ctx.rotate((1 - t) * 1.1);
  }

  // Ground aura for fruit bounty hunters or bosses
  if (e.isBoss || e.fruit) {
    const c = e.fruit ? FRUITS[e.fruit].primaryColor : e.kind === 'ice_admiral' ? '#38bdf8' : '#f59e0b';
    ctx.strokeStyle = c;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 14, e.radius * 1.15, e.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const isGorilla = e.kind === 'gorilla' || e.kind === 'gorilla_king';
  const isSnowman = e.kind === 'snowman';

  if (isSnowman) {
    drawSnowman(ctx, e, time);
  } else {
    drawBlockyCharacter(ctx, {
      yOffset: 0,
      facing: e.facing,
      walkDist: e.walkDist,
      skin: e.colorSkin,
      shirt: e.colorShirt,
      pants: e.colorPants,
      hair: e.colorHair,
      hat: e.kind === 'gorilla_king' ? '#facc15' : e.kind === 'ice_admiral' ? '#1e3a8a' : e.kind === 'pirate' ? '#b91c1c' : undefined,
      capeColor: e.kind === 'ice_admiral' ? '#0284c7' : e.kind === 'bounty_hunter' ? (e.fruit ? FRUITS[e.fruit].secondaryColor : '#334155') : undefined,
      scale: isGorilla ? (e.isBoss ? 1.85 : 1.18) : e.isBoss ? 1.65 : 1.0,
      hakiOn: false,
      attackTimer: e.state === 'attack' ? 0.14 : 0,
      attackDir: 1,
      weaponColor: e.kind === 'pirate' ? '#cbd5e1' : e.kind === 'ice_admiral' ? '#7dd3fc' : undefined,
      isSwordEquipped: e.kind === 'pirate' || e.kind === 'ice_admiral',
      expression: 'angry',
      hitFlash: e.hitFlash,
      squashX: e.squashX,
      squashY: e.squashY,
    });
  }

  // Frozen ice crystal stun overlay
  if (e.stunTimer > 0) {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-e.radius, -e.radius * 2.1, e.radius * 2, e.radius * 2.3, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Overhead name & HP bar (skip when dead or on title tour)
  if (showBars && e.state !== 'dead') {
    const barW = e.isBoss ? 108 : 58;
    const barH = e.isBoss ? 10 : 7;
    const barY = e.isBoss ? -120 : -72;

    ctx.font = e.isBoss ? '800 14px "Baloo 2", sans-serif' : '700 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillStyle = e.isBoss ? '#fde047' : '#f8fafc';
    const label = `${e.name} [Lv.${e.level}]`;
    ctx.strokeText(label, 0, barY - 8);
    ctx.fillText(label, 0, barY - 8);

    // HP background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-barW / 2 - 2, barY - 2, barW + 4, barH + 4);
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    ctx.fillStyle = e.isBoss ? '#ef4444' : '#22c55e';
    ctx.fillRect(-barW / 2, barY, barW * ratio, barH);
  }

  ctx.restore();
}

function drawSnowman(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const bob = Math.abs(Math.sin(e.walkDist * 0.08)) * 4;
  ctx.save();
  ctx.translate(0, -bob);
  ctx.scale(e.squashX, e.squashY);

  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + bob, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyFill = e.hitFlash > 0 ? '#fef08a' : '#f8fbff';
  ctx.fillStyle = bodyFill;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  // Lower cube-ball
  ctx.beginPath();
  ctx.roundRect(-20, -14, 40, 28, 12);
  ctx.fill();
  ctx.stroke();
  // Head
  ctx.beginPath();
  ctx.roundRect(-16, -42, 32, 30, 10);
  ctx.fill();
  ctx.stroke();
  // Red scarf
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-16, -18, 32, 8);
  ctx.strokeRect(-16, -18, 32, 8);
  // Top hat
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-18, -46, 36, 7);
  ctx.fillRect(-11, -60, 22, 16);
  // Eyes & carrot nose
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-8, -33, 5, 5);
  ctx.fillRect(3, -33, 5, 5);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(14 + Math.sin(time * 2) * 1, -24);
  ctx.lineTo(0, -21);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface CharacterStyle {
  yOffset: number;
  facing: number;
  walkDist: number;
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hat?: string;
  capeColor?: string;
  scale: number;
  hakiOn: boolean;
  attackTimer: number;
  attackDir: number;
  weaponColor?: string;
  isSwordEquipped?: boolean;
  dualSword?: boolean;
  expression: 'happy' | 'angry';
  hitFlash: number;
  squashX: number;
  squashY: number;
}

function drawBlockyCharacter(ctx: CanvasRenderingContext2D, c: CharacterStyle): void {
  const faceRight = Math.cos(c.facing) >= 0;
  const stride = Math.sin(c.walkDist * 0.14) * 6;

  ctx.save();
  ctx.translate(0, c.yOffset);
  ctx.scale(c.scale * c.squashX, c.scale * c.squashY);

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flowing cape
  if (c.capeColor) {
    ctx.fillStyle = c.capeColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const flare = faceRight ? -10 : 10;
    ctx.moveTo(-11, -26);
    ctx.lineTo(11, -26);
    ctx.lineTo(16 + flare, 6);
    ctx.lineTo(-16 + flare, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.8;

  // Blocky legs
  ctx.fillStyle = c.hitFlash > 0 ? '#ffffff' : c.pants;
  ctx.fillRect(-10, -4 + stride * 0.4, 9, 16);
  ctx.strokeRect(-10, -4 + stride * 0.4, 9, 16);
  ctx.fillRect(1, -4 - stride * 0.4, 9, 16);
  ctx.strokeRect(1, -4 - stride * 0.4, 9, 16);

  // Blocky torso
  ctx.fillStyle = c.hitFlash > 0 ? '#ffffff' : c.shirt;
  ctx.beginPath();
  ctx.roundRect(-12, -26, 24, 24, 3);
  ctx.fill();
  ctx.stroke();
  // Shirt top highlight
  if (c.hitFlash <= 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-10, -24, 20, 6);
  }

  // Arms (with Armament Haki blackening!)
  const armColor = c.hitFlash > 0 ? '#ffffff' : c.hakiOn ? '#111827' : c.skin;
  const punchOffset = c.attackTimer > 0 ? (faceRight ? 8 : -8) : 0;

  // Back arm
  ctx.fillStyle = armColor;
  ctx.fillRect(-20, -24 - stride * 0.25, 8, 20);
  ctx.strokeRect(-20, -24 - stride * 0.25, 8, 20);
  if (c.hakiOn && c.hitFlash <= 0) {
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-19, -23 - stride * 0.25, 6, 18);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
  }

  // Front/Weapon arm
  ctx.save();
  ctx.translate(15 + punchOffset * 0.5, -18 + stride * 0.25);
  if (c.attackTimer > 0) {
    ctx.rotate(c.attackDir * 0.7);
  }
  ctx.fillStyle = armColor;
  ctx.fillRect(-4, -6, 8, 20);
  ctx.strokeRect(-4, -6, 8, 20);
  if (c.hakiOn && c.hitFlash <= 0) {
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-3, -5, 6, 18);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
  }

  // Sword held in hand
  if (c.isSwordEquipped && c.weaponColor) {
    ctx.fillStyle = c.hakiOn ? '#111827' : c.weaponColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(faceRight ? 36 : -36, -12);
    ctx.lineTo(faceRight ? 32 : -32, -16);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Hilt guard
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-4, 2, 10, 4);
  }
  ctx.restore();

  if (c.dualSword && c.weaponColor) {
    ctx.save();
    ctx.translate(-16, -16);
    ctx.fillStyle = c.hakiOn ? '#111827' : c.weaponColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.lineTo(-32, -14);
    ctx.lineTo(-28, -18);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Blocky Roblox Head
  ctx.fillStyle = c.hitFlash > 0 ? '#ffffff' : c.skin;
  ctx.beginPath();
  ctx.roundRect(-13, -50, 26, 25, 6);
  ctx.fill();
  ctx.stroke();

  // Spiky hair
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.moveTo(-15, -42);
  ctx.lineTo(-14, -54);
  ctx.lineTo(-4, -58);
  ctx.lineTo(2, -52);
  ctx.lineTo(10, -58);
  ctx.lineTo(15, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Optional hat (Strawhat / Pirate bandana / Admiral cap / Crown)
  if (c.hat) {
    ctx.fillStyle = c.hat;
    ctx.beginPath();
    ctx.roundRect(-17, -56, 34, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-10, -64, 20, 9);
    ctx.strokeRect(-10, -64, 20, 9);
  }

  // Expressive Roblox face
  const eyeOffsetX = faceRight ? 2 : -2;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-7 + eyeOffsetX, -41, 4, 5);
  ctx.fillRect(3 + eyeOffsetX, -41, 4, 5);
  if (c.expression === 'angry') {
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9 + eyeOffsetX, -44);
    ctx.lineTo(-2 + eyeOffsetX, -42);
    ctx.moveTo(9 + eyeOffsetX, -44);
    ctx.lineTo(2 + eyeOffsetX, -42);
    ctx.stroke();
    // Determined smirk
    ctx.beginPath();
    ctx.moveTo(-4 + eyeOffsetX, -31);
    ctx.lineTo(4 + eyeOffsetX, -32);
    ctx.stroke();
  } else {
    // Cheerful smile
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(eyeOffsetX, -34, 5, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTelegraphCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  remaining: number
): void {
  const pulse = 0.22 + (1 - Math.min(1, remaining / 0.6)) * 0.25;
  ctx.save();
  ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.9)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHazard(ctx: CanvasRenderingContext2D, h: GroundHazard, time: number): void {
  ctx.save();
  ctx.translate(h.x, h.y);

  if (!h.triggered) {
    const p = Math.min(1, h.timer / Math.max(0.05, h.delay));
    ctx.fillStyle = `${h.color}33`;
    ctx.strokeStyle = h.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner charge ring
    ctx.strokeStyle = h.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius * p, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const remain = Math.max(0, 1 - (h.timer - h.delay) / Math.max(0.1, h.duration));
    ctx.globalAlpha = remain;

    if (h.kind === 'flame_pillar') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(0, 0, h.radius, h.radius * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-h.radius * 0.45, -150 * remain, h.radius * 0.9, 150 * remain);
    } else if (h.kind === 'ice_age' || h.kind === 'ice_wave') {
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Jagged ice spikes
      ctx.fillStyle = '#e0f2fe';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + time * 0.5;
        const rx = Math.cos(a) * h.radius * 0.65;
        const ry = Math.sin(a) * h.radius * 0.65;
        ctx.beginPath();
        ctx.moveTo(rx - 10, ry);
        ctx.lineTo(rx, ry - 34 * remain);
        ctx.lineTo(rx + 10, ry);
        ctx.closePath();
        ctx.fill();
      }
    } else if (h.kind === 'thunder_strike' || h.kind === 'raigo') {
      ctx.fillStyle = h.kind === 'raigo' ? '#fef08a' : '#facc15';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sky bolt
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = h.kind === 'raigo' ? 18 : 10;
      ctx.beginPath();
      ctx.moveTo(0, -240);
      ctx.lineTo(-16, -150);
      ctx.lineTo(14, -70);
      ctx.lineTo(0, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = h.color;
      ctx.strokeStyle = h.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile, time: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  if (p.kind === 'emperor') {
    // Giant Flame Emperor Sun
    const pulse = 1 + Math.sin(time * 16) * 0.08;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'ice_spear' || p.kind === 'ice_bird') {
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.radius * 1.4, 0);
    ctx.lineTo(-p.radius, -p.radius * 0.65);
    ctx.lineTo(-p.radius * 0.5, 0);
    ctx.lineTo(-p.radius, p.radius * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'lightning' || p.kind === 'thunder_dragon') {
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.radius * 1.6, 0);
    ctx.lineTo(0, -p.radius * 0.9);
    ctx.lineTo(-p.radius * 1.2, 0);
    ctx.lineTo(0, p.radius * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'dragon_claw') {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const dy of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.arc(0, dy, p.radius * 0.8, -0.7, 0.7);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.coreColor;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (!pt.active) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.strokeStyle = pt.color;
    if (pt.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'square') {
      const s = pt.size * alpha + 2;
      ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
    } else if (pt.shape === 'ring') {
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.2 - alpha * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const s = pt.size * alpha + 2;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-s / 2, -s / 2, s, s);
    }
    ctx.restore();
  }
}

function drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText): void {
  const alpha = Math.min(1, (ft.life / ft.maxLife) * 2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${Math.round(18 * ft.scale)}px "Baloo 2", sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.fillStyle = ft.color;
  ctx.strokeText(ft.text, ft.x, ft.y);
  ctx.fillText(ft.text, ft.x, ft.y);
  ctx.restore();
}

export function renderMinimap(
  canvas: HTMLCanvasElement,
  player: PlayerData,
  enemies: Enemy[],
  worldFruits: WorldFruit[]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const scale = w / WORLD_SIZE;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0e69a1';
  ctx.fillRect(0, 0, w, h);

  // Islands
  for (const island of ISLANDS) {
    ctx.fillStyle = island.beachColor;
    ctx.beginPath();
    ctx.arc(island.cx * scale, island.cy * scale, (island.radius + island.beachWidth) * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = island.groundColor;
    ctx.beginPath();
    ctx.arc(island.cx * scale, island.cy * scale, island.radius * scale, 0, Math.PI * 2);
    ctx.fill();

    // Short island label cleanly below dot/boss marker
    ctx.font = '700 8.5px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    const short =
      island.id === 'starter'
        ? 'Khởi Đầu'
        : island.id === 'jungle'
          ? 'Rừng'
          : island.id === 'frozen'
            ? 'Tuyết'
            : 'PvP';
    ctx.fillText(short, island.cx * scale, (island.cy + island.radius + 250) * scale);
  }

  // Dropped fruits (purple/gold pips)
  for (const wf of worldFruits) {
    ctx.fillStyle = FRUITS[wf.fruitId].primaryColor;
    ctx.beginPath();
    ctx.arc(wf.x * scale, wf.y * scale, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boss markers (crimson diamond)
  for (const e of enemies) {
    if (!e.isBoss || e.state === 'dead') continue;
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(e.x * scale, e.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Player dot
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(player.x * scale, player.y * scale, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
