import { createLibrary, defineComponent } from "@openuidev/lang-core";
import { GROUPS, ORDER, specs } from "./spec";

// Same schemas as the client library, without renderers: only used to build the system prompt.
export const promptLibrary = createLibrary({
  root: "Board",
  components: ORDER.map((name) =>
    defineComponent({ name, props: specs[name].props, description: specs[name].description, component: null }),
  ),
  componentGroups: GROUPS,
});
