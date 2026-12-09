import type { GPlayer } from "../types";

const AXES = ["Pace", "Shooting", "Passing", "Dribbling", "Defending", "Physical"];

export default function Radar({ player, size = 210 }: { player: GPlayer; size?: number }) {
  const values =
    player.line === "GK"
      ? [player.a[15], player.a[16], player.a[19], player.a[17], player.a[18], player.a[5]]
      : [player.a[0], player.a[1], player.a[2], player.a[3], player.a[4], player.a[5]];
  const labels = player.line === "GK" ? ["Reflex", "Handling", "Kicking", "Positioning", "Diving", "Physical"] : AXES;

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 34;
  const angle = (i: number) => (Math.PI * 2 * i) / 6 - Math.PI / 2;
  const point = (i: number, v: number) => [cx + Math.cos(angle(i)) * radius * (v / 100), cy + Math.sin(angle(i)) * radius * (v / 100)];

  const poly = values.map((v, i) => point(i, v).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <svg width={size} height={size} className="overflow-visible">
      {rings.map((r) => (
        <polygon
          key={r}
          points={[0, 1, 2, 3, 4, 5].map((i) => point(i, r * 100).join(",")).join(" ")}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="1"
        />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const [x, y] = point(i, 100);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />;
      })}
      <polygon points={poly} fill="rgba(61,220,151,0.16)" stroke="#3ddc97" strokeWidth="1.6" strokeLinejoin="round" />
      {values.map((v, i) => {
        const [x, y] = point(i, v);
        return <circle key={i} cx={x} cy={y} r="2.4" fill="#8ff3c6" />;
      })}
      {labels.map((l, i) => {
        const [x, y] = point(i, 118);
        return (
          <text
            key={l}
            x={x}
            y={y}
            textAnchor={Math.abs(x - cx) < 6 ? "middle" : x > cx ? "start" : "end"}
            dominantBaseline="middle"
            fill="#7c8794"
            fontSize="8.5"
            letterSpacing="0.4"
          >
            {l.toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}
