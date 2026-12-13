// Boot and game loop for Lantern Hollow: wires input, audio, state and
// rendering together, runs the frame loop, handles canvas clicks (buttons,
// click-to-walk), the ?shot= staged states for screenshots, and the status
// line used to verify a run deterministically.
import { LanternAudio } from './audio.js';
import { InputHandler } from './input.js';
import {
  createRun, setupLevel, tryStep, queueClickPath, breakCrackedWall, useFlare,
  advanceLevel, updateRun, stageForScreenshot,
} from './gameState.js';
import { drawGame, drawButtons, findButton, cellRect, mazeCellSize, MAZE_ORIGIN_X, MAZE_ORIGIN_Y, CANVAS_WIDTH, CANVAS_HEIGHT } from './render.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status-line');
const audio = new LanternAudio();
const run = createRun();
let lastButtons = [];
let lastFrameMs = 0;
let repeatAccumulatorMs = 0;

function refreshStatus() {
  if (!run.level) return;
  statusLine.textContent = `Lantern Hollow · screen=${run.screen} · level=${run.levelIndex + 1} · maze=${run.level.fingerprint} · explored=${run.visited.size}/${run.level.maze.cols * run.level.maze.rows} · steps=${run.steps} · embers=${run.embers} · time=${Math.floor(run.elapsedMs / 1000)}s`;
  window.__lanternHollow = { run, fingerprint: run.level.fingerprint };
}

function startRun() {
  const fresh = createRun();
  Object.assign(run, fresh);
  setupLevel(run, 0);
  run.screen = 'playing';
  audio.unlock();
  refreshStatus();
}

function confirmAction() {
  audio.unlock();
  if (run.screen === 'title') startRun();
  else if (run.screen === 'leveldone') advanceLevel(run);
  else if (run.screen === 'victory') startRun();
  refreshStatus();
}

function handlePointer(x, y) {
  audio.unlock();
  const button = findButton(lastButtons, x, y);
  if (button) {
    if (button.id === 'start' || button.id === 'again') startRun();
    else if (button.id === 'next') advanceLevel(run);
    else if (button.id === 'flare') useFlare(run, audio);
    else if (button.id === 'sound') audio.toggleMute();
    refreshStatus();
    return;
  }
  if (run.screen !== 'playing') {
    confirmAction();
    return;
  }
  // Click a maze cell: step to it if adjacent, else walk a solved path.
  const size = mazeCellSize(run);
  const gx = Math.floor((x - MAZE_ORIGIN_X) / size);
  const gy = Math.floor((y - MAZE_ORIGIN_Y) / size);
  const maze = run.level.maze;
  if (gx < 0 || gx >= maze.cols || gy < 0 || gy >= maze.rows) return;
  if (Math.abs(gx - run.player.x) + Math.abs(gy - run.player.y) === 1) {
    tryStep(run, { dx: gx - run.player.x, dy: gy - run.player.y }, audio);
  } else {
    queueClickPath(run, { x: gx, y: gy });
  }
  refreshStatus();
}

const input = new InputHandler(canvas, {
  onStep: (direction) => {
    if (run.screen === 'playing') {
      audio.unlock();
      tryStep(run, direction, audio);
      refreshStatus();
    }
  },
  onBreakWall: () => { breakCrackedWall(run, audio); refreshStatus(); },
  onFlare: () => { useFlare(run, audio); refreshStatus(); },
  onMute: () => { audio.toggleMute(); refreshStatus(); },
  onConfirm: () => { confirmAction(); },
  onRestart: () => { if (run.screen === 'victory' || run.screen === 'playing') startRun(); },
  onPointer: handlePointer,
});

function frame(nowMs) {
  const deltaMs = lastFrameMs === 0 ? 16 : Math.min(100, nowMs - lastFrameMs);
  lastFrameMs = nowMs;
  if (run.screen === 'playing') {
    repeatAccumulatorMs += deltaMs;
    if (repeatAccumulatorMs >= 190) {
      repeatAccumulatorMs = 0;
      input.repeatHeld();
    }
    updateRun(run, deltaMs, audio);
  }
  lastButtons = drawGame(ctx, run, nowMs, audio);
  drawButtons(ctx, lastButtons);
  refreshStatus();
  requestAnimationFrame(frame);
}

// Staged screenshot states: ?shot=cover|play|gate|win renders a real,
// solver-derived state of the game with a fixed clock.
const shotParam = new URLSearchParams(window.location.search).get('shot');
setupLevel(run, 0);
if (shotParam && ['cover', 'play', 'gate', 'win'].includes(shotParam)) {
  stageForScreenshot(run, shotParam);
} else {
  run.screen = 'title';
}
refreshStatus();
requestAnimationFrame(frame);
