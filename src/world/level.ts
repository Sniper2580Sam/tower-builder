export interface Rect { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

export interface Level {
  name: string;
  width: number;
  height: number;
  spawns: Point[];
  walls: Rect[];
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
