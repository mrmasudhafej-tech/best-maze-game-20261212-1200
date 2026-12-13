// Run state for Lantern Hollow: level setup, movement, ember keys, the exit
// gate, thorns, the patrolling wisp, the lantern flare, scoring and the
// staged states used for screenshots. Rendering lives in render.js.
import { generateMaze, solveMaze, findDeadEnds, neighboursOf, mazeFingerprint, cellIndex, NORTH, EAST, SOUTH, WEST } from './mazeGenerator.js';
import { mulberry32 } from './rng.js';

export const LEVEL_CONFIGS = [
  { name: 'Hedge Row', cols: 11, rows: 9, seed: 20261213, thorns: 3, wispSpeed: 0.45 },
  { name: 'Thorn Hollow', cols: 15, rows: 11, seed: 20261214, thorns: 6, wispSpeed: 0.6 },
  { name: 'Lantern Deep', cols: 19, rows: 13, seed: 20261215, thorns: 9, wispSpeed: 0.8 },
];

const EMBERS_PER_LEVEL = 3;
const LANTERN_RADIUS = 3;

function directionBetween(from, to) {
  if (to.x === from.x && to.y === from.y - 1) return NORTH;
  if (to.x === from.x + 1 && to.y === from.y) return EAST;
  if (to.x === from.x && to.y === from.y + 1) return SOUTH;
  return WEST;
}

export function createRun() {
  return {
    screen: 'title',
    levelIndex: 0,
    level: null,
    player: { x: 0, y: 0 },
    fromCell: { x: 0, y: 0 },
    moveProgress: 1,
    moveTarget: null,
    queuedPath: [],
    steps: 0,
    totalSteps: 0,
    elapsedMs: 0,
    levelElapsedMs: 0,
    embers: 0,
    totalEmbers: 0,
    visited: new Set(),
    flareUntilMs: 0,
    flareCooldownUntilMs: 0,
    penaltyMs: 0,
    message: '',
    messageUntilMs: 0,
    flash: 0,
    breaksLeft: 1,
    levelStartSteps: 0,
    finished: false,
  };
}

export function setupLevel(run, levelIndex) {
  const config = LEVEL_CONFIGS[levelIndex];
  const maze = generateMaze(config.cols, config.rows, config.seed);
  const start = { x: 0, y: 0 };
  const exit = { x: config.cols - 1, y: config.rows - 1 };
  const solution = solveMaze(maze, start, exit);
  const deadEnds = findDeadEnds(maze, start, EMBERS_PER_LEVEL);
  const emberCells = deadEnds.map((cell) => ({ ...cell, taken: false }));
  // One cracked wall: a wall between two cells near the middle of the maze,
  // breakable once per level to open a shortcut.
  const rand = mulberry32(config.seed + 77);
  const cracked = pickCrackedWall(maze, solution, rand);
  // Thorn patches on corridor cells off the solution path.
  const thornCells = pickThornCells(maze, solution, emberCells, exit, config.thorns, rand);
  // The wisp guards the first ember key, patrolling the corridor between
  // that dead end and the maze's heart — a timed threat near a key, never
  // a blockade across the whole solution route.
  const guardPath = solveMaze(maze, emberCells[0], start).slice(0, 8);
  const patrol = guardPath.length > 1 ? guardPath : solution.slice(1, 4);
  run.level = {
    config, maze, start, exit, solution, emberCells, cracked, thornCells,
    wisp: { path: patrol.length > 1 ? patrol : solution.slice(1, 4), index: 0, progress: 0, forward: true },
    fingerprint: mazeFingerprint(maze),
  };
  run.player = { ...start };
  run.fromCell = { ...start };
  run.moveProgress = 1;
  run.moveTarget = null;
  run.queuedPath = [];
  run.levelElapsedMs = 0;
  run.levelStartSteps = run.steps;
  run.embers = 0;
  run.visited = new Set([cellIndex(0, 0, config.cols)]);
  run.flareUntilMs = 0;
  run.flareCooldownUntilMs = 0;
  run.breaksLeft = 1;
  run.message = '';
  markVisible(run);
}

