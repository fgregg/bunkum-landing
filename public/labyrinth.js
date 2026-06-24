// ---------------------------------------------------------------------------
// Generative unicursal "dead-end" labyrinth — shared generator.
//
// Builds an open Hamiltonian path: a single corridor that visits every cell of a
// fine grid exactly once and has two ends. Then draws the WALLS around it. The
// entrance is steered to the bottom edge and the dead-end goal to the center, so
// it reads like a classic labyrinth — one way in, winding to a goal in the
// middle, no way out.
//
// Used in two places (hence a shared ES module):
//   - the landing page footer mark (browser, stroke = currentColor)
//   - the /favicon.svg Pages Function (Worker, an explicit stroke colour)
// ---------------------------------------------------------------------------

const VIEWBOX = 100;
const MARGIN = 8; // inset from the viewBox edges

const randomInt = (n) => Math.floor(Math.random() * n);

// The fine grid the corridor runs on, plus a few coordinate helpers.
export const makeGrid = (coarseSize) => {
  const width = coarseSize * 2;
  const height = coarseSize * 2;
  return {
    width,
    height,
    cellCount: width * height,
    cellId: (x, y) => y * width + x,
    cellX: (id) => id % width,
    cellY: (id) => Math.floor(id / width),
    neighbors: (id) => {
      const x = id % width;
      const y = Math.floor(id / width);
      const result = [];
      if (x > 0) result.push(id - 1);
      if (x < width - 1) result.push(id + 1);
      if (y > 0) result.push(id - width);
      if (y < height - 1) result.push(id + width);
      return result;
    },
  };
};

// Build the open Hamiltonian path, then steer its two ends into place.
export const generatePath = (grid) => {
  // Start from a boustrophedon (snake) path that already covers every cell.
  const path = [];
  for (let y = grid.height - 1; y >= 0; y--) {
    const row = [];
    for (let x = 0; x < grid.width; x++) row.push(grid.cellId(x, y));
    if ((grid.height - 1 - y) % 2 === 1) row.reverse();
    path.push(...row);
  }

  // indexInPath[cellId] = position of that cell along the path.
  const indexInPath = new Array(grid.cellCount);
  path.forEach((cell, i) => {
    indexInPath[cell] = i;
  });

  const reverseSegment = (lo, hi) => {
    while (lo < hi) {
      [path[lo], path[hi]] = [path[hi], path[lo]];
      indexInPath[path[lo]] = lo;
      indexInPath[path[hi]] = hi;
      lo++;
      hi--;
    }
  };

  // A "backbite" move: from one end, hop to a random grid-neighbor and reverse
  // the path segment between them. Keeps the path a single Hamiltonian path
  // while walking that endpoint to a new cell. Biting the tail leaves the head
  // fixed, and vice versa.
  const randomNeighbor = (cellId) => {
    const options = grid.neighbors(cellId);
    return options[randomInt(options.length)];
  };
  const backbiteTail = () => {
    const last = path.length - 1;
    const at = indexInPath[randomNeighbor(path[last])];
    if (at < last - 1) reverseSegment(at + 1, last);
  };
  const backbiteHead = () => {
    const at = indexInPath[randomNeighbor(path[0])];
    if (at > 1) reverseSegment(0, at - 1);
  };

  // 1. Mix thoroughly into a random Hamiltonian path.
  for (let k = 0; k < grid.cellCount * 40; k++) {
    backbiteTail();
    backbiteHead();
  }

  // 2. Walk the tail onto the bottom edge — this becomes the entrance.
  const onBottomEdge = (cellId) => grid.cellY(cellId) === grid.height - 1;
  for (let t = 0; t < 8000 && !onBottomEdge(path.at(-1)); t++) backbiteTail();

  // 3. Walk the head toward the center — this becomes the dead-end goal.
  const centerX = (grid.width - 1) / 2;
  const centerY = (grid.height - 1) / 2;
  const distanceToCenter = (cellId) =>
    Math.hypot(grid.cellX(cellId) - centerX, grid.cellY(cellId) - centerY);
  for (let h = 0; h < 12000 && distanceToCenter(path[0]) > 1.3; h++) backbiteHead();

  return { path, entrance: path.at(-1) };
};

// Draw the walls around the corridor and return an <svg> string.
export const renderSVG = (grid, { path, entrance }, { weight = 6.4, color = "currentColor" } = {}) => {
  // Two cells share an *open* edge when they're adjacent along the path.
  const openTo = new Map();
  const linkOpen = (a, b) => {
    if (!openTo.has(a)) openTo.set(a, new Set());
    openTo.get(a).add(b);
  };
  path.forEach((cell, i) => {
    if (i > 0) linkOpen(cell, path[i - 1]);
    if (i < path.length - 1) linkOpen(cell, path[i + 1]);
  });
  const isOpen = (a, b) => openTo.get(a)?.has(b) ?? false;

  const unit = (VIEWBOX - 2 * MARGIN) / Math.max(grid.width, grid.height);
  const originX = (VIEWBOX - unit * grid.width) / 2;
  const originY = (VIEWBOX - unit * grid.height) / 2;

  // A wall segment runs along lattice lines (corners between cells).
  const walls = [];
  const wall = (gx0, gy0, gx1, gy1) => {
    const x0 = (originX + gx0 * unit).toFixed(2);
    const y0 = (originY + gy0 * unit).toFixed(2);
    const x1 = (originX + gx1 * unit).toFixed(2);
    const y1 = (originY + gy1 * unit).toFixed(2);
    walls.push(`M ${x0} ${y0} L ${x1} ${y1}`);
  };

  // Interior walls: every shared edge the corridor does NOT cross.
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const here = grid.cellId(x, y);
      if (x < grid.width - 1 && !isOpen(here, grid.cellId(x + 1, y))) wall(x + 1, y, x + 1, y + 1);
      if (y < grid.height - 1 && !isOpen(here, grid.cellId(x, y + 1))) wall(x, y + 1, x + 1, y + 1);
    }
  }

  // Outer border, leaving a one-cell gap at the entrance on the bottom edge.
  const entranceColumn = grid.cellX(entrance);
  for (let bx = 0; bx < grid.width; bx++) {
    wall(bx, 0, bx + 1, 0); // top
    if (bx !== entranceColumn) wall(bx, grid.height, bx + 1, grid.height); // bottom (gap)
  }
  for (let by = 0; by < grid.height; by++) {
    wall(0, by, 0, by + 1); // left
    wall(grid.width, by, grid.width, by + 1); // right
  }

  return (
    `<svg viewBox="0 0 ${VIEWBOX} ${VIEWBOX}" width="100%" height="100%" ` +
    `xmlns="http://www.w3.org/2000/svg" role="img" aria-label="generative unicursal labyrinth">` +
    `<path d="${walls.join(" ")}" fill="none" stroke="${color}" ` +
    `stroke-width="${weight}" stroke-linecap="square" stroke-linejoin="miter"/></svg>`
  );
};

// Convenience: generate a fresh labyrinth and return its SVG string.
export const labyrinthSVG = ({ coarse = 3, weight = 6.4, color = "currentColor" } = {}) => {
  const grid = makeGrid(coarse);
  return renderSVG(grid, generatePath(grid), { weight, color });
};
