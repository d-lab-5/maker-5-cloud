import { defineBackend } from "@aws-amplify/backend";
import { Aws, CfnOutput, Fn, RemovalPolicy, Stack, Tags } from "aws-cdk-lib";
import { CfnUserPoolClient, CfnUserPoolDomain, CfnUserPoolResourceServer } from "aws-cdk-lib/aws-cognito";
import { CfnStage, CorsHttpMethod, HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { AttributeType, BillingMode, ProjectionType, Table, TableEncryption } from "aws-cdk-lib/aws-dynamodb";
import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import { FunctionUrl, FunctionUrlAuthType } from "aws-cdk-lib/aws-lambda";
import * as s3 from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { objectProxy } from "./functions/objectProxy/resource";
import { tenants } from "./functions/tenants/resource";
import { graphs } from "./functions/graphs/resource";
import { edgeDeviceAuthz } from "./functions/edgeDeviceAuthz/resource";
import { edgeToken } from "./functions/edgeToken/resource";
import { edgeTokenRotate } from "./functions/edgeTokenRotate/resource";
import { edgeTelemetry } from "./functions/edgeTelemetry/resource";
import { edgeDeviceApproval } from "./functions/edgeDeviceApproval/resource";
import { edgeGraphs } from "./functions/edgeGraphs/resource";
import { edgeModels } from "./functions/edgeModels/resource";
import { edgeRelease } from "./functions/edgeRelease/resource";
import { materials } from "./functions/materials/resource";
import { edgeMaterials } from "./functions/edgeMaterials/resource";
import { MIN_EDGE_VERSION } from "./functions/edge-shared/http";
import { mcp } from "./functions/mcp/resource";
import { labels } from "./functions/labels/resource";
import { CLAUDE_CALLBACKS } from "./functions/mcp/protocol";

const backend = defineBackend({
  auth,
  data,
  storage,
  objectProxy,
  tenants,
  graphs,
  edgeDeviceAuthz,
  edgeToken,
  edgeTokenRotate,
  edgeTelemetry,
  edgeDeviceApproval,
  edgeGraphs,
  edgeModels,
  edgeRelease,
  materials,
  edgeMaterials,
  mcp,
  labels,
});

/* ------------------------------------------------------------------------ *
 * Auth hardening — neither switch is exposed by defineAuth.
 * ------------------------------------------------------------------------ */

const { cfnUserPool, cfnIdentityPool } = backend.auth.resources.cfnResources;

// Accounts are created by an administrator, who must also place the user in
// the right tenant and space groups. Closing self-signup at the USER POOL
// level rather than hiding it in the UI keeps that invariant true even if
// someone calls the Cognito API directly. ADR-0002.
cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
};

// Nothing here is world-readable, so the identity pool refuses to vend a guest
// identity at all.
//
// Note what this does NOT do, because the comment here used to claim otherwise
// and a deploy disproved it: defineAuth still creates an unauthenticated user
// ROLE, and the flag does not remove it. Verified against a live sandbox —
// `amplifyAuthunauthenticatedUserRole` is present in the auth stack while the
// pool reports AllowUnauthenticatedIdentities=false. The role is unreachable
// because nothing can obtain credentials to assume it, which is the property
// that matters; it is not absent. Deleting it would mean dropping down to the
// L1 identity pool and rebuilding the role attachment by hand.
cfnIdentityPool.allowUnauthenticatedIdentities = false;

/* ------------------------------------------------------------------------ *
 * Point-in-time recovery.
 *
 * Tenant and Space rows are what the Cognito groups mean, and the Graph table
 * holds what each tenant knows. Losing a row orphans a group (or an A-Box)
 * nobody can now name.
 * ------------------------------------------------------------------------ */

for (const name of ["Tenant", "Space", "Graph"] as const) {
  backend.data.resources.cfnResources.amplifyDynamoDbTables[name].pointInTimeRecoveryEnabled = true;
}

const tables = backend.data.resources.tables;
const tenantTable = tables["Tenant"];
const spaceTable = tables["Space"];
const graphTable = tables["Graph"];

const allow = (fn: lambda.IFunction, actions: string[], resources: string[]) =>
  fn.addToRolePolicy(new PolicyStatement({ effect: Effect.ALLOW, actions, resources }));

