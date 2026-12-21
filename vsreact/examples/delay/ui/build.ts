import { buildExampleUi } from "../../../js/src/tools/buildExampleUi";

// The Ember preset includes its artwork. No reference plate or film strip is used.
await buildExampleUi(import.meta.dir, { skip: () => true });
