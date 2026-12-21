// Run after render-controls.py. A standalone plugin cannot request files from
// the website. Put the WebP images in an optional, tree-shakable SDK export.
import { readFileSync, writeFileSync } from 'node:fs'

const lines = [
  '// Generated from the control renders by tools/pack-controls.mjs.',
  'import type { HardwareFinish } from "./physical";',
  '',
]
for (const [key, name, index] of [
  ['inst', 'instrument', '#1B1715'],
  ['metal', 'stealth', '#BFEBFF'],
  ['steel', 'steel', '#282625'],
  ['carbon', 'ember', '#FFF1C7'],
]) {
  const src = (file) => {
    const fileUrl = new URL('../site/public/controls/' + file + '.webp', import.meta.url)
    return '"data:image/webp;base64,' + readFileSync(fileUrl).toString('base64') + '"'
  }
  lines.push(
    'export const ' + name + ': HardwareFinish = {',
    '  index: "' + index + '",',
    '  dial: ' + src('dial-' + key) + ',',
    '  fader: ' + src('fader-' + key) + ',',
    '  off: ' + src('switch-' + key + '-0') + ',',
    '  on: ' + src('switch-' + key + '-1') + ',',
    '};',
    '',
  )
}
writeFileSync(new URL('../vsreact/js/src/hardware.ts', import.meta.url), lines.join('\n'))
