import React from 'react';

interface QrCodeGraphicProps {
  seed: string;
  size?: number;
}

// Deterministic visual QR matrix for Phase 1 UI preview (not a scannable bank QR)
export const QrCodeGraphic: React.FC<QrCodeGraphicProps> = ({ seed, size = 180 }) => {
  const modules = 21;
  const hash = (x: number, y: number) => {
    let h = 2166136261;
    const str = `${seed}-${x}-${y}`;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 2 === 0;
  };

  const isFinder = (x: number, y: number) => {
    const inCorner = (cx: number, cy: number) => x >= cx && x < cx + 7 && y >= cy && y < cy + 7;
    return inCorner(0, 0) || inCorner(modules - 7, 0) || inCorner(0, modules - 7);
  };

  const finderFilled = (x: number, y: number, cx: number, cy: number) => {
    const lx = x - cx;
    const ly = y - cy;
    if (lx === 0 || lx === 6 || ly === 0 || ly === 6) return true;
    if (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4) return true;
    return false;
  };

  const cells: React.ReactElement[] = [];
  for (let y = 0; y < modules; y += 1) {
    for (let x = 0; x < modules; x += 1) {
      let filled = false;
      if (isFinder(x, y)) {
        if (x < 7 && y < 7) filled = finderFilled(x, y, 0, 0);
        else if (x >= modules - 7 && y < 7) filled = finderFilled(x, y, modules - 7, 0);
        else filled = finderFilled(x, y, 0, modules - 7);
      } else {
        filled = hash(x, y);
      }
      if (filled) {
        cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1C172B" />);
      }
    }
  }

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border border-[#E5D4C2] bg-white p-4">
      <svg
        width={size}
        height={size}
        viewBox={`-1 -1 ${modules + 2} ${modules + 2}`}
        role="img"
        aria-label="Demo UPI QR Code Placeholder"
      >
        <rect x={-1} y={-1} width={modules + 2} height={modules + 2} fill="#FFFFFF" />
        {cells}
      </svg>
      <span className="mt-2 font-mono text-[11px] text-[#787085]">
        Demo QR Preview — Upload Real QR in Admin
      </span>
    </div>
  );
};
