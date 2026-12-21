// Presets, the JS half. Pairs with vsreact::PresetManager on the C++ side
// (chain its handleNativeCall in RootOptions::onNativeCall and attach() the
// RootView) — see that header for the preset:* protocol. usePresets is the
// headless hook; <PresetBrowser> is the strip every plugin header has:
// prev/next arrows, the current name (asterisk when edited) opening a menu,
// and save.

import { useCallback, useEffect, useState } from "react";
import { Text, TextInput, View } from "./primitives";
import { native } from "./native";
import { useNativeEvent, useLayoutRect } from "./hooks";
import { useOverlay } from "./overlay";
import { Modal } from "./popover";
import { pressable } from "./interaction";
import { ChoiceMenu } from "./menu";
import { Button, keyFace } from "./button";
import { accentColor as themeAccent, skin } from "./theme";

export interface PresetInfo {
  name: string;
  /** Compiled into the plugin; read-only from the UI. */
  factory: boolean;
}

export interface PresetState {
  presets: PresetInfo[];
  /** "" when nothing is loaded. */
  current: string;
  /** A parameter moved since the last load/save. */
  dirty: boolean;
  load: (name: string) => void;
  save: (name: string) => void;
  remove: (name: string) => void;
  next: () => void;
  prev: () => void;
}

const EMPTY: { presets: PresetInfo[]; current: string; dirty: boolean } = {
  presets: [],
  current: "",
  dirty: false,
};

/** Live preset state + actions. All state lives on the C++ side; the hook
    just mirrors the "preset" event, so any number of components agree. */
export function usePresets(): PresetState {
  const [state, setState] = useState(() => {
    const initial = native.call("preset:list");
    return initial && Array.isArray(initial.presets)
      ? { presets: initial.presets, current: String(initial.current ?? ""), dirty: !!initial.dirty }
      : EMPTY;
  });

  useNativeEvent("preset", (payload) => {
    if (payload && Array.isArray(payload.presets))
      setState({
        presets: payload.presets,
        current: String(payload.current ?? ""),
        dirty: !!payload.dirty,
      });
  });

  return {
    ...state,
    load: useCallback((name: string) => void native.call("preset:load", { name }), []),
    save: useCallback((name: string) => void native.call("preset:save", { name }), []),
    remove: useCallback((name: string) => void native.call("preset:delete", { name }), []),
    next: useCallback(() => void native.call("preset:next"), []),
    prev: useCallback(() => void native.call("preset:prev"), []),
  };
}

export interface PresetBrowserProps {
  width?: number;
  accentColor?: string;
  textColor?: string;
  backgroundColor?: string;
  borderColor?: string;
}

