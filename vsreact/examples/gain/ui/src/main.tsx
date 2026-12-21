import { instrument } from "@vsreact/core/themes";
// PlainGain pairs Instrument caps with independent gain and pan readouts.

import type { ParameterHandle } from "@vsreact/core";
import { render, configureTheme, Button, Knob, Text, View, useParameter } from "@vsreact/core";
import { formatGain, formatPan, normToGain } from "./parameters";

const AMBER = "#E89A3C";

configureTheme({ preset: instrument,
  colors: {
    background: "#0A0A09",
    panel: "#1D1C1A",
    head: "#232220",
    well: "#111110",
    line: "#33312D",
    accent: AMBER,
    text: "#EDE6DA",
    muted: "#C4BBAA",
    faint: "#AAA294",
  },
});

/** A big PlainGain knob: instrument face over an amber scale, endpoint
    legends at the stops, letterspaced label above. */
function GainKnob({
  p,
  readout,
  label,
  left,
  right,
}: {
  p: ParameterHandle;
  readout: string;
  label: string;
  left: string;
  right: string;
}) {
  return (
    <View className="items-center gap-3">
      <Text className="text-text text-[17] font-bold" style={{ letterSpacing: 4 }}>
        {label}
      </Text>
      <View className="relative">
        <Knob
          value={p.value}
          size={168}
          defaultValue={p.defaultValue}
          bipolar={label === "PAN"}
          trackColor="#514335"
          valueColor={AMBER}
          onChange={p.set}
          onBegin={p.begin}
          onEnd={p.end}
        />
        {/* endpoint legends sit just outside the arc stops */}
        <Text className="absolute text-muted text-[12]" style={{ left: -18, bottom: 14 }}>
          {left}
        </Text>
        <Text className="absolute text-muted text-[12]" style={{ right: -18, bottom: 14 }}>
          {right}
        </Text>
      </View>
      <View className="w-[168] items-center rounded-md bg-well border border-line py-2">
        <Text className="text-[21] font-bold" style={{ color: AMBER }}>{readout}</Text>
      </View>
    </View>
  );
}

function App() {
  const gain = useParameter("gain");
  const pan = useParameter("pan");
  const reset = () => {
    for (const p of [gain, pan]) {
      p.begin();
      p.set(p.defaultValue);
      p.end();
    }
  };

  return (
    <View className="w-full h-full bg-background items-center justify-center">
      <View
        className="rounded-2xl border border-line bg-panel overflow-hidden"
        style={{
          width: 648,
          height: 400,
          boxShadow: [{ color: "#000000B3", radius: 40, offsetY: 16 }],
        }}
      >
        {/* header strip */}
        <View className="flex-row items-center justify-between px-6 h-[56] bg-head border-b border-line">
          <Text className="text-text text-[22] font-bold">PlainGain</Text>
          <Text className="text-muted text-[13]">Drag to adjust  ·  Double-click to reset</Text>
          <Button size="sm" variant="outline" label="Reset both" onClick={reset} />
        </View>
        <View className="flex-1 flex-row items-center justify-center" style={{ columnGap: 120 }}>
          <GainKnob p={gain} readout={formatGain(normToGain(gain.value))} label="GAIN" left="-60" right="+6" />
          <GainKnob p={pan} readout={formatPan(pan.value * 2 - 1)} label="PAN" left="L" right="R" />
        </View>
      </View>
    </View>
  );
}

render(<App />);
