// The drawings on the sleeves in the crate.
// Used by the page Explore.

/* Made of shapes only. What moves has the class link, wheel or bar. */

type Dot = readonly [x: number, y: number];
const WAY: Dot[] = [[14, 66], [62, 22], [112, 74], [168, 30], [226, 62]];
const ELSEWHERE: [from: Dot, to: Dot][] = [[[40, 108], WAY[1]!], [[150, 110], WAY[2]!], [[204, 112], WAY[3]!]];

function Line({ from: [x, y], to: [u, v], colour, width }: { from: Dot; to: Dot; colour: string; width: number }) {
  const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI;
  return <g transform={`translate(${x} ${y}) rotate(${angle.toFixed(2)})`}><rect className="link" y={-width / 2} width={Math.hypot(u - x, v - y).toFixed(2)} height={width} fill={colour} /></g>;
}

/** Two names at the ends and the way between them */
export function Links() {
  return (
    <svg viewBox="0 0 240 120">
      {ELSEWHERE.map(([from, to], i) => <Line key={i} from={from} to={to} colour="#8586b4" width={2} />)}
      {WAY.slice(1).map((to, i) => <Line key={i} from={WAY[i]!} to={to} colour="#e8705c" width={5} />)}
      {ELSEWHERE.map(([[x, y]]) => <circle key={x} cx={x} cy={y} r="5" fill="#8586b4" />)}
      {WAY.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 4 ? 9 : 13} fill="#f1e8d6" />)}
    </svg>
  );
}

const on = (r: number, turn: number) => `${(100 + r * Math.cos(turn)).toFixed(2)} ${(100 + r * Math.sin(turn)).toFixed(2)}`;

export function Wheel() {
  return (
    <svg viewBox="0 0 200 200">
      <g className="wheel">
        {Array.from({ length: 12 }, (_, i) => {
          const [a, b] = [(i / 6) * Math.PI, ((i + 1) / 6) * Math.PI];
          const r = i % 2 ? 99 : 85; // every other piece is shorter, so that the turning shows
          return <path key={i} d={`M${on(36, a)} L${on(r, a)} A${r} ${r} 0 0 1 ${on(r, b)} L${on(36, b)} A36 36 0 0 0 ${on(36, a)}`} fill={`oklch(${i % 2 ? 0.74 : 0.62} .13 ${i * 30 + 20})`} />;
        })}
      </g>
    </svg>
  );
}

const ALBUMS = [60, 222, 452, 512, 702, 1222, 1616]; // in people.json, from the fifties to the 2010s

export function Bars() {
  return (
    <svg viewBox="0 0 240 120" preserveAspectRatio="none">
      {ALBUMS.map((n, i) => {
        const height = 14 + (n / 1616) * 104;
        return <rect key={n} className="bar" x={i * 34.6} y={120 - height} width="28" height={height} fill={i === 6 ? "#1c1a2b" : "#f1e8d6"} />;
      })}
    </svg>
  );
}
