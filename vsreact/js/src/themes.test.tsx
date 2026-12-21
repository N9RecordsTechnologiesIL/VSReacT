import { afterEach, expect, test } from "bun:test";
import { useState } from "react";
import {
  configureTheme, skin, render, unmount, View, Text, Svg, SvgPath, Knob, Toggle, Slider,
  HardwareKnob, Crossfader, useParameter, tw,
} from "./index";
import { instrument, stealth, steel, ember, standard, ether, neon, blueprint, classic } from "./themes";

const host = globalThis as Record<string, any>;
const batches: any[][][] = [];
host.__vsreact_flush = (json: string) => batches.push(JSON.parse(json));
host.__vsreact_nativeCall = () => "null";
const send = (event: unknown) => host.__vsreact_dispatch(JSON.stringify(event));
const props = () => batches.flat().filter(([op]) => op === "setProps" || op === "patchProps");

afterEach(() => {
  unmount();
  configureTheme({ preset: classic });
  batches.length = 0;
});

for (const preset of [instrument, stealth, steel, ember, standard, ether, neon, blueprint]) {
  test(preset.name + " selects the native drawing path and shared utility tokens", () => {
    configureTheme({ preset });
    const values: number[] = [];
    const value = { value: 0.5, onChange: (v: number) => values.push(v) };
    render(<View>
      <Knob {...value} />
      <HardwareKnob {...value} />
      <Slider {...value} />
      <Slider {...value} vertical />
      <Crossfader {...value} />
      <Toggle on onChange={() => {}} />
    </View>);
    const images = props().filter(([, , p]) => p.src);
    expect(images).toHaveLength(preset.finish ? 6 : 0);
    expect(tw("text-text").style.color).toBe(preset.colors.text.toLowerCase());
    const nodeId = props().find(([, , p]) => p.listeners?.includes("drag"))![1];
    send({ kind: "event", type: "dragstart", nodeId, payload: {} });
    send({ kind: "event", type: "drag", nodeId, payload: { dy: -50, controlDy: -5 } });
    expect(values[0]).toBeCloseTo(0.525);
  });
}

test("changing presets clears old colors and refreshes unchanged host classes", () => {
  configureTheme({ preset: instrument, colors: { accent: "#123456", custom: "#654321" } });
  render(<View className="bg-accent" />);
  expect(skin().accent).toBe("#123456");
  configureTheme({ preset: standard });
  render(<View className="bg-accent" />);
  expect(skin().finish).toBeUndefined();
  expect(props().at(-1)![2].style.backgroundColor).toBe(standard.colors.accent.toLowerCase());
});

test("native gradients are preserved in both paints", () => {
  const paint = { gradientFrom: "#ff0000", gradientTo: "#0000ff" };
  render(<Svg viewBox="0 0 10 10"><SvgPath d="M0 0H10V10Z" fill={paint} stroke={paint} /></Svg>);
  const payload = props().find(([, , p]) => p.d)![2];
  expect(payload.fill).toEqual(paint);
  expect(payload.stroke).toEqual(paint);
});

test("one native action produces one commit for multiple linked updates", () => {
  function Group() {
    const [first, setFirst] = useState(0);
    const [second, setSecond] = useState(0);
    return <View onClick={() => { setFirst(1); setSecond(2); }}><Text>{first}</Text><Text>{second}</Text></View>;
  }
  render(<Group />);
  const nodeId = props().find(([, , p]) => p.listeners?.includes("click"))![1];
  batches.length = 0;
  send({ kind: "event", nodeId, type: "click" });
  expect(batches).toHaveLength(1);
  expect(batches[0].filter(([op]) => op === "setText")).toHaveLength(2);
});

test("linked parameter readouts update together without duplicate traffic", async () => {
  function Readout() {
    const { text } = useParameter("gain");
    return <Text>{text}</Text>;
  }
  render(<View><Readout /><Readout /></View>);
  const event = { kind: "native", name: "param", payload: { id: "gain", value: 0.3, text: "-2 dB" } };
  for (let i = 0; i < 40 && !batches.flat().some(op => op[2] === "-2 dB"); i++) {
    await new Promise(resolve => setTimeout(resolve, 5));
    send(event);
  }
  const updates = batches.filter(batch => batch.some(op => op[2] === "-2 dB"));
  expect(updates).toHaveLength(1);
  expect(updates[0].filter(op => op[2] === "-2 dB")).toHaveLength(2);
  batches.length = 0;
  send(event);
  expect(batches).toHaveLength(0);
});
