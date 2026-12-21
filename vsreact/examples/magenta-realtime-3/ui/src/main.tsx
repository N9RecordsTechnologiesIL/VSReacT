import { blueprint } from "@vsreact/core/themes";
import { useEffect, useState, type ReactNode } from "react";
import {
  configureTheme,
  cx,
  Meter,
  Modal,
  native,
  ParamKnob,
  render,
  Text,
  TextInput,
  useLayoutRect,
  useParameter,
  View,
} from "@vsreact/core";

const colors = {
  background: "#151423",
  panel: "#1F1D2F",
  well: "#181725",
  line: "#39354C",
  track: "#38344D",
  accent: "#FF9B77",
  onAccent: "#24142D",
  accentSoft: "#4A3040",
  input: "#A9A3EC",
  signal: "#9CE0C5",
  text: "#F5F0FA",
  muted: "#B3ACC5",
  faint: "#ABA3BF",
  error: "#FFA5AB",
};

configureTheme({ preset: blueprint, colors });

type Phase = "idle" | "loading" | "buffering" | "playing" | "error";

interface Status {
  phase: Phase;
  message: string;
  modelPath: string;
  prompt: string;
  backend: string;
  inputLevel: number;
  outputLevel: number;
}

const initialStatus: Status = {
  phase: "idle",
  message: "",
  modelPath: "",
  prompt: "",
  backend: "",
  inputLevel: 0,
  outputLevel: 0,
};

const statusNames: Record<Phase, string> = {
  idle: "Stopped",
  loading: "Loading model",
  buffering: "Buffering",
  playing: "Generating",
  error: "Error",
};

const statusColors: Record<Phase, string> = {
  idle: colors.muted,
  loading: colors.accent,
  buffering: colors.accent,
  playing: colors.signal,
  error: colors.error,
};

function readStatus(): Status {
  return native.call("mrt.status", {}) ?? initialStatus;
}

function useStatus() {
  const [status, setStatus] = useState(readStatus);

  useEffect(() => {
    return native.on("mrt.status", (next: Status) => {
      setStatus((previous) => (
        previous.phase === next.phase && previous.message === next.message &&
        previous.modelPath === next.modelPath && previous.prompt === next.prompt &&
        previous.backend === next.backend ? previous : next
      ));
    });
  }, []);

  return status;
}

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <Text className={cx("text-muted text-[11] font-bold tracking-wide uppercase", className)}>{children}</Text>;
}

interface ActionProps {
  children: ReactNode;
  onClick: () => void;
  className?: string;
  selected?: boolean;
  primary?: boolean;
  disabled?: boolean;
}

function Action({ children, onClick, className, selected, primary, disabled }: ActionProps) {
  return (
    <View
      className={cx(
        "flex-row items-center justify-center rounded-md border px-[9]",
        primary && "bg-accent border-accent",
        selected && "bg-accentSoft border-accent",
        !primary && !selected && "bg-well border-line",
        disabled ? "opacity-50" : "cursor-pointer hover:opacity-85 active:opacity-70 focus:border-text",
        className,
      )}
      onClick={disabled ? undefined : onClick}
      keyFilter="Enter| "
      onKeyDown={disabled ? undefined : (event) => {
        if (event.key === "Enter" || event.key === " ") onClick();
      }}
    >
      <Text className={cx("text-[12] font-semibold truncate", primary ? "text-well" : selected ? "text-accent" : "text-text")}>
        {children}
      </Text>
    </View>
  );
}

function Header({ phase, canStart }: { phase: Phase; canStart: boolean }) {
  const active = phase === "loading" || phase === "buffering" || phase === "playing";
  return (
    <View className="h-[56] flex-row items-center gap-3">
      <View className="w-[46] h-[46] flex-row items-center justify-center gap-[3] rounded-xl bg-accentSoft border border-line">
        {[11, 21, 30, 16, 9].map((height) => (
          <View key={height} className="w-[3] rounded-sm bg-accent" style={{ height }} />
        ))}
      </View>
      <View className="flex-1 gap-[1]">
        <Text className="text-text text-[25] font-bold tracking-tight">Magenta RealTime 3</Text>
        <Label>Live accompaniment</Label>
      </View>
      <View className="flex-row items-center justify-center gap-2 bg-panel border border-line rounded-full h-[30] px-3">
        <View className="w-[7] h-[7] rounded-full" style={{ backgroundColor: statusColors[phase] }} />
        <Text className="text-[11] font-semibold" style={{ color: statusColors[phase] }}>{statusNames[phase]}</Text>
      </View>
      <Action
        className="h-[38] w-[124]"
        primary={!active}
        disabled={!active && !canStart}
        onClick={() => native.call(active ? "mrt.stop" : "mrt.start", {})}
      >
        {active ? "Stop" : "Start"}
      </Action>
    </View>
  );
}

