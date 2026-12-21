// Inline src/assets/ + bundle src/main.tsx. The recipe is shared across the
// examples — see vsreact/js/src/tools/buildExampleUi.ts.
import { buildExampleUi } from "../../../js/src/tools/buildExampleUi";

// The current editor uses native controls. Leave the old reference plates on disk.
await buildExampleUi(import.meta.dir, { skip: name => name !== "narrow.otf" });