function saveProblem(name: string, presets: PresetInfo[]) {
  if (!name) return "Enter a preset name.";
  if (name.length > 64) return "Use up to 64 characters.";
  if (/[\\/:*?"<>|]/.test(name)) return "Remove the file name punctuation.";
  const normalized = name.toLowerCase();
  if (presets.some((p) => p.factory && p.name.toLowerCase() === normalized))
    return "That name belongs to a factory preset.";
  return "";
}

/** The header preset strip: ◀ [ name* ▾ ] ▶ [save]. Purely a view over
    usePresets — drop it anywhere; several instances stay in sync. */
export function PresetBrowser({
  width = 240,
  accentColor = themeAccent(),
  textColor = skin().text,
  backgroundColor = skin().well,
  borderColor = skin().line,
}: PresetBrowserProps) {
  const presets = usePresets();
  const s = skin();
  const overlay = useOverlay();
  const [rect, onLayout] = useLayoutRect();
  const [menuOpen, setMenuOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [error, setError] = useState("");
  const name = saveName.trim();
  const problem = saveOpen ? saveProblem(name, presets.presets) : "";
  const normalized = name.toLowerCase();
  const existing = saveOpen && presets.presets.some((p) => !p.factory && p.name.toLowerCase() === normalized);
  const openSave = () => {
    setError("");
    setSaveName(presets.presets.some((p) => p.name === presets.current && !p.factory) ? presets.current : "");
    setSaveOpen(true);
  };
  const submit = (value: string) => {
    const target = value.trim();
    if (saveProblem(target, presets.presets)) return;
    if (native.call("preset:save", { name: target })?.ok) setSaveOpen(false);
    else setError("Could not save. Check the preset folder.");
  };

  useEffect(() => {
    if (!menuOpen || rect === null) {
      overlay.hide();
      return;
    }

    const factory = presets.presets.filter((p) => p.factory);
    const user = presets.presets.filter((p) => !p.factory);
    const options = [...factory, ...user].map((p) => p.name);
    overlay.show(
      <ChoiceMenu
        anchor={rect} options={options} current={options.indexOf(presets.current)}
        onPick={(i) => { presets.load(options[i]); setMenuOpen(false); }}
        onClose={() => setMenuOpen(false)}
        maxHeight={244} background={s.panel} accent={accentColor}
        text={textColor} selectedText={s.onAccent} factoryCount={factory.length}
      />,
    );
  }, [menuOpen, rect, presets.presets, presets.current, presets.load, accentColor, textColor, s]);

  const arrow = (glyph: string, onClick: () => void) => (
    <View
      className={presets.presets.length ? "w-[28] items-center justify-center cursor-pointer hover:bg-accent/10" : "w-[28] items-center justify-center opacity-40"}
      style={{ backgroundColor: s.panel, ...keyFace(false) }}
      {...pressable(onClick, !presets.presets.length)}
    >
      <Text className="text-[11]" style={{ color: textColor }}>
        {glyph}
      </Text>
    </View>
  );

  return (
    <View className="flex-row items-stretch border overflow-hidden" style={{ borderColor, backgroundColor, borderRadius: s.radius, height: 30 }}>
      {arrow("◀", presets.prev)}
      <View
        className="flex-row items-center justify-center gap-1 cursor-pointer border-l border-r px-2 hover:bg-accent/10"
        style={{ width, borderColor }}
        onLayout={onLayout}
        {...pressable(() => setMenuOpen((open) => !open))}
      >
        <Text className="flex-1 truncate text-center text-[12]" style={{ color: textColor, opacity: presets.current ? 1 : 0.75 }}>
          {(presets.current || "— no preset —") + (presets.dirty ? " *" : "")}
        </Text>
        <Text className="text-[10]" style={{ color: textColor, opacity: 0.78 }}>
          ▾
        </Text>
      </View>
      {arrow("▶", presets.next)}
      <View
        className="items-center justify-center px-2 cursor-pointer border-l hover:bg-accent/10"
        style={{ borderColor, backgroundColor: s.panel, ...keyFace(false) }}
        {...pressable(openSave)}
      >
        <Text className="text-[10] font-bold tracking-widest" style={{ color: accentColor }}>
          SAVE
        </Text>
      </View>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save preset" width={300}>
        <View className="gap-3 p-1">
          <TextInput
            value={saveName}
            placeholder="Preset name"
            onChange={(value) => { setSaveName(value); setError(""); }}
            onSubmit={submit}
            className="border h-[36] px-2 text-[14] focus:border-accent"
            style={{ borderColor, borderRadius: s.radius, color: textColor, backgroundColor: s.well }}
          />
          <Text className="text-[12]" style={{ color: error || (name && problem) ? s.danger : textColor }}>
            {error || problem || (existing ? "This will replace your saved preset." : "New user preset")}
          </Text>
          <View className="flex-row justify-end gap-2">
            <Button label="Cancel" size="sm" variant="ghost" onClick={() => setSaveOpen(false)} />
            <Button
              label={existing ? "Replace" : "Save"}
              size="sm"
              accentColor={accentColor}
              disabled={!!problem}
              onClick={() => submit(saveName)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