function pickCrackedWall(maze, solution, rand) {
  const middle = solution[Math.floor(solution.length / 2)];
  const options = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (x === middle.x && y === middle.y) continue;
      for (const dir of [{ dx: 1, dy: 0, wall: EAST }, { dx: 0, dy: 1, wall: SOUTH }]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (nx >= maze.cols || ny >= maze.rows) continue;
        if (maze.walls[cellIndex(x, y, maze.cols)] & dir.wall) {
          options.push({ x, y, nx, ny, wall: dir.wall, broken: false });
        }
      }
    }
  }
  return options[Math.floor(rand() * options.length)];
}

function pickThornCells(maze, solution, emberCells, exit, count, rand) {
  const solutionKeys = new Set(solution.map((c) => `${c.x},${c.y}`));
  const emberKeys = new Set(emberCells.map((c) => `${c.x},${c.y}`));
  const candidates = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const key = `${x},${y}`;
      if (solutionKeys.has(key) || emberKeys.has(key)) continue;
      if (x === 0 && y === 0) continue;
      if (x === exit.x && y === exit.y) continue;
      if (neighboursOf(maze, x, y).length >= 2) candidates.push({ x, y });
    }
  }
  const picked = [];
  while (candidates.length > 0 && picked.length < count) {
    const i = Math.floor(rand() * candidates.length);
    picked.push(candidates.splice(i, 1)[0]);
  }
  return picked;
}

export function isThornCell(run, x, y) {
  return run.level.thornCells.some((c) => c.x === x && c.y === y);
}

export function isEmberCell(run, x, y) {
  return run.level.emberCells.some((c) => !c.taken && c.x === x && c.y === y);
}

export function canStep(run, from, to) {
  const maze = run.level.maze;
  if (to.x < 0 || to.x >= maze.cols || to.y < 0 || to.y >= maze.rows) return false;
  const wall = directionBetween(from, to);
  if (maze.walls[cellIndex(from.x, from.y, maze.cols)] & wall) {
    const cracked = run.level.cracked;
    if (!cracked.broken && run.breaksLeft > 0) return false;
    return false;
  }
  return true;
}

export function markVisible(run) {
  const maze = run.level.maze;
  const radius = run.flareUntilMs > run.elapsedMs ? 99 : LANTERN_RADIUS;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (Math.abs(x - run.player.x) + Math.abs(y - run.player.y) <= radius) {
        run.visited.add(cellIndex(x, y, maze.cols));
      }
    }
  }
}

export function exploredPercent(run) {
  const total = run.level.maze.cols * run.level.maze.rows;
  return Math.round((run.visited.size / total) * 100);
}

export function gateOpen(run) {
  return run.embers >= EMBERS_PER_LEVEL;
}

export function tryStep(run, direction, audio) {
  if (run.screen !== 'playing' || run.moveTarget) return false;
  const target = { x: run.player.x + direction.dx, y: run.player.y + direction.dy };
  if (!canStep(run, run.player, target)) {
    run.flash = 0.35;
    return false;
  }
  startMove(run, target, audio);
  return true;
}

function startMove(run, target, audio) {
  run.fromCell = { ...run.player };
  run.moveTarget = target;
  run.moveProgress = 0;
  if (audio) audio.playStep();
}

export function queueClickPath(run, targetCell) {
  if (run.screen !== 'playing') return;
  const path = solveMaze(run.level.maze, run.player, targetCell);
  if (path.length < 2) return;
  run.queuedPath = path.slice(1);
}

