// Native controls in a real gain/pan plugin. Only the selected page mounts.
import { useState, type ReactNode } from "react";
import {
  configureTheme, skin, render, ThemePanel, View, Text, TextInput,
  ParamKnob, ParamHardwareKnob, ParamSlider, ParamXYPad, ParamMacroPad, ParamCrossfader,
  Segmented, Button, Checkbox, RadioGroup, Select, Toggle, NumberBox, Slider,
  Meter, RingMeter, Bars, Waveform, EQCurve, PulseOrb, Spinner, ProgressBar,
  PianoKeyboard, StepSequencer, PitchBend, ModWheel, ADSREnvelope,
  Tabs, Disclosure, Tooltip, Modal, GenericEditor, type EQBand,
} from "@vsreact/core";
import { instrument, stealth, steel, ember, standard, ether, neon, blueprint } from "@vsreact/core/themes";

const presets = [instrument, stealth, steel, ember, standard, ether, neon, blueprint];
const names = presets.map(({ name }) => name[0].toUpperCase() + name.slice(1));
const pages = ["Controls", "Switches", "Displays", "Perform", "Panels"];
const hints = [
  "All controls here adjust the host’s Gain and Pan parameters. Double-click a dial to reset it.",
  "Try the local controls. Use Tab to move between fields and arrow keys to change a value.",
  "Sample signals only. Adjust the test level or drag a point on the EQ curve.",
  "Play the keys and edit the sequence. These controls show input events without generating audio.",
  "The automatic editor reads the host’s parameter list. Its Gain and Pan controls affect audio.",
];

function Section({ title, children, width }: { title: string; children: ReactNode; width: number }) {
  return (
    <View className="bg-panel border border-line px-4 py-3" style={{ width, borderRadius: skin().radius, height: 392 }}>
      <Text className="text-muted text-[11] font-bold tracking-widest">{title}</Text>
      <View className="flex-1 justify-evenly items-center">{children}</View>
    </View>
  );
}

function Controls() {
  return <>
    <Section width={270} title="01   /   ROTARY">
      <ParamKnob paramId="gain" label="GAIN" size={128} />
      <ParamHardwareKnob paramId="pan" label="PAN" size={112} />
    </Section>
    <Section width={282} title="02   /   LINEAR">
      <ParamSlider paramId="gain" label="LEVEL" width={206} />
      <ParamSlider paramId="gain" label="FADER" vertical height={152} />
      <ParamCrossfader paramId="pan" labelStart="L" labelEnd="R" width={216} />
    </Section>
    <Section width={292} title="03   /   TWO AXES">
      <ParamMacroPad paramX="pan" paramY="gain" labelX="PAN" labelY="LEVEL" size={158} />
      <ParamXYPad paramX="pan" paramY="gain" label="PAN / LEVEL" width={212} height={112} />
    </Section>
  </>;
}

function Switches() {
  const [active, setActive] = useState(true);
  const [sync, setSync] = useState(true);
  const [clock, setClock] = useState(120);
  const [mode, setMode] = useState(1);
  const [shape, setShape] = useState(0);
  const [rate, setRate] = useState(1);
  const [name, setName] = useState("Studio A");
  const reset = () => {
    setActive(true); setSync(true); setClock(120); setMode(1); setShape(0); setRate(1); setName("Studio A");
  };
  return <>
    <Section width={270} title="01   /   POWER">
      <Toggle size={44} on={active} onChange={setActive} offLabel="OFF" onLabel="ON" label="POWER" />
      <Checkbox checked={sync} label="Sync to clock" onChange={setSync} />
      <RadioGroup horizontal options={["1×", "2×", "4×"]} index={rate} onChange={setRate} />
    </Section>
    <Section width={282} title="02   /   CHOICES">
      <Segmented options={["SINE", "SAW", "PULSE"]} index={shape} onChange={setShape} label="WAVEFORM" />
      <Select options={["Clean", "Tape", "Tube", "Fuzz"]} index={mode} onChange={setMode} width={204} label="MODE" />
      <NumberBox steppers value={clock} onChange={setClock} min={40} max={240} defaultValue={120} label="BPM" />
    </Section>
    <Section width={292} title="03   /   PRESET">
      <TextInput value={name} placeholder="Preset name" onChange={setName} className="w-[208] h-[38]" />
      <Text className="text-text text-[16] font-bold truncate">{name || "Untitled"}</Text>
      <Button label="Reset controls" lit={active} onClick={reset} />
    </Section>
  </>;
}

