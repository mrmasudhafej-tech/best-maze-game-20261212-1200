// Canvas rendering for Lantern Hollow: the maze with lantern fog, the
// sidebar with the map that fills as you go, the timed/counted HUD, and the
// title / level-done / victory overlays. Buttons return their hit rects.
import { cellIndex, NORTH, EAST, SOUTH, WEST } from './mazeGenerator.js';
import { formatTime, displayTimeMs, exploredPercent, gateOpen } from './gameState.js';

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 720;
export const MAZE_ORIGIN_X = 24;
export const MAZE_ORIGIN_Y = 96;
export const MAZE_AREA_WIDTH = 640;
export const SIDEBAR_X = 688;

const PALETTE = {
  page: '#0b1a1e',
  floor: '#1d3a2f',
  floorLit: '#2c5a44',
  wall: '#0e2a22',
  hedge: '#3f7a4e',
  hedgeTop: '#5da86a',
  player: '#ffd76a',
  ember: '#ff9d2e',
  gate: '#ffd700',
  gateLocked: '#8a7a3a',
  thorn: '#b8455a',
  wisp: '#a8e6ff',
  cracked: '#c9a86a',
  text: '#f4ecd8',
  dim: '#9db8a8',
  panel: '#122b26',
};

export function mazeCellSize(run) {
  const maze = run.level.maze;
  const sizeByWidth = Math.floor(MAZE_AREA_WIDTH / maze.cols);
  const sizeByHeight = Math.floor(600 / maze.rows);
  return Math.min(sizeByWidth, sizeByHeight, 52);
}

export function cellRect(run, x, y) {
  const size = mazeCellSize(run);
  return { x: MAZE_ORIGIN_X + x * size, y: MAZE_ORIGIN_Y + y * size, size };
}

export function playerPixel(run) {
  const size = mazeCellSize(run);
  const from = run.fromCell;
  const to = run.moveTarget ?? run.player;
  const t = run.moveTarget ? Math.min(1, run.moveProgress) : 1;
  const ease = t * t * (3 - 2 * t);
  const gx = from.x + (to.x - from.x) * ease;
  const gy = from.y + (to.y - from.y) * ease;
  return {
    x: MAZE_ORIGIN_X + (gx + 0.5) * size,
    y: MAZE_ORIGIN_Y + (gy + 0.5) * size,
    size,
  };
}

function drawLanternGlow(ctx, px, py, radius) {
  const glow = ctx.createRadialGradient(px, py, 8, px, py, radius);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.28)');
  glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
}

