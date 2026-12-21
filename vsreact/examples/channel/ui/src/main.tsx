import { steel } from "@vsreact/core/themes";
// CleanStrip, rebuilt from stock components in its own studio voice:
// cream-on-black, a live EQCurve with draggable band handles where the art
// had a painted response, steel knobs for the bands and the compressor, LED
// meters for gain reduction and output, and the ADVANCED fold with the
// output trim. The plate is gone; the registered CleanStrip Narrow face
// still sets every readout.

import {
  render,
  configureTheme,
  registerFont,
  EQCurve,
  Knob,
  Button,
  Disclosure,
  Meter,
  Text,
  View,
  useNativeValue,
  useParameter,
  normalizedToNatural,
  naturalToNormalized,
  formatHz,
} from "@vsreact/core";
import type { EQBand, ParameterHandle } from "@vsreact/core";
import { assets } from "./_assets";

const CREAM = "#E8DFC0";
const GOLD = "#F5D486";
const FONT = "CleanStrip Narrow";

registerFont({ family: FONT, src: assets["narrow.otf"] });

configureTheme({ preset: steel,
  colors: {
    background: "#0B0B09",
    panel: "#12110E",
    well: "#080807",
    line: "#2B2920",
    accent: CREAM,
    onAccent: "#211D12",
    track: "#4C483A",
    grid: "#353125",
    readout: GOLD,
    text: CREAM,
    muted: "#C8BD9F",
    faint: "#ADA58F",
  },
});

