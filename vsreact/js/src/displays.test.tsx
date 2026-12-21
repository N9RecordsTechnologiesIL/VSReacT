import { afterEach, beforeEach, expect, test } from "bun:test";
import { render, unmount, configureTheme, Bars, Waveform, Meter, PianoKeyboard, ParamPitchBend, biquadMagnitudeDb, pushRolling } from "./index";
import { classic, instrument, neon } from "./themes";

const ops: any[][] = [];
const calls: Array<[string, number]> = [];
const bridge = globalThis as Record<string, any>;

beforeEach(() => {
  unmount();
  ops.length = 0;
  calls.length = 0;
  bridge.__vsreact_flush = (json: string) => ops.push(...JSON.parse(json));
  bridge.__vsreact_nativeCall = (name: string, args: string) => {
    if (name === "param:get") return JSON.stringify({ value: 0.5 });
    calls.push([name, JSON.parse(args)?.value]);
    return "null";
  };
});

afterEach(() => {
  unmount();
  configureTheme({ preset: classic });
});

function send(listener: string, payload = {}) {
  const nodeId = ops.find(op => op[0] === "setProps" && op[2]?.listeners?.includes(listener))?.[1];
  expect(nodeId).toBeDefined();
  bridge.__vsreact_dispatch(JSON.stringify({ kind: "event", nodeId, type: listener, payload }));
}

test("themed panel uses a calibrated needle or LED scale, compact strips retain their geometry", () => {
  configureTheme({ preset: instrument });
  render(<Meter value={0.5} />);
  expect(ops.some(op => op[2]?.viewBox === "0 0 220 112")).toBe(true);
  configureTheme({ preset: neon });
  render(<Meter value={0.5} />);
  expect(ops.some(op => op[2]?.viewBox === "0 0 192 28")).toBe(true);
  render(<Meter value={0.5} reverse length={120} />);
  expect(ops.some(op => op[2]?.style?.top === 0 && op[2]?.style?.height === 60)).toBe(true);
});

test("spectrum geometry is bounded by screen resolution rather than the number of bins", () => {
  configureTheme({ preset: neon });
  render(<Bars width={128} values={new Array(8192).fill(0.5)} />);
  expect(ops.filter(op => op[0] === "create").length).toBeLessThan(10);
  const paths = ops.filter(op => typeof op[2]?.d === "string").map(op => op[2].d);
  expect(paths.length).toBeGreaterThan(1);
  for (const path of paths) expect(path.split("M").length).toBeLessThan(130);
});

test("scope decimation preserves both positive and negative transients", () => {
  configureTheme({ preset: neon });
  const data = new Array(8192).fill(0);
  data[21] = -1;
  data[22] = 1;
  render(<Waveform values={data} width={128} height={60} />);
  expect(ops.some(op => op[2]?.d?.includes("M 0 58 V 2 "))).toBe(true);
});

test("glissando follows actual root position, even when starting at the edge of a key", () => {
  const notes: number[] = [];
  render(<PianoKeyboard startNote={48} whiteKeyWidth={24} onNoteOn={n => notes.push(n)} />);
  send("layout", { x: 80, y: 100, width: 360, height: 96 });
  send("mousedown");
  send("drag", { x: 105, y: 180, dx: 2, dy: 1 });
  expect(notes).toEqual([48, 50]);
});

test("crossing the pitch wheel centre does not split a host gesture, blur resets exactly once", () => {
  render(<ParamPitchBend paramId="bend" height={100} />);
  send("dragstart");
  send("drag", { dy: -25 });
  send("drag", { dy: 0 });
  send("drag", { dy: 25 });
  send("blur");
  send("dragend");
  expect(calls.map(c => c[0])).toEqual(["param:begin", "param:set", "param:set", "param:set", "param:set", "param:end"]);
  expect(calls.filter(c => c[0] === "param:set").map(c => c[1])).toEqual([0.75, 0.5, 0.25, 0.5]);
});

test("a narrow bass peak at a high host rate retains its gain", () => {
  expect(biquadMagnitudeDb({ type: "peak", freq: 20, q: 16, gainDb: 9 }, 20, 192000)).toBeCloseTo(9, 3);
});

test("a rolling buffer can be disabled without retaining a sample", () => {
  expect(pushRolling([1, 2], 3, 0)).toEqual([]);
});
