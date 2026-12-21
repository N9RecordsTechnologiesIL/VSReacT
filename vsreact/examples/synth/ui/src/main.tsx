import { ether } from "@vsreact/core/themes";
// The synth showcase: PianoKeyboard playing through native calls, the
// four-corner ADSR editor, both wheels, a RingMeter riding native
// events — and full PostHog analytics (sessions, parameter usage,
// error tracking) through @vsreact/posthog.

import {
  render,
  configureTheme,
  native,
  View,
  Text,
  VERSION,
  ParamADSREnvelope,
  ParamHardwareKnob,
  ParamKnob,
  ParamPitchBend,
  ParamModWheel,
  PianoKeyboard,
  RingMeter,
  useNativeValue,
  formatPercent,
} from "@vsreact/core";
import {
  posthog,
  usePostHogParameters,
  useEditorSession,
  useScreen,
  PostHogErrorBoundary,
} from "@vsreact/posthog";

configureTheme({ preset: ether,
  colors: {
    background: "#0A0812",
    panel: "#120F1E",
    well: "#0C0A16",
    line: "#2A2444",
    accent: "#A07DFF",
    text: "#EFEAFF",
    muted: "#BEB6DC",
    faint: "#ADA6C9",
  },
});

posthog.init({
  defaultProperties: { plugin: "vsreact-synth-example", sdk_version: VERSION },
});

function OutputMeter() {
  const meter = useNativeValue("meter", { level: 0 });
  // No colour props anywhere in this panel: the built-ins paint with the
  // theme's accent (configureTheme above), so one token themes the whole UI.
  return (
    <RingMeter value={meter.level} size={72} trackColor="#FFFFFF12" format={formatPercent} label="OUT" />
  );
}

function App() {
  useEditorSession();
  usePostHogParameters();
  useScreen("Synth");

  return (
    <View className="w-full h-full bg-background p-4 gap-3">
      <View className="flex-row items-center justify-between h-[30]">
        <Text className="text-text text-[21] font-bold tracking-wide">VSReacT Synth</Text>
        <Text className="text-muted text-[11] tracking-widest font-bold">8 VOICES  /  SINE</Text>
      </View>
      <View className="flex-row bg-panel border border-line rounded-xl px-4 h-[156] items-center justify-between">
        <ParamADSREnvelope
          attackId="attack" decayId="decay" sustainId="sustain" releaseId="release"
          width={260} height={102} label="AMPLITUDE ENVELOPE"
        />
        <ParamHardwareKnob paramId="cutoff" size={82} tickColor="#675F81" />
        <OutputMeter />
      </View>
      <View className="flex-1 flex-row items-center justify-between bg-panel border border-line rounded-xl px-3">
        <ParamPitchBend paramId="bend" height={102} label="PITCH" trackColor="#090812" thumbColor="#463D61" />
        <ParamModWheel paramId="mod" height={102} label="MOD" trackColor="#090812" thumbColor="#463D61" />
        <PianoKeyboard
          startNote={48} octaves={2} whiteKeyWidth={20} height={122}
          onNoteOn={(note) => native.call("synth:noteOn", { note })}
          onNoteOff={(note) => native.call("synth:noteOff", { note })}
        />
        <ParamKnob paramId="level" size={66} trackColor="#413856" />
      </View>
      <Text className="text-muted text-[13] text-center">
        Drag across the keys to play, or focus the keyboard and use arrows + Space.
      </Text>
    </View>
  );
}

render(
  <PostHogErrorBoundary fallback={<Text className="text-text p-6">The UI crashed — reopen the editor.</Text>}>
    <App />
  </PostHogErrorBoundary>,
);
