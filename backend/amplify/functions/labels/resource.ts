import { defineFunction } from "@aws-amplify/backend";

// A person's labels (ADR-0035, ADR-0036 in maker-5-shared): the one print
// queue, label folders and designed labels. Table, IAM and env in backend.ts.
export const labels = defineFunction({
  name: "labels",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  resourceGroupName: "data",
});