/**
 * The user pool, by wildcard within this account and region. Naming it would
 * make the data stack depend on the auth stack, which already depends on
 * data: CloudFormation refuses the cycle. The real pool id comes from the
 * caller's token issuer at runtime (functions/shared/claims.ts), which is
 * authoritative anyway, since it is the pool that signed the request.
 *
 * The account holds other apps' pools too (audit 2026-11-30, M-2), so every
 * grant on the wildcard is narrowed by a tag only this branch's pool carries:
 * POOL_TAG = AWS_BRANCH, set on the pool below. A function can then reach
 * this pool and no other, without naming it.
 */
const anyUserPool = (fn: lambda.IFunction) => {
  const st = Stack.of(fn);
  return `arn:${Aws.PARTITION}:cognito-idp:${st.region}:${st.account}:userpool/*`;
};
const POOL_TAG = "maker5:pool";
const poolTagValue = (process.env.AWS_BRANCH ?? "sandbox").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 40);
const allowOnPool = (fn: lambda.IFunction, actions: string[]) =>
  fn.addToRolePolicy(new PolicyStatement({
    effect: Effect.ALLOW, actions, resources: [anyUserPool(fn)],
    conditions: { StringEquals: { [`aws:ResourceTag/${POOL_TAG}`]: poolTagValue } },
  }));
// the tag itself, on this branch's pool
Tags.of(cfnUserPool).add(POOL_TAG, poolTagValue);

/** Read Tenant and Space: shared/spaces.ts, the one place that draws the access line. */
const spaceRead = (fn: lambda.IFunction, f: { addEnvironment: (k: string, v: string) => unknown }) => {
  allow(fn, ["dynamodb:GetItem", "dynamodb:Query"],
    [tenantTable.tableArn, spaceTable.tableArn, `${spaceTable.tableArn}/index/*`]);
  f.addEnvironment("SPACE_TABLE_NAME", spaceTable.tableName);
  f.addEnvironment("TENANT_TABLE_NAME", tenantTable.tableName);
};

/* ------------------------------------------------------------------------ *
 * objectProxy.
 *
 * Gen 2 does NOT auto-grant cross-resource IAM to a function wired as a
 * custom-mutation handler, so every permission below is explicit. This block
 * is the pattern to copy for the next function a fork adds — including the
 * habit of granting the narrowest action that does the job and saying, in a
 * comment, what the function must therefore be unable to do.
 * ------------------------------------------------------------------------ */

const bucket = backend.storage.resources.bucket;
const proxyLambda = backend.objectProxy.resources.lambda;

// Read-only on Tenant and Space: the function decides whether a caller may
// touch an object, and never edits the rows it is authorising against.
spaceRead(proxyLambda, backend.objectProxy);

// Scoped to the spaces/ prefix rather than the whole bucket. The function
// has no business reading branding assets, and will not be able to when
// someone later puts something more interesting under assets/.
allow(proxyLambda, ["s3:GetObject", "s3:PutObject"], [`${bucket.bucketArn}/spaces/*`]);

// ListBucket is required to tell "no object yet" from "not allowed".
//
// Without it S3 answers HeadObject on a missing key with 403 AccessDenied
// rather than 404 NotFound, because it will not reveal whether an object
// exists to a caller who cannot list. A space that simply has no object yet
// then looks identical to a permissions failure, and the empty state becomes
// an error screen. Granted on the BUCKET itself — ListBucket is a
// bucket-level action — and conditioned to the same prefix as the object
// grant above.
proxyLambda.addToRolePolicy(
  new PolicyStatement({
    effect: Effect.ALLOW,
    actions: ["s3:ListBucket"],
    resources: [bucket.bucketArn],
    conditions: { StringLike: { "s3:prefix": ["spaces/*"] } },
  })
);
backend.objectProxy.addEnvironment("OBJECT_BUCKET_NAME", bucket.bucketName);

/* ------------------------------------------------------------------------ *
 * tenants (ADR-0005): the only writer of Tenant and Space rows, and of the
 * Cognito groups named like them. Every operation also requires two-step
 * sign-in (functions/shared/mfa.ts), which asks Cognito, not the token.
 * ------------------------------------------------------------------------ */

