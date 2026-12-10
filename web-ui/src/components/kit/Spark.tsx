// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

import { useId } from 'react';

/** Smooth path through points (monotone-ish: horizontal control handles never overshoot). */
function smooth(pts: [number, number][]): string {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** The one trend line used everywhere: smooth stroke, soft gradient fill, a dot on the latest value. */
export default function Sparkline({
  values,
  width = 160,
  height = 32,
  fill = false,
}: {
  values: number[];
  width?: number;
  height?: number;
  fill?: boolean;
}) {
  const gid = useId();
  if (values.length < 2) return null;
  const max = Math.max(...values, 0.0001);
  const pad = 3;
  const pts: [number, number][] = values.map((v, i) => [(i / (values.length - 1)) * width, height - pad - (v / max) * (height - pad * 2)]);
  const line = smooth(pts);
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="sparkline" role="img" aria-label="trend">
      {fill && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#${gid})`} stroke="none" />
        </>
      )}
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
