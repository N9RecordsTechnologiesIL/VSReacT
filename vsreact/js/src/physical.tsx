import { Image, Svg, SvgPath, View } from "./primitives";
import { skin } from "./theme";
import { registerImage } from "./images";

/** A set of fixed-light control renders. Import individual sets from @vsreact/core/hardware. */
export interface HardwareFinish {
  readonly index: string;
  readonly dial: string;
  readonly fader: string;
  readonly off: string;
  readonly on: string;
}

export function PhysicalDial({
  finish,
  size,
  angle,
  ticks,
  bipolar,
  color,
  track,
}: {
  finish: HardwareFinish;
  size: number;
  angle: number;
  ticks: boolean;
  bipolar?: boolean;
  color: string;
  track: string;
}) {
  const inset = size * (ticks ? 0.158 : 0.128);
  const pointer = Math.max(1.65, size * 0.024);
  const start = bipolar ? 0 : -135;
  const sweep = {
    arcStart: -135,
    arcEnd: 135,
    arcThickness: Math.max(1.5, size * 0.023),
    arcTrackColor: track,
    arcColor: color,
    arcValueStart: Math.min(angle, start),
    arcValueEnd: Math.max(angle, start),
  };
  return (
    <>
      {ticks ? (
        <Svg viewBox="0 0 100 100" className="absolute inset-0">
          <SvgPath d={major} stroke={color} strokeWidth={1.7} fill="none" />
          <SvgPath d={minor} stroke={track} strokeWidth={1.2} fill="none" />
        </Svg>
      ) : (
        <>
          {size >= 94 && (
            <Svg viewBox="0 0 100 100" className="absolute inset-0">
              <SvgPath d={outer} stroke={color} strokeWidth={0.8} fill="none" />
            </Svg>
          )}
          <View
            className="absolute rounded-full"
            style={{
              left: size * 0.08,
              top: size * 0.08,
              right: size * 0.08,
              bottom: size * 0.08,
              ...sweep,
            }}
          />
        </>
      )}
      <View
        className="absolute rounded-full"
        style={{
          left: inset + 2,
          top: inset + 2,
          right: inset + 2,
          bottom: inset,
          backgroundColor: "#0E0E0F",
          boxShadow: [{ color: "#000000B0", radius: size * 0.06, offsetY: size * 0.035 }],
        }}
      />
      <Image
        src={registerImage(finish.dial)}
        className="absolute"
        style={{
          objectFit: "fill",
          left: inset,
          top: inset,
          width: size - 2 * inset,
          height: size - 2 * inset,
        }}
      />
      <View className="absolute inset-0 items-center" style={{ rotate: angle }}>
        <View
          style={{
            marginTop: inset + size * 0.075,
            width: pointer,
            height: size * 0.185,
            borderRadius: pointer / 3,
            backgroundColor: finish.index,
          }}
        />
      </View>
    </>
  );
}

// One vector path per tick weight, independent of the knob's current value.
function marks(major: boolean, outside = false) {
  const path: string[] = [];
  for (let i = 0; i <= 40; i++) {
    if ((i % 4 === 0) !== major) continue;
    const a = ((-135 + (270 * i) / 40) * Math.PI) / 180;
    const xy = (r: number) => (50 + Math.sin(a) * r).toFixed(2) + " " + (50 - Math.cos(a) * r).toFixed(2);
    path.push("M " + xy(outside ? 44 : major ? 37 : 41) + " L " + xy(outside ? 49 : 46));
  }
  return path.join(" ");
}

const major = marks(true);
const minor = marks(false);
const outer = marks(true, true);

const faderSize = (length: number, thickness: number) => Math.min(thickness, length * 0.5);
export const faderTravel = (length: number, thickness: number) =>
  Math.max(1, length - faderSize(length, thickness));

const ruler = (vertical: boolean) => Array.from({ length: 21 }, (_, i) => {
  const tick = i % 5 === 0 ? 5 : 2.5;
  return vertical ? "M 1 " + (i * 5) + " h " + tick : "M " + (i * 5) + " 41 v -" + tick;
}).join(" ");
const scaleX = ruler(false);
const scaleY = ruler(true);

export function PhysicalFader({
  finish,
  value,
  width,
  height,
  vertical,
}: {
  finish: HardwareFinish;
  value: number;
  width: number;
  height: number;
  vertical?: boolean;
}) {
  const length = vertical ? height : width;
  const size = faderSize(length, vertical ? width : height);
  const position = (vertical ? 1 - value : value) * (length - size);
  return (
    <>
      {size >= 40 && (
        <Svg className="absolute" viewBox={vertical ? "0 0 42 100" : "0 0 100 42"}
          style={{ left: vertical ? 0 : size / 2, top: vertical ? size / 2 : 0,
            width: vertical ? width : width - size, height: vertical ? height - size : height }}>
          <SvgPath d={vertical ? scaleY : scaleX} fill="none" stroke={skin().muted} strokeWidth={0.82} />
        </Svg>
      )}
      <View
        className="absolute rounded-full"
        style={{
          backgroundColor: "#060708",
          left: vertical ? width / 2 - 3 : 0,
          top: vertical ? 0 : height / 2 - 3,
          width: vertical ? 6 : width,
          height: vertical ? height : 6,
          boxShadow: [{ color: "#FFFFFF55", offsetY: 1, radius: 1 }],
        }}
      />
      <Image
        className="absolute"
        src={registerImage(finish.fader)}
        style={{
          objectFit: "fill",
          width: size,
          height: size,
          rotate: vertical ? 0 : -90,
          left: vertical ? (width - size) / 2 : position,
          top: vertical ? position : (height - size) / 2,
        }}
      />
    </>
  );
}