const db = (p: ParameterHandle) => normalizedToNatural(p.value, p);
const formatDbText = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)} dB`;

/** A CleanStrip band knob: steel face, ±12 legends, gold narrow readout. */
function BandKnob({ p, label, readout }: { p: ParameterHandle; label: string; readout: string }) {
  return (
    <View className="items-center gap-1">
      <Text className="text-muted text-[11] font-bold" style={{ letterSpacing: 2 }}>
        {label}
      </Text>
      <View className="relative">
        <Knob
          value={p.value}
          size={64}
          defaultValue={p.defaultValue}
          onChange={p.set}
          onBegin={p.begin}
          onEnd={p.end}
        />
        <Text className="absolute text-faint text-[10]" style={{ left: -20, bottom: 2 }}>
          -12 dB
        </Text>
        <Text className="absolute text-faint text-[10]" style={{ right: -22, bottom: 2 }}>
          +12 dB
        </Text>
      </View>
      <Text className="text-[14]" style={{ fontFamily: FONT, color: GOLD }}>
        {readout}
      </Text>
    </View>
  );
}

/** The native feed reports the input peak, gain reduction and output peak. */
function LiveMeters() {
  const levels = useNativeValue("meters", { in: 0, gr: 0, out: 0 });
  const dB = (v: number) => Math.max(-60, 20 * Math.log10(Math.max(v, 0.001)));
  return (
    <View className="flex-row gap-2">
      {(["in", "gr", "out"] as const).map((key) => {
        const reduction = key === "gr";
        const db = reduction ? -levels.gr : dB(levels[key]);
        return (
          <View key={key} className="items-center gap-2 w-[42]">
            <Text className="text-muted text-[11] font-bold tracking-wide">{key.toUpperCase()}</Text>
            <Meter
              value={reduction ? -db / 18 : (db + 60) / 60} length={120} thickness={13}
              reverse={reduction} color={reduction ? GOLD : "#45EAA8"} trackColor="#282821"
              hotColor="#FF7948" hotFrom={reduction ? 1 : 0.95}
            />
            <Text className="text-text text-[13]" style={{ fontFamily: FONT }}>{db <= -60 ? "−∞" : db.toFixed(1)}</Text>
          </View>
        );
      })}
    </View>
  );
}

function App() {
  const low = useParameter("low_gain");
  const mid = useParameter("mid_gain");
  const high = useParameter("high_gain");
  const highFreq = useParameter("high_freq");
  const comp = useParameter("comp");
  const outGain = useParameter("out_gain");
  const resetEQ = () => {
    for (const p of [low, mid, high, highFreq]) {
      p.begin();
      p.set(p.defaultValue);
      p.end();
    }
  };

  // The same bands the DSP runs: shelves at fixed corners, the high shelf's
  // corner riding the high_freq parameter. Handle drags write straight back.
  const bands: EQBand[] = [
    { type: "lowshelf", freq: 200, gainDb: db(low) },
    { type: "peak", freq: 1200, gainDb: db(mid), q: 0.8 },
    { type: "highshelf", freq: normalizedToNatural(highFreq.value, highFreq), gainDb: db(high) },
  ];
  const gains = [low, mid, high];

  return (
    <View className="w-full h-full bg-background px-6 py-3 gap-2">
      {/* header */}
      <View className="flex-row items-end justify-between">
        <View>
          <Text className="text-text text-[22] font-bold" style={{ letterSpacing: 6 }}>
            CLEANSTRIP
          </Text>
          <Text className="text-faint text-[10] font-bold" style={{ letterSpacing: 4 }}>
            CHANNEL STRIP
          </Text>
        </View>
        <View className="flex-row items-center gap-3">
          <Text className="text-muted text-[13]">Drag any band to adjust gain</Text>
          <Button variant="outline" label="Reset EQ" size="sm" onClick={resetEQ} />
        </View>
      </View>

      {/* EQ display + comp/meters */}
      <View className="flex-row gap-5">
        <View className="rounded-[6] border border-line bg-well p-2">
          <EQCurve
            bands={bands}
            width={420}
            height={160}
            dbRange={14}
            columns={96}
            color="#DBBA6F88"
            trackColor="#151510"
            handleColor={GOLD}
            onChange={(i, band) => {
              gains[i].set(naturalToNormalized(band.gainDb ?? 0, gains[i]));
              if (i === 2) highFreq.set(naturalToNormalized(band.freq, highFreq));
            }}
            onBegin={(i) => { gains[i].begin(); if (i === 2) highFreq.begin(); }}
            onEnd={(i) => { if (i === 2) highFreq.end(); gains[i].end(); }}
          />
        </View>

        <View className="flex-1 flex-row items-center justify-between pr-1">
          <View className="items-center gap-1">
            <Text className="text-muted text-[12] font-bold" style={{ letterSpacing: 2 }}>
              COMP
            </Text>
            <View className="relative">
              <Knob
                value={comp.value}
                size={96}
                defaultValue={comp.defaultValue}
                onChange={comp.set}
                onBegin={comp.begin}
                onEnd={comp.end}
              />
              <Text className="absolute text-faint text-[10]" style={{ left: -8, bottom: 6 }}>
                0
              </Text>
              <Text className="absolute text-faint text-[10]" style={{ right: -8, bottom: 6 }}>
                1
              </Text>
            </View>
            <Text className="text-[15]" style={{ fontFamily: FONT, color: GOLD }}>
              {comp.value.toFixed(2)}
            </Text>
          </View>

          <LiveMeters />
        </View>
      </View>

      {/* band knobs */}
      <View
        className="flex-row justify-between rounded-[6] border border-line bg-panel px-10 py-2"

      >
        <BandKnob p={low} label="LOW" readout={`${formatDbText(db(low))} · 200 Hz`} />
        <BandKnob p={mid} label="MID" readout={`${formatDbText(db(mid))} · 1.2 kHz`} />
        <BandKnob p={high} label="HIGH" readout={`${formatDbText(db(high))} · ${formatHz(normalizedToNatural(highFreq.value, highFreq))}`} />
        <View className="items-center gap-1">
          <Text className="text-muted text-[11] font-bold" style={{ letterSpacing: 2 }}>
            HIGH FREQ
          </Text>
          <Knob
            value={highFreq.value}
            size={64}
            defaultValue={highFreq.defaultValue}
            onChange={highFreq.set}
            onBegin={highFreq.begin}
            onEnd={highFreq.end}
          />
          <Text className="text-[14]" style={{ fontFamily: FONT, color: GOLD }}>
            {formatHz(normalizedToNatural(highFreq.value, highFreq))}
          </Text>
        </View>
      </View>

      {/* the fold */}
      <View className="items-center">
        <Disclosure title="OUTPUT TRIM" defaultOpen width={704} textColor={CREAM} accentColor={GOLD}>
          <View className="flex-row items-center justify-between px-5 bg-panel border border-line rounded-lg h-[92]">
            <View className="gap-2">
              <Text className="text-text text-[17] font-bold">Output gain</Text>
              <Text className="text-muted text-[13]">Match the level after EQ and compression.</Text>
            </View>
            <Text className="text-[23]" style={{ fontFamily: FONT, color: GOLD }}>{formatDbText(db(outGain))}</Text>
            <Knob value={outGain.value} size={78} defaultValue={outGain.defaultValue}
              onChange={outGain.set} onBegin={outGain.begin} onEnd={outGain.end} />
          </View>
        </Disclosure>
      </View>
    </View>
  );
}

render(<App />);
