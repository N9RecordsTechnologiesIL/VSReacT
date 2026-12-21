import { afterEach, expect, test } from "bun:test";
import { Button, Checkbox, NumberBox, RadioGroup, configureTheme, render, unmount } from "./index";
import { ChoiceMenu } from "./menu";
import { classic, steel, standard } from "./themes";

const ops: any[][] = [];
const host = globalThis as Record<string, any>;
host.__vsreact_flush = (json: string) => ops.push(...JSON.parse(json));
host.__vsreact_nativeCall = () => "null";

afterEach(() => {
  unmount();
  configureTheme({ preset: classic });
  ops.length = 0;
});

const listeners = (name: string) => ops
  .filter(([type, , p]) => type === "setProps" && p.listeners?.includes(name))
  .map(([, id]) => id);
const send = (nodeId: number, type: string, payload = {}) =>
  host.__vsreact_dispatch(JSON.stringify({ kind: "event", nodeId, type, payload }));
async function until(ready: () => boolean) {
  const deadline = Date.now() + 2000;
  while (!ready() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
  expect(ready()).toBe(true);
}

test("native caps and indicators use the selected materials", () => {
  configureTheme({ preset: steel });
  render(<>
    <Checkbox checked onChange={() => {}} />
    <Button label="Apply" lit onClick={() => {}} />
  </>);
  expect(ops.some(([op, , p]) => op === "setProps" && p.style?.backgroundColor === steel.colors.screen
    && p.style.backgroundLayers?.length)).toBe(true);
  expect(ops.some(([op, , p]) => op === "setProps" && p.stroke === steel.colors.readout)).toBe(true);
  expect(ops.some(([op, , p]) => op === "setProps" && p.style?.gradientVia === steel.colors.readout)).toBe(true);
  unmount();
  ops.length = 0;
  configureTheme({ preset: standard });
  render(<Checkbox checked onChange={() => {}} />);
  expect(ops.some(([op, , p]) => op === "setProps" && p.stroke === standard.colors.onAccent)).toBe(true);
});

test("numeric stepper keys reach off-grid endpoints and preserve the host default", () => {
  const events: Array<string | number> = [];
  render(<NumberBox value={9} step={3} min={0} max={10} defaultValue={5.5} steppers
    onBegin={() => events.push("start")} onChange={v => events.push(v)} onEnd={() => events.push("end")} />);
  send(listeners("click")[1], "click");
  send(listeners("dblclick")[0], "dblclick");
  expect(events).toEqual(["start", 10, "end", "start", 5.5, "end"]);
});

test("a numeric gesture emits one write per value and ends when its page unmounts", async () => {
  const events: Array<string | number> = [];
  render(<NumberBox value={31} onBegin={() => events.push("start")}
    onChange={v => events.push(v)} onEnd={() => events.push("end")} />);
  const id = listeners("drag")[0];
  send(id, "dragstart");
  for (const dy of [-3, -4, -5, -6, -7]) send(id, "drag", { dy });
  unmount();
  await until(() => events.includes("end"));
  expect(events).toEqual(["start", 32, 33, "end"]);
});

test("a repeated radio selection does not create a host edit", () => {
  const chosen: number[] = [];
  render(<RadioGroup horizontal options={["OFF", "2×", "4×"]} index={1} onChange={i => chosen.push(i)} />);
  send(listeners("click")[1], "click");
  send(listeners("keydown")[0], "keydown", { key: "ArrowRight" });
  expect(chosen).toEqual([2]);
});

test("a large preset menu keeps a bounded native tree and scrolls to the right indices", async () => {
  const chosen: number[] = [];
  render(<ChoiceMenu anchor={{ x: 0, y: 0, width: 180, height: 30 }} current={0}
    options={Array.from({ length: 10000 }, (_, i) => "Preset " + i)} maxHeight={190}
    onPick={i => chosen.push(i)} onClose={() => {}} background="#151515" accent="#eeeeee"
    text="#ffffff" selectedText="#111111" />);
  expect(ops.filter(op => op[0] === "create").length).toBeLessThan(100);
  expect(listeners("mouseenter")).toHaveLength(0);
  const body = ops.find(([op, , p]) => op === "setProps" && p.style?.height === 300000)?.[1];
  // JUCE reports the scroll-adjusted origin of the content inside the border and padding.
  send(body, "layout", { x: 5, y: 39 - 500 * 30, width: 170, height: 300000 });
  await until(() => ops.some(([op, , text]) => op === "setText" && text === "Preset 500"));
  const target = listeners("keydown")[0];
  send(target, "keydown", { key: "End" });
  await until(() => ops.some(([op, , text]) => op === "setText" && text === "Preset 9999"));
  send(target, "keydown", { key: "Enter" });
  expect(chosen).toEqual([9999]);
});
