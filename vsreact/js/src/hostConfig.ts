// react-reconciler host config (mutation mode). React commits become batched
// mutation ops; event props become handler-registry entries + listener lists.

import { DefaultEventPriority } from "react-reconciler/constants";
import { queueOp, flushOps, setHandlers, removeHandlers, type EventHandler } from "./bridge";
import { commitProps, releaseNode } from "./transitions";
import { skin, type ControlSkin } from "./theme";
import { tw, type Style } from "./tw";

export interface Instance {
  id: number;
  type: string;
  theme?: ControlSkin;
}

export type TextInstance = Instance;

let nextId = 1;

const hostTypes: Record<string, string> = {
  "vs-view": "view",
  "vs-text": "text",
  "vs-image": "image",
  "vs-textinput": "textinput",
  "vs-native": "native",
  "vs-svg": "svg",
  "vs-svgpath": "svgpath",
  "vs-canvas": "canvas",
};

const eventPropNames: Record<string, string> = {
  onClick: "click",
  onDismiss: "dismiss",
  onDoubleClick: "dblclick",
  onWheel: "wheel",
  onMouseEnter: "mouseenter",
  onMouseLeave: "mouseleave",
  onMouseDown: "mousedown",
  onMouseUp: "mouseup",
  onMouseMove: "mousemove",
  onKeyDown: "keydown",
  onKeyUp: "keyup",
  onDragStart: "dragstart",
  onDrag: "drag",
  onDragEnd: "dragend",
  onLayout: "layout",
  onChange: "change",
  onSubmit: "submit",
  onFocus: "focus",
  onBlur: "blur",
};

const noHandlers = new Map<string, EventHandler>();

function normalizeProps(props: Record<string, unknown>): {
  payload: Record<string, unknown>;
  handlers: Map<string, EventHandler>;
} {
  const payload: Record<string, unknown> = {};
  let handlers: Map<string, EventHandler> | undefined;

  const resolved = typeof props.className === "string" ? tw(props.className) : { style: {} };
  payload.style = props.style ? { ...resolved.style, ...(props.style as Style) } : resolved.style;
  if (resolved.hoverStyle) payload.hoverStyle = resolved.hoverStyle;
  if (resolved.activeStyle) payload.activeStyle = resolved.activeStyle;
  if (resolved.focusStyle) payload.focusStyle = resolved.focusStyle;

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || key === "children" || key === "className" || key === "style")
      continue;

    const eventType = eventPropNames[key];

    if (eventType && typeof value === "function") {
      (handlers ??= new Map()).set(eventType, value as EventHandler);
      continue;
    }

    // SVG gradient descriptors are data, not React children or event handlers.
    if ((typeof value !== "function" && typeof value !== "object") ||
        ((key === "fill" || key === "stroke") && value && typeof value === "object"))
      payload[key] = value;
  }

  if (handlers) payload.listeners = Array.from(handlers.keys());

  return { payload, handlers: handlers ?? noHandlers };
}

function applyProps(instance: Instance, props: Record<string, unknown>): void {
  instance.theme = skin();
  const { payload, handlers } = normalizeProps(props);
  setHandlers(instance.id, handlers);
  // The transition engine queues the op — tweened when the style asks for it.
  commitProps(instance.id, payload);
}

export const hostConfig = {
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: true,
  supportsMicrotasks: true,
  scheduleMicrotask: (fn: () => void) => queueMicrotask(fn),
  scheduleTimeout: (fn: (...args: unknown[]) => void, delay?: number) => setTimeout(fn, delay),
  cancelTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  noTimeout: -1 as const,

  getRootHostContext: () => ({}),
  getChildHostContext: (parent: object) => parent,
  getPublicInstance: (instance: Instance) => instance,
  prepareForCommit: () => null,
  resetAfterCommit: () => flushOps(),
  shouldSetTextContent: () => false,

  createInstance(type: string, props: Record<string, unknown>): Instance {
    const hostType = hostTypes[type];
    if (!hostType) throw new Error(`Unknown VSReacT element <${type}>`);

    const instance: Instance = { id: nextId++, type: hostType };
    queueOp(["create", instance.id, hostType]);
    applyProps(instance, props);
    return instance;
  },

  createTextInstance(text: string): TextInstance {
    const instance: TextInstance = { id: nextId++, type: "rawtext" };
    queueOp(["create", instance.id, "rawtext"]);
    queueOp(["setText", instance.id, text]);
    return instance;
  },

  appendInitialChild: (parent: Instance, child: Instance) =>
    queueOp(["appendChild", parent.id, child.id]),
  appendChild: (parent: Instance, child: Instance) =>
    queueOp(["appendChild", parent.id, child.id]),
  appendChildToContainer: (_container: unknown, child: Instance) =>
    queueOp(["appendChild", 0, child.id]),
  insertBefore: (parent: Instance, child: Instance, before: Instance) =>
    queueOp(["insertBefore", parent.id, child.id, before.id]),
  insertInContainerBefore: (_container: unknown, child: Instance, before: Instance) =>
    queueOp(["insertBefore", 0, child.id, before.id]),
  removeChild: (parent: Instance, child: Instance) =>
    queueOp(["removeChild", parent.id, child.id]),
  removeChildFromContainer: (_container: unknown, child: Instance) =>
    queueOp(["removeChild", 0, child.id]),

  finalizeInitialChildren: () => false,

  // React handles child placement and text separately. Skip native prop work
  // for unchanged wrappers, but refresh handlers and utilities on theme swaps.
  prepareUpdate(instance: Instance, _type: string, prev: Record<string, unknown>, next: Record<string, unknown>) {
    if (instance.theme !== skin()) return true;
    for (const key in next)
      if (key !== "children" && prev[key] !== next[key]) return true;
    for (const key in prev)
      if (key !== "children" && !(key in next)) return true;
    return null;
  },

  commitUpdate(
    instance: Instance,
    _updatePayload: unknown,
    _type: string,
    _prevProps: Record<string, unknown>,
    nextProps: Record<string, unknown>,
  ): void {
    applyProps(instance, nextProps);
  },

  commitTextUpdate(instance: TextInstance, _oldText: string, newText: string): void {
    queueOp(["setText", instance.id, newText]);
  },

  clearContainer: () => queueOp(["clearContainer"]),

  detachDeletedInstance(instance: Instance): void {
    removeHandlers(instance.id);
    releaseNode(instance.id);
  },

  getCurrentEventPriority: () => DefaultEventPriority,
  getInstanceFromNode: () => null,
  getInstanceFromScope: () => null,
  beforeActiveInstanceBlur: () => {},
  afterActiveInstanceBlur: () => {},
  prepareScopeUpdate: () => {},
  preparePortalMount: () => {},
};