const tn = backend.tenants.resources.lambda;
allow(tn, ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"],
  [tenantTable.tableArn, spaceTable.tableArn, `${spaceTable.tableArn}/index/*`]);
backend.tenants.addEnvironment("SPACE_TABLE_NAME", spaceTable.tableName);
backend.tenants.addEnvironment("TENANT_TABLE_NAME", tenantTable.tableName);
allowOnPool(tn, [
  "cognito-idp:CreateGroup", "cognito-idp:AdminAddUserToGroup", "cognito-idp:AdminRemoveUserFromGroup",
  "cognito-idp:ListUsers", "cognito-idp:ListUsersInGroup", "cognito-idp:AdminGetUser",
  // invitations (ADR-0007): create and re-send; operators turn accounts off and on
  "cognito-idp:AdminCreateUser", "cognito-idp:AdminListGroupsForUser",
  "cognito-idp:AdminDisableUser", "cognito-idp:AdminEnableUser",
]);

/* ------------------------------------------------------------------------ *
 * Edge ↔ cloud registration. ADR-0006.
 *
 * The RFC 8628 device flow digitalhome.cloud uses for digitalhome-edge boxes
 * (DH-SPEC-100; the wire contract is docs/specs/edge-cloud-api.md): the edge
 * asks for a code, a tenant admin approves it on /link, and the edge receives
 * a device token bound to that tenant, which it presents as a Bearer.
 *
 * Stack placement: the pairing tables live in the DATA stack, because
 * edgeDeviceApproval (an AppSync resolver, in data) reads them and edge
 * functions (in the "edge" stack) read the data stack's tables. Data never
 * points at edge; edge points at data. Keep it so when adding an edge
 * function that writes a model of your own.
 * ------------------------------------------------------------------------ */

const dataStack = Stack.of(backend.edgeDeviceApproval.resources.lambda);
const edgeStack = Stack.of(backend.edgeDeviceAuthz.resources.lambda);