export function breakCrackedWall(run, audio) {
  if (run.screen !== 'playing' || run.breaksLeft <= 0) return false;
  const cracked = run.level.cracked;
  if (cracked.broken) return false;
  const adjacent = (run.player.x === cracked.x && run.player.y === cracked.y)
    || (run.player.x === cracked.nx && run.player.y === cracked.ny);
  if (!adjacent) {
    run.message = 'Stand beside the cracked wall and press SPACE to break it.';
    run.messageUntilMs = run.elapsedMs + 2500;
    return false;
  }
  const maze = run.level.maze;
  const opposite = cracked.wall === EAST ? WEST : NORTH;
  maze.walls[cellIndex(cracked.x, cracked.y, maze.cols)] &= ~cracked.wall;
  maze.walls[cellIndex(cracked.nx, cracked.ny, maze.cols)] &= ~opposite;
  cracked.broken = true;
  run.breaksLeft = 0;
  run.penaltyMs += 5000;
  run.message = 'Cracked wall broken! Shortcut open (+5s).';
  run.messageUntilMs = run.elapsedMs + 2500;
  if (audio) audio.playGate();
  return true;
}

export function useFlare(run, audio) {
  if (run.screen !== 'playing') return false;
  if (run.elapsedMs < run.flareCooldownUntilMs) return false;
  run.flareUntilMs = run.elapsedMs + 3000;
  run.flareCooldownUntilMs = run.elapsedMs + 20000;
  run.penaltyMs += 5000;
  run.message = 'Lantern flare! The whole maze shows for 3s (+5s).';
  run.messageUntilMs = run.elapsedMs + 2500;
  markVisible(run);
  if (audio) audio.playFlare();
  return true;
}

function arriveAtCell(run, audio) {
  run.player = { ...run.moveTarget };
  run.moveTarget = null;
  run.moveProgress = 1;
  run.steps += 1;
  run.totalSteps += 1;
  run.visited.add(cellIndex(run.player.x, run.player.y, run.level.maze.cols));
  markVisible(run);
  const wispCell = run.level.wisp.path[run.level.wisp.index];
  if (wispCell && wispCell.x === run.player.x && wispCell.y === run.player.y) {
    run.player = { ...run.level.start };
    run.fromCell = { ...run.player };
    run.queuedPath = [];
    run.penaltyMs += 10000;
    run.message = 'The wisp caught you! Back to the start (+10s).';
    run.messageUntilMs = run.elapsedMs + 2500;
    markVisible(run);
    if (audio) audio.playWisp();
    return;
  }
  const ember = run.level.emberCells.find((c) => !c.taken && c.x === run.player.x && c.y === run.player.y);
  if (ember) {
    ember.taken = true;
    run.embers += 1;
    run.totalEmbers += 1;
    run.message = `Ember key ${run.embers} of ${EMBERS_PER_LEVEL}! The exit gate stirs.`;
    run.messageUntilMs = run.elapsedMs + 2500;
    if (audio) audio.playEmber();
  }
  if (isThornCell(run, run.player.x, run.player.y)) {
    run.penaltyMs += 8000;
    run.flash = 0.5;
    run.message = 'Thorns! A wrong turn costs +8s.';
    run.messageUntilMs = run.elapsedMs + 2500;
    if (audio) audio.playThorn();
  }
  const exit = run.level.exit;
  if (run.player.x === exit.x && run.player.y === exit.y) {
    if (gateOpen(run)) {
      finishLevel(run, audio);
    } else {
      run.message = `The gate is locked. Find ${EMBERS_PER_LEVEL - run.embers} more ember key(s) first.`;
      run.messageUntilMs = run.elapsedMs + 2500;
    }
  }
}

function finishLevel(run, audio) {
  if (run.levelIndex >= LEVEL_CONFIGS.length - 1) {
    run.screen = 'victory';
    run.finished = true;
    if (audio) audio.playWin();
  } else {
    run.screen = 'leveldone';
    if (audio) audio.playGate();
  }
}

export function advanceLevel(run) {
  run.levelIndex += 1;
  setupLevel(run, run.levelIndex);
  run.screen = 'playing';
}

