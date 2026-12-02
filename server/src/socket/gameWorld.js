export const WORLD = Object.freeze({ width: 2200, height: 1500 });
export const PLAYER_RADIUS = 18;
export const ROUND_SECONDS = 180;
export const SCORE_LIMIT = Object.freeze({ ffa: 20, tdm: 30 });

export const SPAWNS = Object.freeze([
  { x: 150, y: 145 }, { x: 1100, y: 115 }, { x: 2050, y: 160 },
  { x: 180, y: 750 }, { x: 1100, y: 750 }, { x: 2030, y: 770 },
  { x: 165, y: 1370 }, { x: 1080, y: 1360 }, { x: 2050, y: 1350 },
]);

export const OBSTACLES = Object.freeze([
  { x: 350, y: 205, width: 210, height: 66 }, { x: 785, y: 110, width: 88, height: 265 },
  { x: 1110, y: 185, width: 260, height: 72 }, { x: 1690, y: 140, width: 95, height: 255 },
  { x: 1840, y: 345, width: 215, height: 66 }, { x: 190, y: 510, width: 90, height: 270 },
  { x: 475, y: 550, width: 245, height: 68 }, { x: 905, y: 450, width: 96, height: 250 },
  { x: 1260, y: 480, width: 235, height: 74 }, { x: 1580, y: 545, width: 88, height: 245 },
  { x: 1930, y: 690, width: 205, height: 65 }, { x: 330, y: 920, width: 210, height: 72 },
  { x: 710, y: 850, width: 92, height: 250 }, { x: 1020, y: 920, width: 250, height: 65 },
  { x: 1370, y: 840, width: 94, height: 265 }, { x: 1660, y: 975, width: 220, height: 70 },
  { x: 140, y: 1220, width: 250, height: 65 }, { x: 510, y: 1270, width: 92, height: 175 },
  { x: 860, y: 1190, width: 250, height: 72 }, { x: 1260, y: 1215, width: 100, height: 180 },
  { x: 1580, y: 1240, width: 245, height: 70 }, { x: 1950, y: 1190, width: 100, height: 190 },
  { x: 945, y: 1130, width: 250, height: 58 },
]);

export function circleHitsRect(x, y, radius, rect) {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
  return (x - nearestX) ** 2 + (y - nearestY) ** 2 < radius ** 2;
}

export function movePlayer(player, dx, dy) {
  const nextX = Math.max(PLAYER_RADIUS, Math.min(WORLD.width - PLAYER_RADIUS, player.x + dx));
  if (!OBSTACLES.some((obstacle) => circleHitsRect(nextX, player.y, PLAYER_RADIUS, obstacle))) {
    player.x = nextX;
  }
  const nextY = Math.max(PLAYER_RADIUS, Math.min(WORLD.height - PLAYER_RADIUS, player.y + dy));
  if (!OBSTACLES.some((obstacle) => circleHitsRect(player.x, nextY, PLAYER_RADIUS, obstacle))) {
    player.y = nextY;
  }
}

export function segmentHitsCircle(x1, y1, x2, y2, cx, cy, radius) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lengthSquared));
  return (cx - x1 - t * dx) ** 2 + (cy - y1 - t * dy) ** 2 <= radius ** 2;
}

export function segmentHitsRect(x1, y1, x2, y2, rect) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let low = 0;
  let high = 1;
  for (const [direction, distance] of [
    [-dx, x1 - rect.x], [dx, rect.x + rect.width - x1],
    [-dy, y1 - rect.y], [dy, rect.y + rect.height - y1],
  ]) {
    if (direction === 0) {
      if (distance < 0) return false;
      continue;
    }
    const ratio = distance / direction;
    if (direction < 0) low = Math.max(low, ratio);
    else high = Math.min(high, ratio);
    if (low > high) return false;
  }
  return true;
}
