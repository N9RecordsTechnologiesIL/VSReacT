// Tooltip + Modal — the dialog kit, built on the overlay layer and
// onLayout. Both paint above everything via useOverlay.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, Text, type LayoutRect } from "./primitives";
import { useLayoutRect } from "./hooks";
import { useOverlay } from "./overlay";
import { skin } from "./theme";

export interface TooltipProps {
  /** The tip text. */
  label: string;
  /** Hover dwell before showing. Default 450ms. */
  delayMs?: number;
  /** Gap between the child and the tip. Default 6. */
  offset?: number;
  backgroundColor?: string;
  color?: string;
  /** Provide an independent keyboard focus target for a non-interactive child. */
  focusable?: boolean;
  children: ReactNode;
}

function Tip({ anchor, offset, label, backgroundColor, color }: {
  anchor: LayoutRect;
  offset: number;
  label: string;
  backgroundColor: string;
  color: string;
}) {
  const [viewport, measure] = useLayoutRect();
  const [box, measureBox] = useLayoutRect();
  const s = skin();
  const themed = s.name !== "classic";
  const below = anchor.y + anchor.height + offset;
  const edge = 4;
  const width = box?.width ?? 0;
  const height = box?.height ?? 0;
  const x = themed ? anchor.x + (anchor.width - width) / 2 : anchor.x;
  const left = viewport ? Math.max(edge, Math.min(x, viewport.width - width - edge)) : x;
  const y = viewport && below + height > viewport.height - edge ? anchor.y - offset - height : below;
  const top = viewport ? Math.max(edge, Math.min(y, viewport.height - height - edge)) : y;

  return (
    <View className="absolute inset-0 pointer-events-none" onLayout={measure}>
      <View
        onLayout={measureBox}
        className={themed ? "absolute border px-[10] py-[7]" : "absolute rounded-md border px-2 py-[4]"}
        style={{
          maxWidth: viewport ? Math.max(0, Math.min(280, viewport.width - edge * 2)) : 280,
          backgroundColor, borderColor: "#ffffff30",
          // Measure from the origin so a trigger near the right edge never
          // squeezes a long label to a single character per line.
          ...(themed ? {
            left: 0, top: 0, translateX: left, translateY: top,
            opacity: viewport && box ? 1 : 0, borderRadius: s.radius,
          } : { left, top }),
        }}
      >
        <Text className="text-[12]" style={{ color }}>{label}</Text>
      </View>
    </View>
  );
}

/** Hover help that stays in the editor and never covers the pointer target. */
export function Tooltip({
  label,
  delayMs = 450,
  offset = 6,
  backgroundColor,
  color,
  focusable,
  children,
}: TooltipProps) {
  const [rect, onLayout] = useLayoutRect();
  const [visible, setVisible] = useState(false);
  const overlay = useOverlay();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useRef(false);
  const s = skin();
  const cancel = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => {
    if (!visible || rect === null) {
      overlay.hide();
      return;
    }

    overlay.show(
      <Tip anchor={rect} offset={offset} label={label}
        backgroundColor={backgroundColor ?? (s.name === "classic" ? "#20241F" : s.text)}
        color={color ?? (s.name === "classic" ? "#d4d4d8" : s.background)} />,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rect, label, offset, backgroundColor, color, s]);

  useEffect(() => cancel, []);

  return (
    <View
      onLayout={onLayout}
      onFocus={focusable ? () => {
        cancel();
        focused.current = true;
        setVisible(true);
      } : undefined}
      onBlur={focusable ? () => {
        focused.current = false;
        setVisible(false);
      } : undefined}
      keyFilter={focusable && visible ? "Escape" : undefined}
      onKeyDown={focusable && visible ? ({ key }) => {
        if (key === "Escape") setVisible(false);
      } : undefined}
      onMouseEnter={() => {
        cancel();
        if (!focused.current) timer.current = setTimeout(() => {
          timer.current = null;
          setVisible(true);
        }, delayMs);
      }}
      onMouseLeave={() => {
        cancel();
        if (!focused.current) setVisible(false);
      }}
    >
      {children}
    </View>
  );
}

export interface ModalProps {
  open: boolean;
  /** Called when the backdrop is pressed or Escape dismisses the dialog. */
  onClose: () => void;
  title?: string;
  width?: number;
  backgroundColor?: string;
  backdropColor?: string;
  children: ReactNode;
}

/** A centered dialog over a click-away backdrop — confirms, settings,
    about boxes. Content is yours; the chrome is minimal. */
export function Modal({
  open,
  onClose,
  title,
  width = 320,
  backgroundColor,
  backdropColor = "#000000B0",
  children,
}: ModalProps) {
  const overlay = useOverlay();
  const s = skin();

  useEffect(() => {
    if (!open) {
      overlay.hide();
      return;
    }

    overlay.show(
      <View
        className="absolute inset-0 items-center justify-center"
        style={{ backgroundColor: backdropColor }}
        modal onDismiss={onClose} onClick={onClose}
      >
        {/* swallow clicks inside the panel so they don't reach the backdrop */}
        <View
          className="rounded-xl border p-5 gap-3 shadow-xl overflow-y-scroll"
          style={{
            width, maxWidth: "96%", maxHeight: "96%",
            backgroundColor: backgroundColor ?? (s.name === "classic" ? "#1C201B" : s.panel),
            borderColor: s.line, borderRadius: s.name === "classic" ? 12 : s.radius,
          }}
          onClick={() => {}}
        >
          {title !== undefined ? (
            <Text className="text-text text-[16] font-bold tracking-wide">{title}</Text>
          ) : null}
          {children}
        </View>
      </View>,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, title, width, backgroundColor, backdropColor, children, onClose, s]);

  return null;
}
