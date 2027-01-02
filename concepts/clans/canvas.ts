// Just enough of a canvas to paint the patterns in src/render/people/parts.ts (mail, cloth, wood, fur) without a browser.
type Dots = Uint8ClampedArray;
const colour = (code: string): [number, number, number] => {
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(code);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = code.length === 4 ? [...code.slice(1)].map((c) => c + c).join('') : code.slice(1);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
};

export function smallCanvas(): unknown {
  let dots: Dots | undefined;
  let path: [number, number][][] = [];
  const canvas = { width: 0, height: 0, style: {}, addEventListener() {}, get dots(): Dots { return (dots ??= new Uint8ClampedArray(canvas.width * canvas.height * 4)); }, getContext: () => pen };
  const pen = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      const c = colour(pen.fillStyle);
      for (let j = Math.max(0, Math.round(y)); j < Math.min(canvas.height, Math.round(y + h)); j++) for (let i = Math.max(0, Math.round(x)); i < Math.min(canvas.width, Math.round(x + w)); i++) canvas.dots.set([...c, 255], (j * canvas.width + i) * 4);
    },
    beginPath() { path = []; },
    moveTo(x: number, y: number) { path.push([[x, y]]); },
    lineTo(x: number, y: number) { path.at(-1)!.push([x, y]); },
    arc(x: number, y: number, r: number, from: number, to: number) { path.push(Array.from({ length: 13 }, (_, i) => { const a = from + ((to - from) * i) / 12; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; })); },
    stroke() {
      const c = colour(pen.strokeStyle);
      const half = pen.lineWidth / 2;
      for (const line of path) for (let k = 1; k < line.length; k++) {
        const [[ax, ay], [bx, by]] = [line[k - 1]!, line[k]!];
        const long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        for (let j = Math.max(0, Math.floor(Math.min(ay, by) - half)); j < Math.min(canvas.height, Math.max(ay, by) + half); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - half)); i < Math.min(canvas.width, Math.max(ax, bx) + half); i++) {
          const t = Math.min(1, Math.max(0, ((i + 0.5 - ax) * (bx - ax) + (j + 0.5 - ay) * (by - ay)) / long));
          const cover = Math.min(1, Math.max(0, half + 0.5 - Math.hypot(i + 0.5 - ax - (bx - ax) * t, j + 0.5 - ay - (by - ay) * t)));
          if (cover <= 0) continue;
          const at = (j * canvas.width + i) * 4;
          for (let n = 0; n < 3; n++) canvas.dots[at + n] = canvas.dots[at + n]! * (1 - cover) + c[n]! * cover;
          canvas.dots[at + 3] = 255;
        }
      }
    },
  };
  return canvas;
}
