import { useState } from "react";
import { View, Text, type LayoutRect } from "./primitives";
import { useLayoutRect } from "./hooks";
import { activateKeys, choiceKeys, choiceNavigation } from "./interaction";
import { skin } from "./theme";

const ROW = 30;
const EDGE = 4;
const OVERSCAN = 6;
const INSET = EDGE + 1; // scroll padding plus panel border

export function menuBounds(anchor: LayoutRect, viewport: LayoutRect | null, requested: number) {
  const below = anchor.y + anchor.height + EDGE;
  if (!viewport) return { left: anchor.x, top: below, width: anchor.width, height: requested };
  const width = Math.min(anchor.width, Math.max(0, viewport.width - EDGE * 2));
  const left = Math.max(EDGE, Math.min(anchor.x, viewport.width - width - EDGE));
  const bottom = Math.max(EDGE, Math.min(below, viewport.height - EDGE));
  const top = Math.max(EDGE, Math.min(anchor.y - EDGE, viewport.height - EDGE));
  const spaceBelow = viewport.height - bottom - EDGE;
  const spaceAbove = top - EDGE;
  const up = requested > spaceBelow && spaceAbove > spaceBelow;
  const height = Math.max(0, Math.min(requested, up ? spaceAbove : spaceBelow));
  return { left, top: up ? top - height : bottom, width, height };
}

interface MenuProps {
  anchor: LayoutRect;
  options: string[];
  current: number;
  onPick: (i: number) => void;
  onClose: () => void;
  maxHeight: number;
  background: string;
  accent: string;
  text: string;
  selectedText: string;
  factoryCount?: number;
}

/** One focus target for a long menu. Moving the cursor previews a choice
    without writing host automation until it is confirmed. */
export function ChoiceMenu({
  anchor, options, current, onPick, onClose, maxHeight, background, accent, text, selectedText, factoryCount,
}: MenuProps) {
  const [viewport, measure] = useLayoutRect();
  const [cursor, move] = useState(Math.max(0, current));
  const index = Math.min(cursor, options.length - 1);
  const s = skin();
  const contentHeight = Math.max(1, options.length) * ROW;
  const bounds = menuBounds(anchor, viewport, Math.min(maxHeight, contentHeight + 2 * INSET));
  const visible = Math.max(1, bounds.height - 2 * INSET);
  const maxScroll = Math.max(0, contentHeight - visible);
  const page = Math.max(1, Math.floor(visible / ROW));
  const [wheelOffset, setWheelOffset] = useState<number | null>(null);
  const centered = (index + 0.5) * ROW - visible / 2;
  const scroll = Math.max(0, Math.min(maxScroll, wheelOffset ?? centered));
  const virtual = options.length > 32;
  const first = virtual ? Math.max(0, Math.floor(scroll / ROW) - OVERSCAN) : 0;
  const end = virtual ? Math.min(options.length, Math.ceil((scroll + visible) / ROW) + OVERSCAN) : options.length;
  const preview = (i: number) => {
    setWheelOffset(null);
    move(i);
  };
  const arrows = choiceNavigation(index, options.length, preview);
  // Native wheel scrolling keeps the content's full height. Its reported
  // rect is scroll-adjusted, so only update the React window near its edges.
  const trackWindow = (rect: LayoutRect) => {
    const next = Math.max(0, Math.min(maxScroll, Math.round(bounds.top) + INSET - rect.y));
    if (Math.abs(next - scroll) < 1) return;
    if (Math.abs(next - scroll) >= ROW * OVERSCAN / 2 ||
        (wheelOffset === null && (index * ROW < next || (index + 1) * ROW > next + visible))) {
      setWheelOffset(next);
    }
  };

  return (
    <View className="absolute inset-0" onLayout={measure} onClick={onClose} onDismiss={onClose}>
      <View
        className="absolute rounded-lg border shadow-lg overflow-hidden"
        style={{ ...bounds, borderRadius: s.radius, backgroundColor: background, borderColor: s.line }}
        keyFilter={choiceKeys + "|" + activateKeys + "|PageDown|PageUp"}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            if (index >= 0) onPick(index);
          } else if (e.key === "PageDown") preview(Math.min(options.length - 1, index + page));
          else if (e.key === "PageUp") preview(Math.max(0, index - page));
          else arrows.onKeyDown?.(e);
        }}
        onClick={() => {}}
      >
        <View className="flex-1 overflow-y-scroll p-[4]" scrollTop={scroll}>
          <View style={{ height: contentHeight, flexShrink: 0 }} onLayout={maxScroll > 0 ? trackWindow : undefined}>
            {options.slice(first, end).map((option, offset) => {
              const i = first + offset;
              const color = i === index ? selectedText : text;
              return (
                <View
                  key={i}
                  className={`absolute left-0 right-0 flex-row items-center gap-1 px-2 cursor-pointer ${i === index ? "" : "hover:bg-accent/15"}`}
                  style={{
                    top: i * ROW, height: ROW, borderRadius: Math.min(7, s.radius),
                    backgroundColor: i === index ? accent : i === current ? s.track : "#00000000",
                  }}
                  onClick={() => onPick(i)}
                >
                  <Text className="flex-1 truncate text-[13] font-medium" style={{ color }}>{option}</Text>
                  {factoryCount !== undefined && (
                    <Text className="text-[10]" style={{ color }}>
                      {i < factoryCount ? "Factory" : "User"}
                    </Text>
                  )}
                </View>
              );
            })}
            {!options.length && <Text className="px-2 py-2 text-[12]" style={{ color: text }}>No presets yet</Text>}
          </View>
        </View>
      </View>
    </View>
  );
}
