// {{PRODUCT_NAME}} — the UI. Edit, `bun run build`, and the plugin
// hot-reloads. Docs: https://vsreact.n9records.com/docs

import { render, configureTheme, ThemePanel, View, Text, ParamKnob } from "@vsreact/core";
import { {{THEME}} as preset } from "@vsreact/core/themes";
{{#IF_POSTHOG}}
import { posthog, useEditorSession, PostHogErrorBoundary } from "@vsreact/posthog";
{{/IF_POSTHOG}}

// Swap the named import to change the whole editor. Only the selected artwork ships.
configureTheme({ preset });
{{#IF_POSTHOG}}

posthog.init({ defaultProperties: { plugin: "{{SLUG}}" } });
{{/IF_POSTHOG}}

function App() {
{{#IF_POSTHOG}}
  useEditorSession();

{{/IF_POSTHOG}}
  return (
    <ThemePanel className="items-center justify-center p-4">
      <View
        className="rounded-2xl border border-line bg-panel w-full px-5 py-5 gap-4 items-center"
        style={{ borderRadius: preset.radius, shadowColor: "#00000038", shadowRadius: 9, shadowOffsetY: 3 }}
      >
        <View className="flex-row items-center gap-2">
          <View className="w-[8] h-[8] rounded-full bg-accent" />
          <Text className="text-text text-[16] font-bold tracking-wide truncate">
            {"{{PRODUCT_NAME}}".toUpperCase()}
          </Text>
        </View>

        <View className="flex-row gap-10">
          <ParamKnob paramId="gain" size={88} />
          <ParamKnob paramId="pan" size={88} bipolar />
        </View>

        <Text className="text-muted text-[13] text-center">
          Shift for fine adjustments  ·  Double-click to reset
        </Text>
      </View>
    </ThemePanel>
  );
}

// Reaching past the built-ins? The three APIs custom UIs lean on:
//  - useParamGestures(handle)  — drag/reset/wheel handlers (with the
//    automation begin/end bracket) for invisible hit zones over your art
//  - registerImage(src)        — intern a big image natively; the bridge
//    carries a short handle instead of megabytes of base64
//  - normalizedToNatural(v, p) — real units from the handle's host range,
//    so nothing mirrors the APVTS in TS
// Guide: https://vsreact.n9records.com/docs/reference-art

{{#IF_POSTHOG}}
render(
  <PostHogErrorBoundary fallback={<Text className="text-text p-6">The UI crashed — reopen the editor.</Text>}>
    <App />
  </PostHogErrorBoundary>,
);
{{/IF_POSTHOG}}
{{#IF_NO_POSTHOG}}
render(<App />);
{{/IF_NO_POSTHOG}}