const roles = [
  ["Auto", "Bass", "Drums", "Other"],
  ["Bass + Drums", "Bass + Other", "Drums + Other", "All parts"],
];
const maxRoleIndex = roles.flat().length - 1;

function RolePicker() {
  const role = useParameter("role");
  const selected = Math.round(role.value * maxRoleIndex);

  return (
    <View className="gap-[6]">
      <Label>Target role</Label>
      {roles.map((row, rowIndex) => (
        <View key={row[0]} className="flex-row gap-[5]">
          {row.map((label, columnIndex) => {
            const index = rowIndex * row.length + columnIndex;
            return (
              <Action
                key={label}
                className="h-[28] flex-1 px-[3]"
                selected={selected === index}
                onClick={() => {
                  if (selected === index) return;
                  role.begin();
                  role.set(index / maxRoleIndex);
                  role.end();
                }}
              >
                {label}
              </Action>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Steering({ prompt }: { prompt: string }) {
  const [draft, setDraft] = useState(prompt);

  useEffect(() => setDraft(prompt), [prompt]);

  function apply(text: string) {
    const updatedPrompt = text.trim();
    if (updatedPrompt === prompt) {
      setDraft(prompt);
      return;
    }

    const saved: Status | null = native.call("mrt.prompt", { text: updatedPrompt });
    setDraft(saved?.prompt ?? updatedPrompt);
  }

  return (
    <View className="flex-1 justify-between p-4">
      <View className="gap-2">
        <Label>Style prompt</Label>
        <View className="flex-row items-center gap-2">
          <TextInput
            className="flex-1 h-[36] px-3 rounded-md bg-well border border-line focus:border-accent text-text text-[13]"
            style={{ placeholderColor: colors.muted }}
            value={draft}
            placeholder="e.g. warm electric piano"
            onChange={setDraft}
            onSubmit={apply}
          />
          <Action className="h-[36] w-[64]" primary={draft.trim() !== prompt} disabled={draft.trim() === prompt} onClick={() => apply(draft)}>
            Apply
          </Action>
        </View>
      </View>
      <RolePicker />
    </View>
  );
}

function SignalMeter({ label, amplitude, color, length }: {
  label: string;
  amplitude: number;
  color: string;
  length: number;
}) {
  const decibels = 20 * Math.log10(Math.max(amplitude, 0.001));
  return (
    <View className="gap-[6]">
      <View className="flex-row items-center justify-between">
        <Text className="text-muted text-[12]">{label}</Text>
        <Text className="text-[11] font-mono" style={{ color }}>
          {decibels <= -60 ? "−∞" : decibels.toFixed(1)}
        </Text>
      </View>
      <Meter
        horizontal
        length={length}
        thickness={8}
        value={Math.min(1, (decibels + 60) / 60)}
        hotFrom={0.95}
        trackColor={colors.track}
        color={color}
        hotColor={colors.error}
      />
    </View>
  );
}

function SignalPanel() {
  const [levels, setLevels] = useState(() => {
    const { inputLevel, outputLevel } = readStatus();
    return { inputLevel, outputLevel };
  });
  const [rect, onLayout] = useLayoutRect();

  useEffect(() => {
    return native.on("mrt.status", ({ inputLevel, outputLevel }: Status) => {
      setLevels((previous) => previous.inputLevel === inputLevel && previous.outputLevel === outputLevel
        ? previous
        : { inputLevel, outputLevel });
    });
  }, []);

  const meterLength = rect?.width ?? 250;
  return (
    <View className="w-[288] p-4 bg-well border-l border-line justify-between">
      <View className="flex-row items-center justify-between">
        <Label className="w-[125]">Signal levels</Label>
        <Text className="text-faint text-[10] font-mono">dBFS</Text>
      </View>
      <View className="gap-[15]" onLayout={onLayout}>
        <SignalMeter label="Input" amplitude={levels.inputLevel} color={colors.input} length={meterLength} />
        <SignalMeter label="Accompaniment" amplitude={levels.outputLevel} color={colors.signal} length={meterLength} />
      </View>
      <View className="flex-row justify-between">
        <Text className="text-faint text-[10] font-mono">−60</Text>
        <Text className="text-faint text-[10] font-mono">−30</Text>
        <Text className="text-faint text-[10] font-mono">0</Text>
      </View>
    </View>
  );
}

const controlGroups = [
  { title: "Output", color: colors.signal, width: "w-[184]", knobs: [["mix", "Mix %"], ["output", "Gain dB"]] },
  { title: "Guidance", color: colors.accent, width: "flex-1", knobs: [["styleGuidance", "Style"], ["audioGuidance", "Audio"], ["roleGuidance", "Role"]] },
  { title: "Sampling", color: colors.input, width: "w-[200]", knobs: [["temperature", "Temperature"], ["topK", "Top K"]] },
];

function Controls() {
  return (
    <View className="h-[144] flex-row rounded-xl border border-line bg-panel overflow-hidden">
      {controlGroups.map((group, index) => (
        <View key={group.title} className={cx(group.width, "p-4 gap-[8]", index > 0 && "border-l border-line")}>
          <Label>{group.title}</Label>
          <View className="flex-1 flex-row justify-around items-center">
            {group.knobs.map(([id, label]) => (
              <ParamKnob key={id} paramId={id} label={label} size={59} trackColor={colors.track} valueColor={group.color} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function ModelPanel({ status }: { status: Status }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { phase, modelPath, message, backend } = status;
  const fileName = modelPath.split(/[\\/]/).pop();
  const detail = message || backend || (modelPath === "" ? "Choose model weights to enable Start." : modelPath);
  const detailColor = phase === "error" ? "text-error"
    : phase === "buffering" && message !== "" ? "text-accent"
    : backend !== "" && message === "" ? "text-input"
    : "text-muted";

  useEffect(() => {
    setDetailsOpen(false);
  }, [phase]);

  return (
    <View className="flex-1 flex-row items-center gap-3 rounded-xl border border-line bg-panel px-4">
      <Label className="w-[42]">Model</Label>
      <View className="flex-1 min-w-[0] gap-[2]">
        <Text className="truncate text-text font-semibold text-[12]">{fileName || "No model selected"}</Text>
        <Text className={cx("truncate text-[11]", detailColor)}>{detail}</Text>
      </View>
      {modelPath || message ? (
        <Action className="h-[30]" onClick={() => setDetailsOpen(true)}>Details</Action>
      ) : null}
      <Action className="h-[34]" primary={!modelPath} onClick={() => native.call("mrt.chooseModel", {})}>
        {modelPath ? "Change model" : "Choose model"}
      </Action>
      <Modal open={detailsOpen} onClose={() => setDetailsOpen(false)} title={phase === "error" ? "Model error" : "Model details"} width={550} backgroundColor={colors.panel}>
        <View className="max-h-[250] overflow-y-scroll">
          {modelPath ? <Text className="text-text text-[14]" selectable>{modelPath}</Text> : null}
          {backend ? <Text className="text-input text-[13] mt-2" selectable>{backend}</Text> : null}
          {message ? <Text className={cx("mt-2 text-[13]", phase === "error" ? "text-error" : "text-muted")} selectable>{message}</Text> : null}
        </View>
        <View className="self-end">
          <Action className="h-[32]" onClick={() => setDetailsOpen(false)}>Close</Action>
        </View>
      </Modal>
    </View>
  );
}

function App() {
  const status = useStatus();
  return (
    <View className="w-full h-full bg-background px-[22] pt-[19] pb-[17] gap-[14]">
      <Header phase={status.phase} canStart={status.modelPath !== ""} />
      <View className="h-[186] flex-row rounded-xl border border-line bg-panel overflow-hidden">
        <Steering prompt={status.prompt} />
        <SignalPanel />
      </View>
      <Controls />
      <ModelPanel status={status} />
    </View>
  );
}

render(<App />);