export function drawGame(ctx, run, nowMs, audio) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (!run.level) return;
  const maze = run.level.maze;
  const size = mazeCellSize(run);
  const flareOn = run.flareUntilMs > run.elapsedMs;
  // Maze floor and fog.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const rect = cellRect(run, x, y);
      const visited = run.visited.has(cellIndex(x, y, maze.cols));
      const near = Math.abs(x - run.player.x) + Math.abs(y - run.player.y) <= 3;
      ctx.fillStyle = !visited ? '#050d0b' : near || flareOn ? PALETTE.floorLit : PALETTE.floor;
      ctx.fillRect(rect.x, rect.y, rect.size, rect.size);
      if (visited && isThornCell(run, x, y)) {
        drawThorns(ctx, rect);
      }
      if (visited && isEmberCell(run, x, y)) {
        drawEmber(ctx, rect, nowMs);
      }
    }
  }
  // Hedge walls, drawn thick so corridors read instantly.
  ctx.strokeStyle = PALETTE.hedge;
  ctx.lineCap = 'square';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const rect = cellRect(run, x, y);
      const visited = run.visited.has(cellIndex(x, y, maze.cols));
      if (!visited && !flareOn) continue;
      const walls = maze.walls[cellIndex(x, y, maze.cols)];
      ctx.lineWidth = 5;
      ctx.beginPath();
      if (walls & NORTH) { ctx.moveTo(rect.x, rect.y + 2); ctx.lineTo(rect.x + rect.size, rect.y + 2); }
      if (walls & SOUTH) { ctx.moveTo(rect.x, rect.y + rect.size - 2); ctx.lineTo(rect.x + rect.size, rect.y + rect.size - 2); }
      if (walls & WEST) { ctx.moveTo(rect.x + 2, rect.y); ctx.lineTo(rect.x + 2, rect.y + rect.size); }
      if (walls & EAST) { ctx.moveTo(rect.x + rect.size - 2, rect.y); ctx.lineTo(rect.x + rect.size - 2, rect.y + rect.size); }
      ctx.stroke();
      ctx.strokeStyle = PALETTE.hedgeTop;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = PALETTE.hedge;
    }
  }
  // Cracked wall marker.
  const cracked = run.level.cracked;
  if (!cracked.broken && run.visited.has(cellIndex(cracked.x, cracked.y, maze.cols))) {
    const rect = cellRect(run, cracked.x, cracked.y);
    ctx.strokeStyle = PALETTE.cracked;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (cracked.wall === EAST) {
      ctx.moveTo(rect.x + rect.size - 2, rect.y + 8);
      ctx.lineTo(rect.x + rect.size - 8, rect.y + rect.size / 2);
      ctx.lineTo(rect.x + rect.size - 2, rect.y + rect.size - 8);
    } else {
      ctx.moveTo(rect.x + 8, rect.y + rect.size - 2);
      ctx.lineTo(rect.x + rect.size / 2, rect.y + rect.size - 8);
      ctx.lineTo(rect.x + rect.size - 8, rect.y + rect.size - 2);
    }
    ctx.stroke();
    ctx.fillStyle = PALETTE.cracked;
    ctx.font = `bold ${Math.max(11, size / 4)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('CRACK', rect.x + rect.size / 2, rect.y + rect.size / 2 + 4);
  }
  // Exit gate: always marked, glowing gold once every ember is found.
  const exitRect = cellRect(run, run.level.exit.x, run.level.exit.y);
  const open = gateOpen(run);
  const pulse = 0.6 + 0.4 * Math.sin(nowMs / 300);
  ctx.fillStyle = open ? `rgba(255, 215, 0, ${0.35 + 0.3 * pulse})` : 'rgba(138, 122, 58, 0.35)';
  ctx.fillRect(exitRect.x + 3, exitRect.y + 3, exitRect.size - 6, exitRect.size - 6);
  ctx.strokeStyle = open ? PALETTE.gate : PALETTE.gateLocked;
  ctx.lineWidth = 4;
  ctx.strokeRect(exitRect.x + 5, exitRect.y + 5, exitRect.size - 10, exitRect.size - 10);
  ctx.fillStyle = open ? '#fff3b0' : PALETTE.text;
  ctx.font = `bold ${Math.max(13, size / 3)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT ★' : 'EXIT', exitRect.x + exitRect.size / 2, exitRect.y + exitRect.size / 2 + 5);
  // Start marker.
  const startRect = cellRect(run, 0, 0);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `${Math.max(11, size / 4)}px sans-serif`;
  ctx.fillText('START', startRect.x + startRect.size / 2, startRect.y + startRect.size / 2 + 4);
  // The patrolling wisp.
  const wispCell = run.level.wisp.path[run.level.wisp.index];
  if (wispCell) {
    const rect = cellRect(run, wispCell.x, wispCell.y);
    const bob = Math.sin(nowMs / 220) * 3;
    ctx.fillStyle = PALETTE.wisp;
    ctx.beginPath();
    ctx.arc(rect.x + rect.size / 2, rect.y + rect.size / 2 + bob, Math.max(7, size / 4), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(168, 230, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(rect.x + rect.size / 2, rect.y + rect.size / 2 + bob, Math.max(12, size / 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Player: a lantern-keeper with a warm glow.
  const pixel = playerPixel(run);
  drawLanternGlow(ctx, pixel.x, pixel.y, size * 2.2);
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(pixel.x, pixel.y, Math.max(9, size * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a00';
  ctx.beginPath();
  ctx.arc(pixel.x - 4, pixel.y - 2, 2.4, 0, Math.PI * 2);
  ctx.arc(pixel.x + 4, pixel.y - 2, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // Red flash when a wall bump or thorn hits.
  if (run.flash > 0) {
    ctx.fillStyle = `rgba(184, 69, 90, ${run.flash * 0.35})`;
    ctx.fillRect(MAZE_ORIGIN_X, MAZE_ORIGIN_Y, MAZE_AREA_WIDTH, 600);
  }
  drawSidebar(ctx, run, nowMs);
  drawHeader(ctx, run);
  if (run.message && run.messageUntilMs > run.elapsedMs) {
    ctx.fillStyle = '#fff8e0';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(run.message, CANVAS_WIDTH / 2, MAZE_ORIGIN_Y + 600 + 14);
  }
  if (run.screen === 'title') drawTitleOverlay(ctx, run);
  if (run.screen === 'leveldone') drawLevelDoneOverlay(ctx, run);
  if (run.screen === 'victory') drawVictoryOverlay(ctx, run);
  return buttonRects(run, audio);
}

function isThornCell(run, x, y) {
  return run.level.thornCells.some((c) => c.x === x && c.y === y);
}

function isEmberCell(run, x, y) {
  return run.level.emberCells.some((c) => !c.taken && c.x === x && c.y === y);
}

function drawThorns(ctx, rect) {
  ctx.strokeStyle = PALETTE.thorn;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i += 1) {
    const ox = rect.x + 8 + i * ((rect.size - 16) / 3);
    ctx.beginPath();
    ctx.moveTo(ox, rect.y + rect.size - 8);
    ctx.lineTo(ox + 3, rect.y + 10);
    ctx.stroke();
  }
}

function drawEmber(ctx, rect, nowMs) {
  const bob = Math.sin(nowMs / 260) * 2;
  const cx = rect.x + rect.size / 2;
  const cy = rect.y + rect.size / 2 + bob;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 11);
  ctx.lineTo(cx + 8, cy + 2);
  ctx.lineTo(cx, cy + 11);
  ctx.lineTo(cx - 8, cy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeader(ctx, run) {
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('🏮 LANTERN HOLLOW', MAZE_ORIGIN_X, 40);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`Level ${run.levelIndex + 1}/3 · ${run.level.config.name}`, MAZE_ORIGIN_X, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`⏱ ${formatTime(displayTimeMs(run))}`, SIDEBAR_X + 248, 40);
  ctx.fillText(`👣 ${run.steps} steps`, SIDEBAR_X + 248, 66);
}

function drawSidebar(ctx, run, nowMs) {
  const x = SIDEBAR_X;
  const y = MAZE_ORIGIN_Y;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, 248, 600);
  ctx.strokeStyle = '#2c5a44';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, 248, 600);
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('MAP — fills as you go', x + 14, y + 28);
  // Minimap: visited cells only, exit shown once its cell is visited.
  const maze = run.level.maze;
  const mapSize = 220;
  const cell = Math.floor(mapSize / Math.max(maze.cols, maze.rows));
  const mapX = x + 14;
  const mapY = y + 42;
  for (let my = 0; my < maze.rows; my += 1) {
    for (let mx = 0; mx < maze.cols; mx += 1) {
      if (!run.visited.has(cellIndex(mx, my, maze.cols))) continue;
      ctx.fillStyle = '#3f7a4e';
      ctx.fillRect(mapX + mx * cell, mapY + my * cell, cell - 1, cell - 1);
    }
  }
  const exitVisited = run.visited.has(cellIndex(run.level.exit.x, run.level.exit.y, maze.cols));
  if (exitVisited) {
    ctx.fillStyle = PALETTE.gate;
    ctx.fillRect(mapX + run.level.exit.x * cell, mapY + run.level.exit.y * cell, cell - 1, cell - 1);
  }
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(mapX + (run.player.x + 0.5) * cell, mapY + (run.player.y + 0.5) * cell, Math.max(4, cell / 2), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '14px sans-serif';
  ctx.fillText(`Explored: ${exploredPercent(run)}% of the maze`, x + 14, mapY + maze.rows * cell + 24);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('EMBER KEYS', x + 14, mapY + maze.rows * cell + 54);
  for (let i = 0; i < 3; i += 1) {
    const ex = x + 20 + i * 34;
    const ey = mapY + maze.rows * cell + 74;
    ctx.fillStyle = i < run.embers ? PALETTE.ember : '#3a4a42';
    ctx.beginPath();
    ctx.moveTo(ex, ey - 10);
    ctx.lineTo(ex + 8, ey + 2);
    ctx.lineTo(ex, ey + 10);
    ctx.lineTo(ex - 8, ey + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '14px sans-serif';
  ctx.fillText(gateOpen(run) ? 'Gate OPEN — reach the EXIT!' : 'Find 3 ember keys to open the gate.', x + 14, mapY + maze.rows * cell + 108);
  const flareReady = run.elapsedMs >= run.flareCooldownUntilMs;
  ctx.fillText(flareReady ? 'L: lantern flare (reveals all, +5s)' : 'Flare recharging…', x + 14, mapY + maze.rows * cell + 132);
  ctx.fillText('SPACE: break cracked wall (+5s)', x + 14, mapY + maze.rows * cell + 154);
  ctx.fillText('Thorns +8s · Wisp sends you back +10s', x + 14, mapY + maze.rows * cell + 176);
  ctx.fillText('Click a corridor cell to walk there.', x + 14, mapY + maze.rows * cell + 198);
  ctx.fillText(`Maze #${run.level.fingerprint}`, x + 14, y + 572);
}

function overlayPanel(ctx) {
  ctx.fillStyle = 'rgba(5, 13, 11, 0.82)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function drawTitleOverlay(ctx, run) {
  overlayPanel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('🏮 LANTERN HOLLOW', CANVAS_WIDTH / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '22px sans-serif';
  ctx.fillText('A maze game in the dark. Your lantern lights the way.', CANVAS_WIDTH / 2, 252);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('Find 3 ember keys in each maze, dodge thorns and the wisp,', CANVAS_WIDTH / 2, 292);
  ctx.fillText('break one cracked wall, and escape through the golden EXIT gate.', CANVAS_WIDTH / 2, 318);
  ctx.fillText('WASD / arrows to move · mouse click to walk · L flare · SPACE break wall', CANVAS_WIDTH / 2, 352);
  ctx.fillText('Timed and counted: every step and every second counts.', CANVAS_WIDTH / 2, 378);
  ctx.fillStyle = PALETTE.ember;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('▶  CLICK START — or press ENTER  ◀', CANVAS_WIDTH / 2, 440);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px sans-serif';
  ctx.fillText('3 levels · bigger mazes · faster wisp · more thorns', CANVAS_WIDTH / 2, 480);
}

function drawLevelDoneOverlay(ctx, run) {
  overlayPanel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gate;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('★ GATE REACHED! ★', CANVAS_WIDTH / 2, 260);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '22px sans-serif';
  ctx.fillText(`${run.level.config.name} escaped in ${formatTime(displayTimeMs(run))} · ${run.steps} steps · ${run.embers}/3 ember keys`, CANVAS_WIDTH / 2, 310);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`Next: ${['Hedge Row', 'Thorn Hollow', 'Lantern Deep'][run.levelIndex + 1]} — a bigger, darker maze.`, CANVAS_WIDTH / 2, 348);
  ctx.fillStyle = PALETTE.ember;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('▶  CLICK or press ENTER for the next maze  ◀', CANVAS_WIDTH / 2, 410);
}

function drawVictoryOverlay(ctx, run) {
  overlayPanel(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gate;
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('🏮 ALL THREE MAZES ESCAPED! 🏮', CANVAS_WIDTH / 2, 240);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px sans-serif';
  ctx.fillText(`Total time ${formatTime(run.elapsedMs + run.penaltyMs)} · ${run.totalSteps} steps · ${run.totalEmbers}/9 ember keys`, CANVAS_WIDTH / 2, 296);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('The lantern burns bright. The hollow is behind you.', CANVAS_WIDTH / 2, 336);
  ctx.fillStyle = PALETTE.ember;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('▶  CLICK or press R to play again  ◀', CANVAS_WIDTH / 2, 400);
}

// On-canvas buttons, checked by main.js pointer handling.
export function buttonRects(run, audio) {
  const buttons = [];
  if (run.screen === 'title') {
    buttons.push({ id: 'start', x: CANVAS_WIDTH / 2 - 130, y: 500, width: 260, height: 56, label: 'START' });
  }
  if (run.screen === 'leveldone') {
    buttons.push({ id: 'next', x: CANVAS_WIDTH / 2 - 150, y: 450, width: 300, height: 56, label: 'NEXT MAZE' });
  }
  if (run.screen === 'victory') {
    buttons.push({ id: 'again', x: CANVAS_WIDTH / 2 - 130, y: 440, width: 260, height: 56, label: 'PLAY AGAIN' });
  }
  if (run.screen === 'playing') {
    buttons.push({ id: 'flare', x: SIDEBAR_X + 14, y: 640, width: 110, height: 34, label: 'FLARE (L)' });
    buttons.push({ id: 'sound', x: SIDEBAR_X + 132, y: 640, width: 102, height: 34, label: audio && audio.muted ? 'SOUND OFF' : 'SOUND ON' });
  }
  return buttons;
}

export function drawButtons(ctx, buttons) {
  for (const button of buttons) {
    ctx.fillStyle = '#2c5a44';
    ctx.fillRect(button.x, button.y, button.width, button.height);
    ctx.strokeStyle = PALETTE.hedgeTop;
    ctx.lineWidth = 2;
    ctx.strokeRect(button.x, button.y, button.width, button.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.width / 2, button.y + button.height / 2 + 6);
  }
}

export function findButton(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) ?? null;
}
