// Maze generation for Lantern Hollow: a recursive-backtracker carve over a
// grid, with wall bitmasks, a breadth-first solver, dead-end finder (where
// the ember keys hide) and a fingerprint of the finished walls.
import { mulberry32, shuffleInPlace, hashString } from './rng.js';

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

const DIRECTIONS = [
  { dx: 0, dy: -1, wall: NORTH, opposite: SOUTH },
  { dx: 1, dy: 0, wall: EAST, opposite: WEST },
  { dx: 0, dy: 1, wall: SOUTH, opposite: NORTH },
  { dx: -1, dy: 0, wall: WEST, opposite: EAST },
];

export function cellIndex(x, y, cols) {
  return y * cols + x;
}

export function generateMaze(cols, rows, seed) {
  const rand = mulberry32(seed);
  const walls = new Uint8Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = shuffleInPlace(DIRECTIONS.slice(), rand).filter((dir) => {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      return nx >= 0 && nx < cols && ny >= 0 && ny < rows && !seen[cellIndex(nx, ny, cols)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[0];
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    walls[cellIndex(current.x, current.y, cols)] &= ~dir.wall;
    walls[cellIndex(nx, ny, cols)] &= ~dir.opposite;
    seen[cellIndex(nx, ny, cols)] = 1;
    stack.push({ x: nx, y: ny });
  }
  return { cols, rows, walls, seed };
}

export function neighboursOf(maze, x, y) {
  const out = [];
  for (const dir of DIRECTIONS) {
    if (maze.walls[cellIndex(x, y, maze.cols)] & dir.wall) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx >= 0 && nx < maze.cols && ny >= 0 && ny < maze.rows) out.push({ x: nx, y: ny });
  }
  return out;
}

// Breadth-first shortest path from start to goal through open passages.
export function solveMaze(maze, start, goal) {
  const prev = new Map();
  const queue = [start];
  const startKey = `${start.x},${start.y}`;
  prev.set(startKey, null);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) break;
    for (const next of neighboursOf(maze, current.x, current.y)) {
      const key = `${next.x},${next.y}`;
      if (!prev.has(key)) {
        prev.set(key, current);
        queue.push(next);
      }
    }
  }
  const path = [];
  let cursor = goal;
  while (cursor) {
    path.unshift(cursor);
    cursor = prev.get(`${cursor.x},${cursor.y}`) ?? null;
  }
  return path;
}

// Cells with exactly one open passage, far from the start: ember-key homes.
export function findDeadEnds(maze, start, count) {
  const scored = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (x === start.x && y === start.y) continue;
      if (neighboursOf(maze, x, y).length !== 1) continue;
      const distance = solveMaze(maze, start, { x, y }).length;
      scored.push({ x, y, distance });
    }
  }
  scored.sort((a, b) => b.distance - a.distance);
  return scored.slice(0, count);
}

export function mazeFingerprint(maze) {
  return hashString(`${maze.cols}x${maze.rows}:${maze.seed}:${Array.from(maze.walls).join(',')}`);
}
