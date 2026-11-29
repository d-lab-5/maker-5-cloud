import { defineFunction } from "@aws-amplify/backend";

/**
 * The MCP server claude.ai connects to (ADR-0025 in maker-5-shared), behind
 * a Function URL.
 *
 * In its own stack ("mcp"): it, its URL, the Cognito domain, the resource
 * server named after the URL and claude.ai's app client all sit there, and
 * reference the auth and data stacks one way. Nothing references them back,
 * so no CloudFormation cycle can close.
 */
export const mcp = defineFunction({
  name: "mcp",
  entry: "./handler.ts",
  // A tool reads the stock or checks an order through AppSync; claude.ai waits for the answer.
  timeoutSeconds: 30,
  memoryMB: 512,
  resourceGroupName: "mcp",
});
