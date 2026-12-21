import { skin } from "./theme";
import { Svg, SvgPath } from "./primitives";

interface PlotProps {
  width: number;
  height: number;
  base: number;
  line: string;
  color: string;
}

/** One path for the graph and one for its body, with a shared grid.
    Use local pixel coordinates so the overlay handles stay on the line. */
export function ResponsePlot({ width, height, base, line, color }: PlotProps) {
  const t = skin();
  const grid = [];
  for (let i = 1; i < 8; i++) grid.push(`M ${(width * i) / 8} 0 v ${height}`);
  for (let i = 1; i < 4; i++) grid.push(`M 0 ${(height * i) / 4} h ${width}`);
  const stroke = /^#[0-9a-f]{8}$/i.test(color) ? color.slice(0, 7) : color;

  return (
    <Svg className="absolute inset-0" viewBox={`0 0 ${width} ${height}`}>
      <SvgPath d={grid.join(" ")} fill="none" stroke={t.name === "classic" ? "#FFFFFF18" : t.grid} strokeWidth={1} />
      <SvgPath d={`M 0 ${base} H ${width}`} fill="none" stroke={t.name === "classic" ? "#FFFFFF32" : t.grid} strokeWidth={1.8} />
      <SvgPath d={`${line} L ${width} ${base} L 0 ${base} Z`} fill={color} />
      <SvgPath d={line} fill="none" stroke={stroke} strokeWidth={2} strokeJoin="round" />
    </Svg>
  );
}
