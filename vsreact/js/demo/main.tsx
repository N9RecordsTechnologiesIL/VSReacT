// A standalone control surface. No APVTS or native handlers required.
import { useState } from "react";
import { render, View, Text, TextInput, Button, Knob, Segmented, Slider, configureTheme } from "../src";

configureTheme({
  colors: {
    background: "#0A0B0A", panel: "#141714", line: "#30372E",
    accent: "#C6F135", text: "#E8EAE6", muted: "#B4BCAC",
  },
});

const skins = ["arc", "instrument", "steel"] as const;

function App() {
  const [name, setName] = useState("");
  const [value, setValue] = useState(0.65);
  const [skin, setSkin] = useState(1);
  const reset = () => { setName(""); setValue(0.65); setSkin(1); };
  return (
    <View className="w-full h-full bg-background p-4 overflow-y-scroll gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-text text-[20] font-bold">Control preview</Text>
        <Button label="Reset" variant="outline" onClick={reset} />
      </View>
      <View className="rounded-xl bg-panel border border-line p-4 items-center gap-4">
        <Segmented options={["Arc", "Instrument", "Steel"]} index={skin} onChange={setSkin} />
        <Knob variant={skins[skin]} value={value} defaultValue={0.65} size={100}
          label={name.trim() || "MIX"} text={Math.round(value * 100) + "%"} onChange={setValue} />
        <Slider width={230} value={value} onChange={setValue} defaultValue={0.65} />
        <TextInput
          className="w-[230] h-[36] rounded-md bg-background border border-line focus:border-accent px-3 text-text text-sm"
          placeholder="Control label" value={name} onChange={setName}
        />
      </View>
      <Text className="text-muted text-center text-[13]">The knob and slider share one value.</Text>
    </View>
  );
}

render(<App />);