const peaks = Array.from({ length: 28 }, (_, i) => 0.3 + 0.68 * Math.abs(Math.sin(i * 0.4) * Math.cos(i * 0.11)));
const samples = Array.from({ length: 128 }, (_, i) => 0.65 * Math.sin(i / 4) + 0.25 * Math.cos(i / 1.8));
function Displays() {
  const [level, setLevel] = useState(0.72);
  const [motion, setMotion] = useState(true);
  const [bands, setBands] = useState<EQBand[]>([
    { type: "peak", freq: 140, gainDb: 5 }, { type: "peak", freq: 1200, gainDb: -4 },
    { type: "peak", freq: 6700, gainDb: 3 },
  ]);
  return <>
    <Section width={270} title="01   /   TEST LEVEL">
      <Meter value={level} display="panel" length={212} />
      <RingMeter value={level} size={86} format={v => Math.round(v * 100) + "%"} />
      <Slider value={level} onChange={setLevel} width={204} defaultValue={0.72} />
    </Section>
    <Section width={334} title="02   /   SIGNAL">
      <Bars values={peaks.map(x => x * level)} width={284} height={78} />
      <Waveform values={samples.map(x => x * level)} width={284} height={80} />
      <EQCurve bands={bands} width={284} height={116} onChange={(i, band) =>
        setBands(old => old.map((b, n) => n === i ? band : b))} />
    </Section>
    <Section width={240} title="03   /   FEEDBACK">
      <PulseOrb value={level} size={104} animate={motion} />
      <ProgressBar width={172} value={level} showPercent />
      <Spinner speed={motion ? 9 : 0} />
      <Checkbox checked={motion} label="Animate" onChange={setMotion} />
    </Section>
  </>;
}

function Perform() {
  const [pattern, setPattern] = useState(() => [0x11, 0x44, 0xab].map(mask =>
    Array.from({ length: 8 }, (_, i) => Boolean(mask & (1 << i)))));
  const [envelope, setEnvelope] = useState({ attack: 0.26, decay: 0.38, sustain: 0.63, release: 0.42 });
  const [note, setNote] = useState<number | null>(null);
  const [bend, setBend] = useState(0);
  const [depth, setDepth] = useState(0.28);
  return <>
    <Section width={486} title="01   /   NOTES AND STEPS">
      <PianoKeyboard whiteKeyWidth={28} octaves={2} height={112} onNoteOn={setNote} onNoteOff={() => setNote(null)} />
      <Text className="text-muted text-[12]">{note === null ? "Play a note" : "MIDI note " + note}</Text>
      <StepSequencer pattern={pattern} rowLabels={["KICK", "SNARE", "HAT"]} cellSize={36} gap={6}
        onToggle={(r, i, next) => setPattern(rows => rows.map((row, n) =>
          n === r ? row.map((v, step) => step === i ? next : v) : row))} />
    </Section>
    <Section width={372} title="02   /   MODULATION">
      <ADSREnvelope {...envelope} width={304} height={132}
        onChange={(key, value) => setEnvelope(prev => ({ ...prev, [key]: value }))} />
      <View className="flex-row gap-6">
        <PitchBend label={"PITCH " + Math.round(bend * 100)} onChange={setBend} />
        <ModWheel label={"MOD " + Math.round(depth * 100)} value={depth} onChange={setDepth} />
      </View>
    </Section>
  </>;
}

function Panels() {
  const [open, setOpen] = useState(false);
  return <>
    <Section width={414} title="01   /   LAYOUT">
      <Tabs labels={["Main", "FX", "Output"]} width={344}>
        <ParamSlider paramId="gain" width={328} label="LEVEL" />
        <ProgressBar value={0.4} width={328} label="MIX" />
        <ParamCrossfader paramId="pan" width={328} labelStart="L" labelEnd="R" />
      </Tabs>
      <Disclosure title="Advanced" width={344} defaultOpen>
        <Text className="text-muted text-[13]">Drag a knob or press the arrow keys for fine edits.</Text>
      </Disclosure>
      <Tooltip label="View keyboard shortcuts">
        <Button label="Keyboard shortcuts" onClick={() => setOpen(true)} />
      </Tooltip>
      <Modal title="Keyboard shortcuts" open={open} onClose={() => setOpen(false)}>
        <Text className="text-text text-[14]">Tab moves focus. Arrows adjust the value. Hold Shift for smaller steps. Escape closes this dialog.</Text>
        <Button label="Close" onClick={() => setOpen(false)} />
      </Modal>
    </Section>
    <Section width={444} title="02   /   AUTOMATIC PARAMETER EDITOR">
      <View className="w-full h-[222]"><GenericEditor columns={2} size={108} /></View>
    </Section>
  </>;
}

const content = [Controls, Switches, Displays, Perform, Panels];
configureTheme({ preset: instrument });
function Showcase() {
  const [theme, setTheme] = useState(0);
  const [page, setPage] = useState(0);
  const Page = content[page];
  return (
    <ThemePanel className="px-6 py-5 justify-between">
      <View className="flex-row items-center justify-between">
        <Text className="text-text text-[20] font-bold">VSReacT</Text>
        <Segmented options={names} index={theme} onChange={index => {
          configureTheme({ preset: presets[index] });
          setTheme(index);
        }} />
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-muted text-[11] font-bold tracking-widest">CONTROL LIBRARY</Text>
        <Segmented options={pages} index={page} onChange={setPage} />
      </View>
      <View className="flex-row justify-between"><Page /></View>
      <Text className="text-muted text-[13]">{hints[page]}</Text>
    </ThemePanel>
  );
}

render(<Showcase />);
