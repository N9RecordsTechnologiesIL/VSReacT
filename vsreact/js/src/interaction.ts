import type { KeyEventPayload } from "./primitives";

export const activateKeys = "Enter| ";
export const arrowKeys = "ArrowUp|ArrowRight|ArrowDown|ArrowLeft";
export const choiceKeys = arrowKeys + "|Home|End";
export const rangeKeys = choiceKeys + "|PageUp|PageDown";

export function pressable(action: () => void, disabled = false) {
  return disabled ? {} : {
    keyFilter: activateKeys,
    onClick: action,
    onKeyDown: (e: KeyEventPayload) => {
      if (e.key === " " || e.key === "Enter") action();
    },
  };
}

/** A group is a single Tab stop. Arrows change the selected item. */
export function choiceNavigation(index: number, count: number, select: (i: number) => void, disabled = false) {
  return disabled || count < 2 ? {} : {
    keyFilter: choiceKeys,
    onKeyDown: ({ key }: KeyEventPayload) => {
      switch (key) {
        case "ArrowRight":
        case "ArrowDown": select((index + 1) % count); break;
        case "ArrowLeft":
        case "ArrowUp": select((index + count - 1) % count); break;
        case "Home": select(0); break;
        case "End": select(count - 1); break;
      }
    },
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Web <input type="range"> keyboard model for a normalized control:
    arrows ±0.01 (shift = ±0.001 fine), PageUp/Down ±0.1, Home/End 0/1.
    Returns the new value, or null for keys the control doesn't own. */
export function sliderKeyTarget(value: number, e: KeyEventPayload): number | null {
  const step = e.shift ? 0.001 : 0.01;
  switch (e.key) {
    case "ArrowUp":
    case "ArrowRight":
      return clamp01(value + step);
    case "ArrowDown":
    case "ArrowLeft":
      return clamp01(value - step);
    case "PageUp":
      return clamp01(value + 0.1);
    case "PageDown":
      return clamp01(value - 0.1);
    case "Home":
      return 0;
    case "End":
      return 1;
    default:
      return null;
  }
}

export function rangeNavigation(value: number, change: (value: number) => void, disabled?: boolean, reset?: number) {
  return disabled ? {} : {
    keyFilter: reset === undefined ? rangeKeys : rangeKeys + "|0",
    onKeyDown: (e: KeyEventPayload) => {
      const target = e.key === "0" && reset !== undefined ? reset : sliderKeyTarget(value, e);
      if (target !== null) change(target);
    },
  };
}

export function padNavigation(x: number, y: number, change: (x: number, y: number) => void, disabled?: boolean) {
  return disabled ? {} : {
    keyFilter: arrowKeys,
    onKeyDown: (e: KeyEventPayload) => {
      const step = e.shift ? 0.001 : 0.01;
      const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
      const dy = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0;
      if (dx || dy) change(clamp01(x + dx), clamp01(y + dy));
    },
  };
}