// DeviceCodes: pairing state, auto-deleted 10 minutes after creation.
const deviceCodesTable = new Table(dataStack, "DeviceCodes", {
  partitionKey: { name: "device_code", type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: "expires_at",
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  encryption: TableEncryption.AWS_MANAGED,
});
deviceCodesTable.addGlobalSecondaryIndex({
  indexName: "byUserCode",
  partitionKey: { name: "user_code", type: AttributeType.STRING },
  projectionType: ProjectionType.KEYS_ONLY,
});

// EdgeRegistry: one row per linked edge. Holds sha256(device_token), never
// the token.
const edgeRegistryTable = new Table(dataStack, "EdgeRegistry", {
  partitionKey: { name: "edge_id", type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  encryption: TableEncryption.AWS_MANAGED,
});
edgeRegistryTable.addGlobalSecondaryIndex({
  indexName: "byMachineId",
  partitionKey: { name: "machine_id", type: AttributeType.STRING },
  projectionType: ProjectionType.ALL,
});

for (const fn of [backend.edgeDeviceAuthz, backend.edgeToken, backend.edgeTokenRotate, backend.edgeTelemetry,
                  backend.edgeDeviceApproval, backend.edgeGraphs, backend.edgeModels, backend.edgeMaterials]) {
  fn.addEnvironment("DEVICE_CODES_TABLE_NAME", deviceCodesTable.tableName);
  fn.addEnvironment("EDGE_REGISTRY_TABLE_NAME", edgeRegistryTable.tableName);
}

// Where the edge's pairing link points: each deployed branch's own site, and
// the local dev server for a personal sandbox (it has no public site).
// APP_LINK_URL overrides both.
const LINK_URLS: Record<string, string> = {
  main: "https://maker5.cloud/link",
  stage: "https://stage.maker5.cloud/link",
};
backend.edgeDeviceAuthz.addEnvironment(
  "LINK_URL",
  process.env.APP_LINK_URL || LINK_URLS[process.env.AWS_BRANCH ?? ""] || "http://localhost:8000/link"
);

const codes = [deviceCodesTable.tableArn, `${deviceCodesTable.tableArn}/index/*`];
const registry = [edgeRegistryTable.tableArn, `${edgeRegistryTable.tableArn}/index/*`];

// The same least-privilege split as DH-SPEC-100 §8.1.
allow(backend.edgeDeviceAuthz.resources.lambda, ["dynamodb:PutItem", "dynamodb:Query"], codes);
allow(backend.edgeToken.resources.lambda, ["dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"], [deviceCodesTable.tableArn]);
allow(backend.edgeToken.resources.lambda, ["dynamodb:PutItem", "dynamodb:Query"], registry);
for (const fn of [backend.edgeTelemetry, backend.edgeTokenRotate]) {
  allow(fn.resources.lambda, ["dynamodb:GetItem", "dynamodb:UpdateItem"], [edgeRegistryTable.tableArn]);
}
allow(backend.edgeDeviceApproval.resources.lambda, ["dynamodb:Query", "dynamodb:GetItem", "dynamodb:UpdateItem"], codes);
allow(backend.edgeDeviceApproval.resources.lambda, ["dynamodb:Scan", "dynamodb:UpdateItem", "dynamodb:GetItem"], [edgeRegistryTable.tableArn]);
spaceRead(backend.edgeDeviceApproval.resources.lambda, backend.edgeDeviceApproval);

// A-Boxes (ADR-0007): saveGraph for the browser, edgeGraphs for edges. Both
// read and write the Graph table and nothing else; edgeGraphs also checks the
// device token.
allow(backend.graphs.resources.lambda, ["dynamodb:GetItem", "dynamodb:UpdateItem"], [graphTable.tableArn]);
allow(backend.edgeGraphs.resources.lambda, ["dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:Scan"], [graphTable.tableArn]);
allow(backend.edgeGraphs.resources.lambda, ["dynamodb:GetItem"], [edgeRegistryTable.tableArn]);
allow(backend.edgeModels.resources.lambda, ["dynamodb:GetItem"], [edgeRegistryTable.tableArn]);
allow(backend.edgeMaterials.resources.lambda, ["dynamodb:GetItem"], [edgeRegistryTable.tableArn]);
for (const f of [backend.graphs, backend.edgeGraphs]) {
  f.addEnvironment("GRAPH_TABLE_NAME", graphTable.tableName);
  spaceRead(f.resources.lambda, f);
}

// Admin operations require two-step sign-in: they ask Cognito whether the
// caller has TOTP set up. Wildcard pool, for the cycle described above.
for (const fn of [backend.graphs.resources.lambda, backend.edgeDeviceApproval.resources.lambda]) {
  allowOnPool(fn, ["cognito-idp:AdminGetUser"]);
}

/* ------------------------------------------------------------------------ *
 * A workspace's stock (ADR-0008 to ADR-0010 in maker-5-shared).
 *
 * Plain tables in the DATA stack, like the pairing tables: quantities need
 * atomic counters and conditional writes, which a graph cannot give. The
 * materials function (AppSync, data) is their only writer for people;
 * edgeMaterials (edge stack) reads them and takes parts for a product; its
 * handler offers no catalogue, receiving or code operation, and it is not
 * granted any write on the codes table.
 * ------------------------------------------------------------------------ */

const stockTable = (id: string, pk: string, sortKey?: string) => new Table(dataStack, id, {
  partitionKey: { name: pk, type: AttributeType.STRING },
  ...(sortKey ? { sortKey: { name: sortKey, type: AttributeType.STRING } } : {}),
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  encryption: TableEncryption.AWS_MANAGED,
});
const gsi = (t: Table, indexName: string, pk: string, sortKey: string) => t.addGlobalSecondaryIndex({
  indexName, partitionKey: { name: pk, type: AttributeType.STRING },
  sortKey: { name: sortKey, type: AttributeType.STRING }, projectionType: ProjectionType.ALL,
});
const articlesTable = stockTable("MkArticles", "tenantId", "id");
const unitsTable = stockTable("MkUnits", "tenantId", "id");
gsi(unitsTable, "byArticle", "articleId", "id");
gsi(unitsTable, "bySpace", "spaceId", "id");
gsi(unitsTable, "byParent", "parentId", "id");
// One new index per table per deploy: CloudFormation adds a single GSI at a time.
gsi(unitsTable, "byBox", "boxId", "id");
const allocationsTable = stockTable("MkAllocations", "spaceId", "articleId");
gsi(allocationsTable, "byArticle", "articleId", "spaceId");
const movementsTable = stockTable("MkMovements", "tenantId", "sk");
gsi(movementsTable, "byArticle", "articleId", "sk");
gsi(movementsTable, "byUnit", "unitId", "sk");
gsi(movementsTable, "bySpace", "spaceId", "sk");
gsi(movementsTable, "byBox", "boxId", "sk");
const codesTable = stockTable("MkCodes", "pk");
gsi(codesTable, "byTarget", "target", "pk");
// Boxes (ADR-0011 in maker-5-shared): what holds parts, and what is in each.
const boxesTable = stockTable("MkBoxes", "tenantId", "id");
gsi(boxesTable, "byParent", "parentId", "id");
gsi(boxesTable, "bySpace", "spaceId", "id");
const boxStockTable = stockTable("MkBoxStock", "boxId", "articleId");
gsi(boxStockTable, "byArticle", "articleId", "boxId");
// The intake (ADR-0022): what was scanned at the shelf, until it is checked in.
const intakeTable = stockTable("MkIntake", "tenantId", "id");
// Orders (ADR-0023): what was bought, expected until the intake checks it in.
const ordersTable = stockTable("MkOrderLines", "tenantId", "id");

const stockTables = {
  ARTICLES: articlesTable, UNITS: unitsTable, ALLOCATIONS: allocationsTable, MOVEMENTS: movementsTable, CODES: codesTable,
  BOXES: boxesTable, BOXSTOCK: boxStockTable, INTAKE: intakeTable, ORDERS: ordersTable,
};
const withIndexes = (t: Table) => [t.tableArn, `${t.tableArn}/index/*`];
for (const f of [backend.materials, backend.edgeMaterials]) {
  for (const [k, t] of Object.entries(stockTables)) f.addEnvironment(`${k}_TABLE_NAME`, t.tableName);
  spaceRead(f.resources.lambda, f);
}
// ADR-0018: which workspaces are passive, for the parts they hold (materials/idle)
backend.edgeMaterials.addEnvironment("GRAPH_TABLE_NAME", graphTable.tableName);
// A person's labels (ADR-0035, ADR-0036): the print queue, folders and designed
// labels, keyed by their Cognito sub; the labels function is the only reader and writer.
const labelsTable = stockTable("MkLabels", "owner", "id");
backend.labels.addEnvironment("LABELS_TABLE_NAME", labelsTable.tableName);
allow(backend.labels.resources.lambda, ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"], [labelsTable.tableArn]);
spaceRead(backend.labels.resources.lambda, backend.labels);
allow(backend.edgeMaterials.resources.lambda, ["dynamodb:Scan"], [graphTable.tableArn]);
allow(backend.materials.resources.lambda,
  ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:ConditionCheckItem"],
  Object.values(stockTables).flatMap(withIndexes));
allowOnPool(backend.materials.resources.lambda, ["cognito-idp:AdminGetUser"]);
// An empty box is deleted (an admin's step); nothing else in the stock is.
allow(backend.materials.resources.lambda, ["dynamodb:DeleteItem"], [boxesTable.tableArn]);
// A proposed article an admin turns down (ADR-0014): it never had stock. An
// article made by mistake (deleteArticle): its units, box lines and empty
// allocations go with it.
allow(backend.materials.resources.lambda, ["dynamodb:DeleteItem"],
  [articlesTable.tableArn, unitsTable.tableArn, boxStockTable.tableArn, allocationsTable.tableArn]);
// A box's files: under boxes/ only, never a space's object; the intake's photos under intake/.
// A part's documents (ADR-0024) under docs/.
allow(backend.materials.resources.lambda, ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
  [`${bucket.bucketArn}/boxes/*`, `${bucket.bucketArn}/intake/*`, `${bucket.bucketArn}/docs/*`, `${bucket.bucketArn}/pictures/*`]);
backend.materials.addEnvironment("OBJECT_BUCKET_NAME", bucket.bucketName);
// An edge reads everything and changes counts, units, allocations and the
// log through its steps; it never writes codes.
allow(backend.edgeMaterials.resources.lambda, ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query"],
  Object.values(stockTables).flatMap(withIndexes));
allow(backend.edgeMaterials.resources.lambda, ["dynamodb:UpdateItem", "dynamodb:PutItem"],
  [articlesTable.tableArn, unitsTable.tableArn, allocationsTable.tableArn, movementsTable.tableArn]);
// The intake (ADR-0022): the person at the edge checks items in, so the edge
// also makes boxes and box lines, binds the scanned code and closes the item;
// it reads the photos (signed links) and deletes them when an item is dropped.
allow(backend.edgeMaterials.resources.lambda, ["dynamodb:UpdateItem", "dynamodb:PutItem", "dynamodb:ConditionCheckItem"],
  [intakeTable.tableArn, boxesTable.tableArn, boxStockTable.tableArn, codesTable.tableArn, ordersTable.tableArn]);
allow(backend.edgeMaterials.resources.lambda, ["s3:GetObject", "s3:DeleteObject"], [`${bucket.bucketArn}/intake/*`]);
// A supplier's documents (ADR-0024): the edge uploads them (a signed PUT) and
// checks they arrived; it never deletes one.
allow(backend.edgeMaterials.resources.lambda, ["s3:GetObject", "s3:PutObject"], [`${bucket.bucketArn}/docs/*`]);
// Pictures of parts: the edge adds them (a signed PUT), and a check-in at the
// edge copies the intake's photos over; it never deletes one.
allow(backend.edgeMaterials.resources.lambda, ["s3:GetObject", "s3:PutObject"], [`${bucket.bucketArn}/pictures/*`]);
backend.edgeMaterials.addEnvironment("OBJECT_BUCKET_NAME", bucket.bucketName);
// checking in the intake is an admin's: the edge asks whether the person who
// linked it is one (functions/edge-shared/linkedAdmin.ts). The edge stack may
// name the pool: auth depends on neither the edge nor the data stack's functions.
backend.edgeMaterials.addEnvironment("USER_POOL_ID", cfnUserPool.ref);
allow(backend.edgeMaterials.resources.lambda, ["cognito-idp:ListUsers", "cognito-idp:AdminListGroupsForUser", "cognito-idp:AdminGetUser"],
  [cfnUserPool.attrArn]);

// The HTTP API. Paths are the wire contract; they do not move.
const edgeApi = new HttpApi(edgeStack, "EdgeHttpApi", {
  apiName: "mk-edge-api",
  corsPreflight: {
    allowOrigins: ["*"],
    allowMethods: [CorsHttpMethod.POST],
    allowHeaders: ["content-type", "authorization", "x-edge-version"],
  },
});
const routes: Array<[string, lambda.IFunction]> = [
  ["/edge/v1/device_authorization", backend.edgeDeviceAuthz.resources.lambda],
  ["/edge/v1/token", backend.edgeToken.resources.lambda],
  ["/edge/v1/token/rotate", backend.edgeTokenRotate.resources.lambda],
  ["/edge/v1/telemetry", backend.edgeTelemetry.resources.lambda],
  ["/edge/v1/tenant", backend.edgeGraphs.resources.lambda],
  ["/edge/v1/graphs/list", backend.edgeGraphs.resources.lambda],
  ["/edge/v1/graphs/get", backend.edgeGraphs.resources.lambda],
  ["/edge/v1/graphs/put", backend.edgeGraphs.resources.lambda],
  ["/edge/v1/repo", backend.edgeGraphs.resources.lambda],
  ["/edge/v1/models", backend.edgeModels.resources.lambda],
  ...["list", "get", "unit", "resolve", "product", "reserve", "release", "return", "boxes", "box", "propose", "categories", "idle",
    "intake/list", "intake/get", "intake/describe", "intake/checkin", "intake/drop",
    "orders/list", "orders/add", "docs/upload", "docs/attach", "article/ref", "article/connectors", "article/save", "article/sheet", "article/sheetMd", "intake/ask", "picture/upload", "picture/done",
    // kept in step with DigitalHome.Cloud (ADR-0037)
    "sync/list", "sync/unit", "sync/apply", "sync/mark"].map(
    (r) => [`/edge/v1/materials/${r}`, backend.edgeMaterials.resources.lambda] as [string, lambda.IFunction]),
];
for (const [path, fn] of routes) {
  edgeApi.addRoutes({
    path,
    methods: [HttpMethod.POST],
    integration: new HttpLambdaIntegration(`Edge${path.replace(/[^a-zA-Z0-9]/g, "")}`, fn),
  });
}
// A coarse cap on the whole surface; /token's per-code limit is in its handler.
const defaultStage = edgeApi.defaultStage?.node.defaultChild as CfnStage;
if (defaultStage) {
  defaultStage.defaultRouteSettings = { throttlingBurstLimit: 20, throttlingRateLimit: 10 };
}
new CfnOutput(edgeStack, "edgeApiEndpoint", {
  value: edgeApi.apiEndpoint,
  description: "Edge HTTP API: the address an edge links to",
});

/* ------------------------------------------------------------------------ *
 * The edge installer and package for another computer (Settings → Edges),
 * and the model files edges fetch on their first start.
 *
 * backend/edge-release/ is filled by the edge repository's
 * scripts/publish-to-cloud.sh and deployed here into a private bucket; the
 * edgeRelease query hands out 15-minute links to tenant admins. models/<set>/
 * is uploaded by hand (not from git) and handed to linked edges by
 * /edge/v1/models. Its own stack: the download function (data) and the edge
 * API (edge) both read it, and neither of their stacks may depend on the
 * other.
 * ------------------------------------------------------------------------ */

const EDGE_RELEASE_DIR = fileURLToPath(new URL("../edge-release", import.meta.url));
const edgeReleaseInfo = JSON.parse(readFileSync(`${EDGE_RELEASE_DIR}/release.json`, "utf8")) as { version: string };
const releaseStack = backend.createStack("edgeRelease");
const releaseBucket = new s3.Bucket(releaseStack, "EdgeReleases", {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
  enforceSSL: true,
  encryption: s3.BucketEncryption.S3_MANAGED,
  objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
  removalPolicy: RemovalPolicy.DESTROY,        // copies of files in this repository, and of models
  autoDeleteObjects: true,
});
new BucketDeployment(releaseStack, "EdgeReleaseFiles", {
  sources: [Source.asset(EDGE_RELEASE_DIR)],
  destinationBucket: releaseBucket,
  prune: true,
  exclude: ["models/*"],
});
releaseBucket.grantRead(backend.edgeRelease.resources.lambda);
backend.edgeRelease.addEnvironment("EDGE_RELEASE_BUCKET", releaseBucket.bucketName);
releaseBucket.grantRead(backend.edgeModels.resources.lambda, "models/*");
backend.edgeModels.addEnvironment("EDGE_RELEASE_BUCKET", releaseBucket.bucketName);
new CfnOutput(releaseStack, "edgeReleaseBucket", { value: releaseBucket.bucketName });

/* ------------------------------------------------------------------------ *
 * In amplify_outputs.json: what the site shows on its About page and in
 * Settings → Edges. Nothing here is a credential.
 * ------------------------------------------------------------------------ */

/* ------------------------------------------------------------------------ *
 * The MCP server for claude.ai (ADR-0025 in maker-5-shared), built as
 * OntoVibeShift's is.
 *
 * Everything here is in the function's own stack and points one way, at the
 * auth and data stacks: the Function URL, the Cognito domain claude.ai signs
 * the person in at, the resource server named after the URL (`<url>/mcp`,
 * which is what a person enters in claude.ai and what claude.ai sends as the
 * OAuth resource), and claude.ai's app client, `maker5-claude`.
 *
 * The URL has no AWS auth: the server checks a Cognito access token issued to
 * `maker5-claude` with the resource's scope, and calls AppSync with it, as
 * the person. The client is public (PKCE, no secret), and the function
 * answers claude.ai's registration with its id, so a person enters one URL.
 * ------------------------------------------------------------------------ */
const mcpLambda = backend.mcp.resources.lambda;
const mcpStack = Stack.of(mcpLambda);
const mcpUrl = new FunctionUrl(mcpStack, "McpUrl", { function: mcpLambda, authType: FunctionUrlAuthType.NONE });
const mcpResource = Fn.join("", [mcpUrl.url, "mcp"]);

// One domain per user pool, so one per deployment. The prefix is global
// across AWS: the branch and a piece of the stack's own id make it unique,
// without an account id in a URL people see.
const mcpBranch = (process.env.AWS_BRANCH ?? "sandbox").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 20);
const authPrefix = Fn.join("-", ["maker5", mcpBranch, Fn.select(0, Fn.split("-", Fn.select(2, Fn.split("/", mcpStack.stackId))))]);
new CfnUserPoolDomain(mcpStack, "McpAuthDomain", { userPoolId: cfnUserPool.ref, domain: authPrefix });

const mcpResourceServer = new CfnUserPoolResourceServer(mcpStack, "McpResourceServer", {
  userPoolId: cfnUserPool.ref,
  identifier: mcpResource,
  name: "maker5 MCP",
  scopes: [{ scopeName: "use", scopeDescription: "Use the maker5 stock from claude.ai, as yourself" }],
});

const claudeClient = new CfnUserPoolClient(mcpStack, "ClaudeAppClient", {
  userPoolId: cfnUserPool.ref,
  clientName: "maker5-claude",
  // Public: no secret to hand out, PKCE (S256) instead, and claude.ai's
  // callbacks are its only ones. The function finds its id by this name at
  // run time: an environment variable naming the client would close a loop
  // (the function, its URL, the resource server named after it, this
  // client), and CloudFormation refuses the stack.
  generateSecret: false,
  allowedOAuthFlowsUserPoolClient: true,
  allowedOAuthFlows: ["code"],
  allowedOAuthScopes: ["openid", "email", Fn.join("", [mcpResource, "/use"])],
  callbackUrLs: [...CLAUDE_CALLBACKS],
  supportedIdentityProviders: ["COGNITO"],
  explicitAuthFlows: ["ALLOW_REFRESH_TOKEN_AUTH"],
  // An hour's access, a month's refresh: a person who stops using the
  // connector signs in again; one who is disabled loses it at once.
  accessTokenValidity: 60,
  idTokenValidity: 60,
  refreshTokenValidity: 30,
  tokenValidityUnits: { accessToken: "minutes", idToken: "minutes", refreshToken: "days" },
  enableTokenRevocation: true,
  preventUserExistenceErrors: "ENABLED",
});
claudeClient.addDependency(mcpResourceServer);

const SITE_URLS: Record<string, string> = { main: "https://maker5.cloud/", stage: "https://stage.maker5.cloud/" };
backend.mcp.addEnvironment("USER_POOL_ID", cfnUserPool.ref);
backend.mcp.addEnvironment("AUTH_DOMAIN", Fn.join("", ["https://", authPrefix, ".auth.", mcpStack.region, ".amazoncognito.com"]));
backend.mcp.addEnvironment("APPSYNC_URL", backend.data.graphqlUrl);
backend.mcp.addEnvironment("SITE_URL", SITE_URLS[process.env.AWS_BRANCH ?? ""] ?? "http://localhost:8000/");
// The client's NAME, to tell claude.ai's tokens from others, and the person's
// name, to greet them. Cognito has no narrower resource than a pool.
// the mcp stack already points at the pool, so it names it: this pool and no other (audit 2026-11-30, M-2)
allow(mcpLambda, ["cognito-idp:DescribeUserPoolClient", "cognito-idp:ListUserPoolClients", "cognito-idp:AdminGetUser"], [cfnUserPool.attrArn]);
// at most 10 at once: an unauthenticated flood on the public URL is cheap to refuse (audit 2026-11-30, L-2)
backend.mcp.resources.cfnResources.cfnFunction.reservedConcurrentExecutions = 10;

// The second line (shared/clientName.ts): materials allows a chat only its
// CHAT_OPS, and the functions no tool uses refuse claude.ai's token outright.
// Each looks the token's client up by id.
for (const fn of [backend.materials, backend.tenants, backend.edgeDeviceApproval, backend.graphs, backend.objectProxy, backend.edgeRelease, backend.labels]) {
  allowOnPool(fn.resources.lambda, ["cognito-idp:DescribeUserPoolClient"]);
}

backend.addOutput({
  custom: {
    // the URL a person enters in claude.ai, and the client, should claude.ai stop registering itself
    mcp_url: mcpResource,
    mcp_client_id: claudeClient.ref,
    app: {
      edgeApi: edgeApi.apiEndpoint,
      // which edges this site accepts, which it offers
      minEdgeVersion: MIN_EDGE_VERSION,
      edgeRelease: edgeReleaseInfo.version,
      environment: process.env.AWS_BRANCH ?? "sandbox",
    },
  },
});

export default backend;