export function updateRun(run, deltaMs, audio) {
  if (run.screen !== 'playing') return;
  run.elapsedMs += deltaMs;
  run.levelElapsedMs += deltaMs;
  if (run.flash > 0) run.flash = Math.max(0, run.flash - deltaMs / 1000);
  // Smooth movement between cells.
  if (run.moveTarget) {
    run.moveProgress += deltaMs / 180;
    if (run.moveProgress >= 1) {
      arriveAtCell(run, audio);
      if (run.queuedPath.length > 0 && run.screen === 'playing') {
        const next = run.queuedPath.shift();
        if (canStep(run, run.player, next)) startMove(run, next, audio);
        else run.queuedPath = [];
      }
    }
  } else if (run.queuedPath.length > 0) {
    const next = run.queuedPath.shift();
    if (canStep(run, run.player, next)) startMove(run, next, audio);
    else run.queuedPath = [];
  }
  // The wisp patrols; it only catches a lantern-keeper who steps onto its
  // own cell (checked on arrival). A wisp drifting onto a waiting player
  // passes through harmlessly, so waiting out its patrol is always safe.
  const wisp = run.level.wisp;
  if (wisp.path.length > 1) {
    wisp.progress += (deltaMs / 1000) * run.level.config.wispSpeed;
    while (wisp.progress >= 1) {
      wisp.progress -= 1;
      wisp.index += wisp.forward ? 1 : -1;
      if (wisp.index >= wisp.path.length - 1) wisp.forward = false;
      if (wisp.index <= 0) wisp.forward = true;
    }
  }
}

export function displayTimeMs(run) {
  return run.levelElapsedMs + run.penaltyMs;
}

export function totalDisplayTimeMs(run) {
  return run.elapsedMs + run.penaltyMs;
}

export function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// Deterministic staged states for screenshots: real solver paths and real
// visited cells, with fixed clocks, so two renders of one stage match.
export function stageForScreenshot(run, stage) {
  setupLevel(run, 0);
  run.screen = 'playing';
  const solution = run.level.solution;
  if (stage === 'cover') {
    run.screen = 'title';
    for (const cell of solution) run.visited.add(cellIndex(cell.x, cell.y, run.level.maze.cols));
    return;
  }
  if (stage === 'play') {
    const stopAt = Math.floor(solution.length * 0.45);
    run.player = { ...solution[stopAt] };
    run.fromCell = { ...run.player };
    for (let i = 0; i <= stopAt; i += 1) {
      run.visited.add(cellIndex(solution[i].x, solution[i].y, run.level.maze.cols));
    }
    run.level.emberCells[0].taken = true;
    run.level.emberCells[1].taken = true;
    run.embers = 2;
    run.steps = 38;
    run.totalSteps = 38;
    run.levelElapsedMs = 47000;
    run.elapsedMs = 47000;
    markVisible(run);
    return;
  }
  if (stage === 'gate') {
    const beforeExit = solution[solution.length - 2];
    run.player = { ...beforeExit };
    run.fromCell = { ...run.player };
    for (const cell of solution) {
      run.visited.add(cellIndex(cell.x, cell.y, run.level.maze.cols));
      for (const neighbour of [{ x: cell.x + 1, y: cell.y }, { x: cell.x - 1, y: cell.y }, { x: cell.x, y: cell.y + 1 }, { x: cell.x, y: cell.y - 1 }]) {
        if (neighbour.x >= 0 && neighbour.x < run.level.maze.cols && neighbour.y >= 0 && neighbour.y < run.level.maze.rows) {
          run.visited.add(cellIndex(neighbour.x, neighbour.y, run.level.maze.cols));
        }
      }
    }
    for (const ember of run.level.emberCells) ember.taken = true;
    run.embers = 3;
    run.steps = 64;
    run.totalSteps = 64;
    run.levelElapsedMs = 72000;
    run.elapsedMs = 72000;
    run.message = 'All ember keys found! The golden gate is open.';
    run.messageUntilMs = run.elapsedMs + 60000;
    markVisible(run);
    return;
  }
  if (stage === 'win') {
    run.screen = 'victory';
    run.finished = true;
    run.totalEmbers = 9;
    run.totalSteps = 142;
    run.steps = 142;
    run.elapsedMs = 198000;
    run.levelElapsedMs = 198000;
    for (let y = 0; y < run.level.maze.rows; y += 1) {
      for (let x = 0; x < run.level.maze.cols; x += 1) {
        run.visited.add(cellIndex(x, y, run.level.maze.cols));
      }
    }
  }
}
