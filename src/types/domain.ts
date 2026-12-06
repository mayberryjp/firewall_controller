import { z } from "zod";
import { numericCounterSchema, uint64Schema } from "@/services/counters";
import { linkDiagnosticsSchema } from "@/services/linkDiagnostics";
import { dateVersionSchema } from "@/services/versions";
import { sandoSchema, sandoSourceUrlSchema } from "@/services/sandoState";
import { ruleOwnershipShape, validateRuleOwnership } from "@/services/ruleOwnership";
import { firewallProtocolSchema } from "@/services/firewallProtocols";
import { offloadsSchema, rfsConfigSchema, type TuningSettings } from "@/services/tuning";
import { discordConfigSchema, type DiscordConfig } from "@/services/discord";

const list = <T extends z.ZodTypeAny>(schema: T) =>
  z.array(schema).nullable().transform((value) => value ?? []);
const integer = z.number().int().safe();
export const legacyRevisionSchema = z.string().regex(/^(0|[1-9]\d*)$/)
  .refine(value => /^(0|[1-9]\d*)$/.test(value) && BigInt(value) <= 18446744073709551615n, "Revision exceeds uint64");
export const revisionSchema = z.union([dateVersionSchema, legacyRevisionSchema]);
const timestamp = z.string().datetime({ offset: true });
export const softwareMetadataSchema = z.object({
  version: dateVersionSchema, repository: z.string().nullable(),
  latest_version: dateVersionSchema.nullable(), update_available: z.boolean().nullable(),
  last_checked_at: timestamp.nullable(), error: z.string().nullable(),
}).strict();
export type SoftwareMetadata = z.infer<typeof softwareMetadataSchema>;
const optionalText = z.string().optional();
const stringMap = z.record(z.string()).nullable().transform((value) => value ?? {});
export const objectMetadataSchema = z.object({
  display_name: z.string().default("").refine(value => [...value].length <= 128 && !/[\p{Cc}\uD800-\uDFFF]/u.test(value) && (value === "" || /[^\p{White_Space}]/u.test(value)), "Display name must be empty or 1..128 Unicode characters without controls or whitespace-only text"),
  description: z.string().default("").refine(value => [...value].length <= 2048 && !/[\p{Cc}\uD800-\uDFFF]/u.test(value.replace(/[\n\t]/g, "")), "Description must contain at most 2048 Unicode characters; only newline and tab controls are allowed"),
}).strict().transform(value => value.display_name || value.description ? value : undefined);
const annotation = { metadata: objectMetadataSchema.optional() };
export const destinationRewriteSchema = z.object({
  ...annotation, ...ruleOwnershipShape,
  out_interface: z.string(), protocol: z.enum(["tcp", "udp"]), destination_port: integer.min(1).max(65535),
  target_interface: z.string(), target_address: z.string(),
}).strict().superRefine(validateRuleOwnership);
export type DestinationRewrite = z.infer<typeof destinationRewriteSchema>;
export const bgpNeighborSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(true),
  name: z.string(), address: z.string(), interface: z.string(), local_address: z.string(),
  remote_asn: integer.min(1).max(4294967294), wireguard_public_key: z.string().default(""),
  multihop_ttl: integer.min(1).max(255).default(1),
  allowed_next_hops: z.array(z.string()).max(32).default([]),
  accept_default: z.boolean().default(false),
}).strict();
export const bgpSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(false), local_asn: integer.min(0).max(4294967294).default(0),
  router_id: z.string().default(""), keepalive_seconds: integer.default(30),
  hold_seconds: integer.default(90), max_prefixes: integer.default(4096),
  neighbors: z.array(bgpNeighborSchema).default([]),
}).strict();
export type BGPConfig = z.infer<typeof bgpSchema>;
export type BGPNeighbor = z.infer<typeof bgpNeighborSchema>;
const bgpCount = integer.nonnegative().nullable().optional();
export const bgpStatusSchema = z.object({
  name: z.string().optional(), scope: z.string().optional(), state: z.string(), health: z.string().optional(), error: z.string().nullable().optional(),
  local_asn: integer.optional(), router_id: z.string().optional(),
  connected_prefixes: z.array(z.string()).optional(), installed_prefixes: bgpCount,
  neighbors: z.array(z.object({
    name: z.string(), address: z.string(), interface: z.string(), state: z.string(),
    enabled: z.boolean().optional(),
    received_prefixes: bgpCount, advertised_prefixes: bgpCount, rejected_prefixes: bgpCount,
    negotiated_hold_seconds: bgpCount, remote_router_id: z.string().nullable().optional(),
    last_rejection: z.object({ prefix: z.string(), next_hop: z.string(), reason: z.string() }).nullable().optional(),
    error: z.string().nullable().optional(),
  })).optional(),
});
export type BGPStatus = z.infer<typeof bgpStatusSchema>;
export const bgpRoutesSchema = z.object({
  source: z.literal("bgp"), scope: z.string(), state: z.string(), error: z.string().nullable(),
  routes: z.array(z.object({
    prefix: z.string(), neighbor: z.string(), interface: z.string(), next_hop: z.string(),
    as_path: z.array(integer.min(0).max(4294967295)), origin: integer.min(0).max(2),
    local_pref: integer.min(0).max(4294967295), med: integer.min(0).max(4294967295),
    selected: z.boolean(), installed: z.boolean(), reason: z.string().nullable(), source: z.literal("bgp"),
    error: z.string().nullable().optional(),
  })),
});
export type BGPRoutes = z.infer<typeof bgpRoutesSchema>;
export const bgpAdvertisedRoutesSchema = z.object({
  source: z.literal("bgp"), scope: z.string(), state: z.string(), error: z.string().nullable(),
  routes: z.array(z.object({
    prefix: z.string(), neighbor: z.string(), interface: z.string(), next_hop: z.string(), source: z.literal("bgp"),
  })),
});
export type BGPAdvertisedRoutes = z.infer<typeof bgpAdvertisedRoutesSchema>;
export interface KernelConfig extends TuningSettings {
  namespace: Record<string, string>;
  host: Record<string, string>;
}
export const kernelSchema: z.ZodType<KernelConfig, z.ZodTypeDef, TuningSettings & {
  namespace: z.input<typeof stringMap>; host: z.input<typeof stringMap>;
}> = z.object({
  namespace: stringMap, host: stringMap, rps: z.record(z.string()).optional(),
  rfs: rfsConfigSchema.nullable().optional(), offloads: offloadsSchema.optional(),
}).strict();
export const peerSchema = z.object({
  ...annotation,
  public_key: z.string(), endpoint: optionalText, allowed_ips: list(z.string()),
  enabled: z.boolean().optional(),
  persistent_keepalive_seconds: integer,
}).strict();
export const dhcpRelaySchema = z.object({
  ...annotation,
  enabled: z.boolean().default(false), servers: list(z.string()).default([]),
}).strict().default({ enabled: false, servers: [] });
const interfaceFields = {
  ...annotation,
  name: z.string(), role: z.enum(["wan", "lan", "unassigned"]), mtu: integer, up: z.boolean(), addresses: list(z.string()),
  dhcp_relay: dhcpRelaySchema,
};
export const interfaceSchema = z.discriminatedUnion("kind", [
  z.object({ ...interfaceFields, kind: z.literal("ethernet") }).strict(),
  z.object({ ...interfaceFields, kind: z.literal("dummy") }).strict(),
  z.object({ ...interfaceFields, kind: z.literal("vlan"),
    vlan: z.object({ parent: z.string(), id: integer }).strict() }).strict(),
  z.object({ ...interfaceFields, kind: z.literal("wireguard"),
    wireguard: z.object({ key_ref: z.string(), listen_port: integer, peers: list(peerSchema) }).strict() }).strict(),
]);
const adoptionNameSchema = z.string().regex(/^[A-Za-z0-9_.-]{1,15}$/, "Use 1..15 ASCII letters, digits, underscores, hyphens or dots")
  .refine(name => !["lo", ".", ".."].includes(name), "This interface name cannot be adopted");
export const adoptVlanRequestSchema = z.object({
  name: adoptionNameSchema, parent: adoptionNameSchema, id: integer.min(1).max(4094),
}).strict().refine(value => value.name !== value.parent, { path: ["parent"], message: "VLAN and parent names must differ" });
export const adoptVlanResponseSchema = z.object({
  revision: revisionSchema,
  interface: interfaceSchema.refine(link => link.kind === "vlan" && link.role === "unassigned", "Adoption must return an unassigned VLAN"),
}).strict();
export type AdoptVlanRequest = z.infer<typeof adoptVlanRequestSchema>;
export type AdoptVlanResponse = z.infer<typeof adoptVlanResponseSchema>;
export const discoveredInterfacesSchema = z.array(z.object({
  name: z.string(), kind: z.string(), index: integer.nullable(), mac: z.string().nullable(),
  mtu: integer, up: z.boolean(), addresses: z.array(z.string()), ownership: z.enum(["managed", "unmanaged", "loopback"]),
  role: z.literal("loopback").nullable(), addressing_type: z.literal("static").nullable(),
}));
export type DiscoveredInterface = z.infer<typeof discoveredInterfacesSchema>[number];
export const dhcpRetrySchema = z.object({ interface: z.string(), status: z.literal("retrying") }).strict();
export const routeSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(true),
  destination: z.string(), gateway: optionalText, interface: z.string(), table: integer, metric: integer,
}).strict();
export const filterSchema = z.object({
  ...annotation, ...ruleOwnershipShape,
  source: optionalText, destination: optionalText, action: z.enum(["accept", "drop"]),
  protocol: firewallProtocolSchema.optional(), destination_ports: z.array(integer).optional(),
}).strict().superRefine(validateRuleOwnership);
export const masqueradeSchema = z.object({
  ...annotation, ...ruleOwnershipShape,
  family: z.enum(["ipv4", "ipv6"]), source: optionalText, out_interface: z.string(),
}).strict().superRefine(validateRuleOwnership);
export const timeoutNames = ["general", "tcp", "tcp.rst", "tcp.fin", "udp", "icmp", "maxlife", "expint"] as const;
const flowExportVersionSchema = z.union([z.literal(5), z.literal(10)], {
  errorMap: () => ({ message: "Select NetFlow v5 or IPFIX (v10)" }),
});
export const softflowdSchema = z.object({
  ...annotation,
  name: z.string(), enabled: z.boolean(), interface: z.string(), collector: z.string(),
  export_version: flowExportVersionSchema,
  sampling_rate: integer, max_flows: integer, snaplen: integer, promiscuous: z.boolean(),
  max_message_size: integer.optional(),
  capture_filter: optionalText,
  timeouts: z.record(z.enum(timeoutNames), integer).nullable().transform((value) => value ?? {}),
}).strict();
const hostPolicyRuleSchema = z.object({
  ...annotation, ...ruleOwnershipShape,
  out_interface: optionalText,
  destination_host: optionalText, destination: optionalText, protocol: firewallProtocolSchema.optional(),
  destination_ports: list(integer).optional(), action: z.enum(["accept", "drop"]),
}).strict().superRefine(validateRuleOwnership);
export const inputFirewallSchema = z.object({
  policy: z.enum(["accept", "drop"]),
  interfaces: z.array(z.object({
    ...annotation,
    interface: z.string(),
    rules: z.array(z.object({
      ...annotation, ...ruleOwnershipShape,
      destination: z.string().optional(), protocol: firewallProtocolSchema.optional(),
      destination_ports: z.array(integer).optional(), action: z.enum(["accept", "drop"]),
      out_interface: z.literal("").optional(), destination_host: z.literal("").optional(),
    }).strict().superRefine(validateRuleOwnership)).default([]),
  }).strict()).default([]),
}).strict();
export const firewallPoliciesSchema = z.object({
  hosts: list(z.object({
    ...annotation,
    id: z.string(), name: z.string(), addresses: list(z.string()), policy: z.enum(["accept", "drop"]),
    origin: z.enum(["manual", "import"]).optional(),
    sando_source: sandoSourceUrlSchema.nullable().optional(),
    rules: list(hostPolicyRuleSchema),
  }).strict().superRefine((host, context) => {
    if ((host.origin === "import") !== (host.sando_source != null)) {
      context.addIssue({
        code: z.ZodIssueCode.custom, path: ["sando_source"],
        message: "Imported hosts require a Sando source URL; manual hosts must not have a Sando source.",
      });
    }
  })),
  interfaces: list(z.object({ ...annotation, interface: z.string(), rules: list(hostPolicyRuleSchema) }).strict()),
}).strict();
const defaultInteger = (fallback: number) => integer.default(fallback).transform(value => value === 0 ? fallback : value);
const gatewayMonitorSettings = {
  ...annotation,
  name: z.string(), enabled: z.boolean(), interface: z.string(), target: z.string(),
  probe_interval_ms: defaultInteger(1000), loss_timeout_ms: defaultInteger(2000), window_ms: defaultInteger(30000),
  latency_threshold_ms: defaultInteger(150), loss_threshold_percent: defaultInteger(20),
  rtt_variation_threshold_ms: integer.default(0), failure_hold_ms: defaultInteger(3000), recovery_hold_ms: defaultInteger(5000),
};
const explicitGatewayMonitorSchema = z.object({
  ...gatewayMonitorSettings, mode: z.literal("explicit").optional(),
  source_address: z.string(), gateway: z.string(), routing_table: integer,
}).strict().transform(value => { const result = { ...value }; delete result.mode; return result; });
const dhcpGatewayMonitorSchema = z.object({
  ...gatewayMonitorSettings, mode: z.literal("dhcp"),
  source_address: z.literal("").optional(), gateway: z.literal("").optional(), routing_table: z.literal(0).optional(),
}).strict().transform(value => {
  const result = { ...value }; delete result.source_address; delete result.gateway; delete result.routing_table; return result;
});
export const gatewayMonitorSchema = z.union([explicitGatewayMonitorSchema, dhcpGatewayMonitorSchema]);
export const ntpSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(false), servers: list(z.string()).default([]),
}).strict().default({ enabled: false, servers: [] });
export const syslogServerSchema = z.object({
  ...annotation,
  host: z.string(), port: integer, transport: z.enum(["udp", "tcp", "tls"]),
}).strict();
export const syslogSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(false), servers: list(syslogServerSchema).default([]),
}).strict().default({ enabled: false, servers: [] });
export const vnstatSchema = z.object({
  ...annotation, enabled: z.boolean().default(false), collector: z.string().nullable().optional(),
}).strict().default({ enabled: false });
export const mdnsSchema = z.object({
  ...annotation,
  enabled: z.boolean().default(false),
  interface_mode: z.enum(["allow", "deny"]).default("allow"),
  interfaces: z.array(z.string()).default([]),
  ipv4: z.boolean().default(true), ipv6: z.boolean().default(true),
  reflection: z.object({
    enabled: z.boolean().default(false), filters: z.array(z.string()).default([]),
  }).strict().default({}),
  publishing: z.object({
    enabled: z.boolean().default(false), hostname: z.string().default(""), domain: z.string().default("local."),
    addresses: z.boolean().default(false), hinfo: z.boolean().default(false),
    workstation: z.boolean().default(false), browse_domain: z.boolean().default(false),
    aaaa_on_ipv4: z.boolean().default(false), a_on_ipv6: z.boolean().default(false),
  }).strict().default({}),
}).strict();
export type MDNSConfig = z.infer<typeof mdnsSchema>;
export const udpRelayInstanceSchema = z.object({
  ...annotation,
  id: integer.min(1).max(63), enabled: z.boolean(), port: integer.min(1).max(65535),
  interfaces: z.array(z.string()).min(2).max(32),
  multicast_address: z.string().ip({ version: "v4" }).refine(value => {
    const first = Number(value.split(".")[0]); return first >= 224 && first <= 239;
  }, "Use an IPv4 multicast group").nullable().default(null),
  source: z.enum(["original", "interface_address", "interface_address_and_port"]).default("original"),
}).strict();
export const udpBroadcastRelaySchema = z.object({
  ...annotation, enabled: z.boolean().default(false), instances: z.array(udpRelayInstanceSchema).max(63).default([]),
}).strict();
export type UDPRelayInstance = z.infer<typeof udpRelayInstanceSchema>;
export type UDPBroadcastRelay = z.infer<typeof udpBroadcastRelaySchema>;
export const dhcpClientSchema = z.object({
  ...annotation,
  client_id: z.string().default(""), hostname: z.string().default(""),
  route_metric: integer.min(0).max(4294967295).default(0), use_mtu: z.boolean().default(false),
  use_default_route: z.boolean().optional(),
  use_domains: z.enum(["no", "route", "yes"]).default("no"),
}).strict();
export const dnsConfigSchema = z.object({
  ...annotation,
  override_dhcp_dns: z.boolean().optional(),
  servers: z.array(z.string()).default([]),
  domains: z.array(z.object({ ...annotation, name: z.string(), route_only: z.boolean() }).strict()).default([]),
}).strict();
export const mqttSchema = z.object({
  enabled: z.boolean().default(false), endpoint: z.string().default(""), username: z.string().default(""),
  password_ref: z.string().regex(/^(?:[a-f0-9]{32})?$/).default(""),
  source_interface: z.string().default(""), interval_seconds: integer.default(60),
}).strict();
export type MqttConfig = z.infer<typeof mqttSchema>;
export const mqttPasswordReferenceSchema = z.object({ password_ref: z.string().regex(/^[a-f0-9]{32}$/) }).strict();
const mqttCountSchema = numericCounterSchema;
export const mqttStatusSchema = z.object({
  device_id: z.string(), enabled: z.boolean(),
  state: z.string(),
  error: z.string().nullable(), last_published_at_unix: integer.nonnegative().nullable(),
  connection_attempts: mqttCountSchema, reconnect_count: mqttCountSchema,
  last_connected_at_unix: integer.nonnegative().nullable(),
  last_failure: z.object({
    category: z.string(), message: z.string(), os_error_code: integer.nullable(), at_unix: integer.nonnegative(),
  }).strict().nullable(),
}).strict();
export type MqttStatus = z.infer<typeof mqttStatusSchema>;
export const dynamicDnsSchema = z.object({
  ...annotation,
  name: z.string(), enabled: z.boolean(), source_interface: z.string(), address_source: z.enum(["interface", "public_ip"]),
  tenant_id: z.string(), client_id: z.string(), secret_ref: z.string().regex(/^[a-f0-9]{32}$/),
  zone_resource_id: z.string(), record_name: z.string(), ttl_seconds: integer, interval_seconds: integer,
}).strict();
export type DynamicDnsEntry = z.infer<typeof dynamicDnsSchema>;
export const blackholeSchema = z.object({
  ...annotation,
  name: z.string().default(""), action: z.enum(["blackhole", "unreachable", "prohibit"]).default("blackhole"),
}).strict();
export type BlackholeConfig = z.infer<typeof blackholeSchema>;
export const systemSchema = z.object({ hostname: z.string().default(""), domain: z.string().default(""), timezone: z.string().default("") }).strict();
export type SystemConfig = z.infer<typeof systemSchema>;
const systemSettingStatusSchema = z.object({
  configured: z.string(), observed: z.string().nullable(), state: z.string(), error: z.string().nullable(),
});
export const systemStatusSchema = z.object({
  current_time: z.string().datetime({ precision: null }).refine(value =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(value) && Number.isFinite(Date.parse(value)),
  "Expected a UTC timestamp with at most nanosecond precision"),
  hostname: systemSettingStatusSchema, timezone: systemSettingStatusSchema,
  last_applied_at_unix: integer.nonnegative().nullable(),
});
export type SystemStatus = z.infer<typeof systemStatusSchema>;
export const timezonesSchema = z.object({ timezones: z.array(z.string()) }).strict();
export const dynamicDnsSecretReferenceSchema = z.object({ secret_ref: z.string().regex(/^[a-f0-9]{32}$/) }).strict();
export const dynamicDnsStatusSchema = z.object({
  entries: list(z.object({
    name: z.string(),
    state: z.string(),
    address: z.string().nullable(), last_checked_at_unix: integer.nonnegative().nullable(),
    last_updated_at_unix: integer.nonnegative().nullable(), error: z.string().nullable(),
  }).strict()),
}).strict();
export const rpfModeSchema = z.enum(["disabled", "loose", "strict"]);
export type RpfMode = z.infer<typeof rpfModeSchema>;
export const dropExportUrlSchema = z.string().refine(value => {
  try {
    const url = new URL(value);
    return new TextEncoder().encode(value).length <= 2048 &&
      ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname) &&
      !url.username && !url.password && !value.includes("?") && !value.includes("#") &&
      url.pathname === "/v1/firewall/drops" && url.href === value;
  } catch { return false; }
}, "Use a canonical HTTP(S) URL ending in /v1/firewall/drops, without credentials, query or fragment (maximum 2048 bytes).");
export const dropExportConfigSchema = z.object({
  url: dropExportUrlSchema,
  token_ref: z.string().regex(/^[a-f0-9]{32}$/, "A saved drop export token is required."),
  source_interface: z.string().regex(/^[A-Za-z0-9_.-]{1,15}$/, "Use a valid interface name (1..15 ASCII letters, digits, underscore, hyphen or dot).")
    .refine(value => !["lo", ".", ".."].includes(value), "Choose a managed non-loopback interface.")
    .nullable().optional(),
}).strict();
export const dropExportTokenSchema = z.string().min(1).max(4096).regex(/^[A-Za-z0-9._~+/=-]+$/, "Use a bearer token containing only ASCII letters, digits or -._~+/=.");
const rpfRuntimeFields = { mode: rpfModeSchema, family: z.literal("ipv4") };
export const rpfRuntimeSchema = z.discriminatedUnion("status", [
  z.object({
    ...rpfRuntimeFields, status: z.literal("measured"),
    rp_filter: z.record(z.enum(["0", "1", "2"])), drift: z.boolean(),
  }).strict(),
  z.object({
    ...rpfRuntimeFields, status: z.literal("simulated"), rp_filter: z.null(), drift: z.null(),
  }).strict(),
]);
export const configSchema = z.object({
  sando: sandoSchema.optional(),
  software: softwareMetadataSchema.optional(),
  ipv6_enabled: z.boolean().optional(),
  interfaces: list(interfaceSchema), routes: list(routeSchema),
  firewall: z.object({
    allow_all_icmp: z.boolean().default(true),
    drop_logging_enabled: z.boolean().default(true),
    drop_export: dropExportConfigSchema.nullable().optional(),
    rpf_mode: rpfModeSchema.default("disabled"),
    // Retired fields must fail instead of being pruned as unknown response keys.
    spoof_block: z.never().optional(),
    system_policies: z.never().optional(),
    policy: z.enum(["accept", "drop"]), rules: list(filterSchema),
    nat: z.object({ masquerade: list(masqueradeSchema), destination_rewrite: z.array(destinationRewriteSchema).optional() }).strict(),
    policies: firewallPoliciesSchema.nullable().optional(),
    input: inputFirewallSchema.nullable().optional(),
  }).strict(),
  softflowd: list(softflowdSchema),
  gateway_monitors: list(gatewayMonitorSchema).default([]),
  ntp: ntpSchema, syslog: syslogSchema, vnstat: vnstatSchema,
  mdns: mdnsSchema.optional(),
  udp_broadcast_relay: udpBroadcastRelaySchema.optional(),
  bgp: bgpSchema.optional(),
  mqtt: mqttSchema.optional(),
  discord: discordConfigSchema.optional(),
  dynamic_dns: list(dynamicDnsSchema).optional(),
  blackhole: blackholeSchema.optional(),
  system: systemSchema.optional(),
  dhcp_clients: z.record(dhcpClientSchema).optional(), dns: z.record(dnsConfigSchema).optional(),
  kernel: kernelSchema.optional(),
  // Retired public field: present at all (even [] or null) is incompatible.
  policy_rules: z.never().optional(),
}).passthrough(); // Unknown top-level sections pass through drafts unchanged so a newer backend keeps them.
export const transactionSchema = z.object({
  id: z.string(), actor: z.string(), status: z.string(),
  base_revision: revisionSchema, committed_revision: revisionSchema.nullable().default(null), candidate: configSchema, previous: configSchema,
  confirmation_deadline: timestamp.nullable(), error: optionalText, description: optionalText,
  submitted_at: timestamp.nullable(), committed_at: timestamp.nullable(),
  committed_by: optionalText, restored_from_revision: revisionSchema.optional(),
  kernel_before: kernelSchema.optional(), kernel_after: kernelSchema.optional(),
}).strict();
export const transactionSummarySchema = z.object({
  id: z.string(), actor: z.string(),
  status: z.enum(["applying", "applying_local", "pending_confirmation", "committed", "rolling_back", "rolled_back", "recovery_failed"]),
  base_revision: revisionSchema, committed_revision: revisionSchema.nullable(),
  confirmation_deadline: timestamp.nullable(), description: z.string(),
  submitted_at: timestamp, committed_at: timestamp.nullable(), committed_by: z.string(),
  restored_from_revision: revisionSchema.nullable(), has_error: z.boolean(),
}).strict();
export const transactionPageSchema = z.object({
  transactions: z.array(transactionSummarySchema), next_cursor: z.string().nullable(),
}).strict();
export const transactionsSchema = transactionPageSchema;
export const activeTransactionsSchema = z.object({ transactions: z.array(transactionSummarySchema).max(1) }).strict();
export type TransactionSummary = z.infer<typeof transactionSummarySchema>;
export type TransactionPage = z.infer<typeof transactionPageSchema>;
export const processHealthSchema = z.object({
  status: z.string(), healthy: z.boolean().nullable(), collected_at: timestamp.nullable(),
  stale: z.boolean(), runtime_available: z.boolean().optional(),
  daemon: z.object({
    pid: integer.nonnegative(), state: z.string(), healthy: z.boolean().nullable(),
    uptime_seconds: z.number().finite().nonnegative(), watchdog_enabled: z.boolean(),
  }).optional(),
  components: z.array(z.object({
    id: z.string(), component: z.string(), resource: z.string().nullable(), state: z.string(),
    healthy: z.boolean().nullable(), retrying: z.boolean(), collected_at: timestamp.nullable(),
  })),
});
export const activeAlertSchema = z.object({
  id: z.string(), component: z.string(), resource: z.string().nullable(), severity: z.string(),
  code: z.string(), message: z.string(), retrying: z.boolean(),
  first_seen_at: timestamp.nullable(), last_seen_at: timestamp.nullable(),
});
export const platformStatusSchema = z.object({ process_health: processHealthSchema, active_alerts: z.array(activeAlertSchema) });
export type PlatformStatus = z.infer<typeof platformStatusSchema>;
const platformFields = {
  process_health: processHealthSchema.optional().catch(undefined),
  active_alerts: z.array(activeAlertSchema).optional().catch(undefined),
};
export const wireguardDnsSchema = z.object({
  running: z.boolean(), refresh_interval_seconds: z.literal(60), error: z.string().nullable(),
  peers: z.array(z.object({
    interface: z.string(), public_key: z.string(), endpoint: z.string(), ipv6_enabled: z.boolean(),
    resolved_endpoint: z.string(), last_attempt_unix_ms: integer.nonnegative(), last_success_unix_ms: integer.nonnegative(),
    error: z.string().nullable(),
  }).strict()),
}).strict();
export type WireGuardDNS = z.infer<typeof wireguardDnsSchema>;
export const stateSchema: z.ZodType<StateView, z.ZodTypeDef, unknown> = z.object({
  ...platformFields,
  revision: revisionSchema, desired: configSchema, observed: z.unknown(),
  drift: z.boolean().catch(false), active_transaction: transactionSchema.optional().catch(undefined),
  runtime: z.object({ wireguard_dns: wireguardDnsSchema.optional() }).passthrough().nullable().optional(),
}).passthrough();
export const parentSchema = z.object({
  name: z.string(), kind: optionalText, index: integer.optional(), mac: optionalText,
  mtu: integer.optional(), up: z.boolean().optional(), available: z.boolean(), error: optionalText,
}).superRefine((value, context) => {
  if (value.available) {
    for (const field of ["kind", "index", "mac", "mtu", "up"] as const) {
      if (value[field] === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Required for an available parent" });
    }
  }
});
const supervisionFields = {
  retrying: z.boolean().optional(), restart_count: integer.nonnegative().optional(),
  last_error: z.string().optional(),
};
export const serviceStatusSchema = z.object({
  ...supervisionFields,
  name: z.string(), state: z.string(), pid: integer.optional(),
  started_at: timestamp.nullable().optional(), error: optionalText,
  dropped_packets: z.string().regex(/^(0|[1-9]\d*)$/).optional(),
  statistics_complete: z.boolean().optional(),
  exported_flows: numericCounterSchema.optional(),
  exported_packets: uint64Schema.optional(), exported_bytes: uint64Schema.optional(),
  exported_flow_packets: uint64Schema.optional(), exported_flow_bytes: uint64Schema.optional(),
  export_errors: uint64Schema.optional(),
  export_version: flowExportVersionSchema.optional(),
  sampling_rate: integer.positive().optional(), sampling_metadata: z.boolean().optional(),
  max_message_size: integer.positive().optional(), message_size_limit: integer.positive().optional(),
});
export const dhcpRelayStatusSchema = z.object({
  ...supervisionFields,
  interface: z.string(), state: z.string(), pid: integer.optional(),
  started_at: timestamp.nullable().optional(), error: optionalText,
});
export const dhcpRelayStatusPageSchema = z.object({
  interfaces: list(dhcpRelayStatusSchema), error: optionalText,
});
const metric = z.number().finite().nonnegative().nullable();
export const gatewayStatisticsSchema = z.object({
  ...supervisionFields,
  name: z.string(), process_state: z.string(), sample_status: z.string(), health: z.string(),
  mode: z.enum(["explicit", "dhcp"]).optional(), interface: z.string().optional(),
  resolved_source_address: z.string().nullable().optional(), resolved_gateway: z.string().nullable().optional(),
  resolved_routing_table: integer.nullable().optional(), reason: z.string().nullable().optional(),
  started_at: timestamp.nullable(), collected_at: timestamp.nullable(),
  health_changed_at: timestamp.nullable(), last_success_at: timestamp.nullable(),
  sent: integer.nonnegative(), received: integer.nonnegative(), lost: integer.nonnegative(),
  pending: integer.nonnegative(), variation_pairs: integer.nonnegative(),
  loss_percent: z.number().finite().min(0).max(100).nullable(),
  rtt_min_ms: metric, rtt_max_ms: metric, rtt_avg_ms: metric, rtt_stddev_ms: metric,
  rtt_p50_ms: metric, rtt_p95_ms: metric, rtt_variation_ms: metric, error: optionalText,
});
const sampleSchema = z.object({
  scope: z.string(), started_at: timestamp.nullable(), collected_at: timestamp, status: z.string(),
});
export const gatewayStatisticsPageSchema = z.object({ sample: sampleSchema, monitors: list(gatewayStatisticsSchema) });
export const gatewayStatisticsDetailSchema = z.object({ sample: sampleSchema, monitor: gatewayStatisticsSchema });
export const gatewayStatusPageSchema = z.object({ monitors: list(gatewayStatisticsSchema), error: optionalText });
export const applianceStatusSchema = z.object({
  ...supervisionFields,
  collector: z.string().nullable().optional(),
  last_report_date: z.string().nullable().optional(), last_report_error: z.string().nullable().optional(),
  sent_datagrams: z.string().regex(/^(0|[1-9]\d*)$/).optional(), failed_datagrams: z.string().regex(/^(0|[1-9]\d*)$/).optional(),
  destination_errors: z.array(z.string()).optional(),
  forwarding_enabled: z.boolean().optional(),
  received_records: numericCounterSchema.optional(), forwarded_deliveries: numericCounterSchema.optional(),
  captured_records: numericCounterSchema.optional(), forwarded_records: numericCounterSchema.optional(),
  failed_deliveries: numericCounterSchema.optional(),
  name: z.string(), scope: z.enum(["host", "managed"]), state: z.string(),
  pid: integer.optional(), started_at: timestamp.nullable().optional(),
  database_directory: optionalText, source: optionalText, host_source: optionalText, error: optionalText,
  sample_status: optionalText, server: z.string().nullable().optional(),
  server_time: timestamp.nullable().optional(),
  offset_ms: z.number().finite().nullable().optional(), delay_ms: z.number().finite().nullable().optional(),
  requested_step_ms: z.number().finite().nullable().optional(),
  requested_slew_ms: z.number().finite().nullable().optional(),
  uncorrected_offset_ms: z.number().finite().nullable().optional(),
  discipline: optionalText, collected_at: timestamp.nullable().optional(),
});
export const applianceStatusPageSchema = z.object({ instances: list(applianceStatusSchema), error: optionalText });
export const mdnsCounterNames = [
  "received_packets", "transmitted_packets", "received_bytes", "transmitted_bytes",
  "malformed_packets", "hop_limit_drops", "policy_drops", "duplicate_drops", "rate_limit_drops",
  "queue_drops", "oversize_drops", "unsupported_record_drops", "send_errors",
] as const;
const decimalCounter = z.string().regex(/^(0|[1-9]\d*)$/);
export const vnstatReportingSchema = z.object({
  scope: z.literal("host"),
  last_report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(value => dateVersionSchema.safeParse(`${value.replaceAll("-", ".")}.1`).success, "Invalid reporting date").nullable(),
  last_report_error: z.string().nullable(),
  sent_datagrams: decimalCounter, failed_datagrams: decimalCounter,
});
export type VnStatReporting = z.infer<typeof vnstatReportingSchema>;
export const udpRelayCounterNames = [
  "received_packets", "transmitted_packets", "received_bytes", "transmitted_bytes",
  "policy_drops", "loop_drops", "rate_limit_drops", "send_errors",
] as const;
export const udpRelayStatusSchema = z.object({
  ...supervisionFields,
  name: z.literal("udp-broadcast-relay"), instance_id: integer.min(1).max(63), scope: z.literal("managed"),
  enabled: z.boolean(), state: z.string(), port: integer, interfaces: z.array(z.string()),
  multicast_address: z.string().nullable(), source: udpRelayInstanceSchema.shape.source,
  started_at: timestamp.nullable(), collected_at: timestamp.nullable(), error: z.string().nullable().default(null),
  received_packets: decimalCounter, transmitted_packets: decimalCounter,
  received_bytes: decimalCounter, transmitted_bytes: decimalCounter,
  policy_drops: decimalCounter, loop_drops: decimalCounter, rate_limit_drops: decimalCounter, send_errors: decimalCounter,
  last_send_error: z.string().nullable(), last_send_error_at: timestamp.nullable(),
  receive_drops: decimalCounter.nullable(), statistics_complete: z.boolean(), limits: z.record(integer.nonnegative()),
});
export const udpRelayStatusPageSchema = z.object({ instances: z.array(udpRelayStatusSchema), error: z.string() });
export type UDPRelayStatus = z.infer<typeof udpRelayStatusSchema>;
export const mdnsFilterCountersSchema = z.object({
  filter: z.string(),
  matched_packets: decimalCounter, transmitted_packets: decimalCounter,
  last_used_at: timestamp.nullable(), last_transmitted_at: timestamp.nullable(),
});
export type MDNSFilterCounters = z.infer<typeof mdnsFilterCountersSchema>;
export const mdnsStatusSchema = z.object({
  ...supervisionFields,
  name: z.literal("mdns"), scope: z.literal("managed"), enabled: z.boolean(),
  state: z.enum(["disabled", "simulated", "running", "stopped", "error"]),
  started_at: timestamp.nullable(), collected_at: timestamp.nullable(), error: z.string().nullable().default(null),
  effective_interfaces: z.array(z.string()), effective_families: z.array(z.enum(["ipv4", "ipv6"])),
  reflection_enabled: z.boolean(), publishing_enabled: z.boolean(),
  filter_counters: z.array(mdnsFilterCountersSchema),
  received_packets: decimalCounter, transmitted_packets: decimalCounter,
  received_bytes: decimalCounter, transmitted_bytes: decimalCounter,
  malformed_packets: decimalCounter, hop_limit_drops: decimalCounter,
  policy_drops: decimalCounter, duplicate_drops: decimalCounter, rate_limit_drops: decimalCounter,
  queue_drops: decimalCounter, oversize_drops: decimalCounter, unsupported_record_drops: decimalCounter,
  send_errors: decimalCounter, receive_drops: decimalCounter.nullable(),
  statistics_complete: z.boolean(), warnings: z.array(z.string()), limits: z.record(integer.nonnegative()),
});
export type MDNSStatus = z.infer<typeof mdnsStatusSchema>;
export type ApplianceStatus = z.infer<typeof applianceStatusSchema>;
export const mdnsStatusPageSchema = z.object({ instances: z.array(mdnsStatusSchema).length(1), error: z.string() });
const runtimeApplianceStatusSchema = z.union([
  udpRelayStatusSchema,
  mdnsStatusSchema,
  bgpStatusSchema.extend({ name: z.literal("bgp") }),
  applianceStatusSchema.refine(value => !["mdns", "bgp", "udp-broadcast-relay"].includes(value.name), "Invalid specialized service status"),
]);
export const isApplianceStatus = (value: z.infer<typeof runtimeApplianceStatusSchema>): value is ApplianceStatus => !["mdns", "bgp", "udp-broadcast-relay"].includes(value.name);
export const runtimeSchema = z.preprocess(value => {
  if (value && typeof value === "object" && !Array.isArray(value) &&
      !("parent_interfaces" in value) && "parents" in value) {
    return { ...value, parent_interfaces: value.parents };
  }
  return value;
}, z.object({
  rpf: rpfRuntimeSchema.optional(),
  host_takeover: z.object({
    mode: z.literal("console"), phase: z.enum(["captured", "applying", "owned", "failed", "complete"]),
    error: z.string(), connectivity_confirmation_required: z.boolean(),
    items: z.array(z.object({
      resource: z.string(), disposition: z.enum(["imported", "disabled"]), reason: z.string(),
    }).strict()),
  }).strict().nullable().optional(),
  bgp: bgpStatusSchema.optional(),
  ...platformFields,
  capabilities: z.object({
    gateway_monitor_modes: z.array(z.string()).optional(),
    dhcp_gateway_monitor_address_families: z.array(z.string()).optional(),
  }).optional(),
  parent_interfaces: list(parentSchema), softflowd: list(serviceStatusSchema), error: optionalText,
  dhcp_relay: list(dhcpRelayStatusSchema),
  gateway_monitors: list(gatewayStatisticsSchema), appliance_services: list(runtimeApplianceStatusSchema),
  wireguard: list(z.object({
    interface: z.string(), public_key: z.string().nullable(), listen_port: integer.nullable(),
    peers: list(z.object({
      public_key: z.string(), endpoint: z.string().nullable(),
      rx_bytes: z.string().regex(/^(0|[1-9]\d*)$/), tx_bytes: z.string().regex(/^(0|[1-9]\d*)$/),
      last_handshake_unix_seconds: integer.nonnegative().nullable(),
    }).strict()),
  }).strict()).optional(),
  wireguard_dns: wireguardDnsSchema.optional(),
  ipv6: z.object({
    enabled: z.boolean(), status: z.enum(["measured", "simulated"]),
    disable_ipv6: z.record(z.enum(["0", "1"])).nullable(), drift: z.boolean().nullable(),
  }).strict().optional(),
  dhcp_clients: z.object({
    leases: z.record(z.object({
      client: dhcpClientSchema, address: z.string(), server: z.string(),
      acquired_at: z.number().finite().nonnegative(), lifetime: z.number().finite().nonnegative(),
      renewal: z.number().finite().nonnegative(), rebinding: z.number().finite().nonnegative(),
      routes: z.array(routeSchema), dns: z.array(z.string()), domain: z.string(),
      mtu: integer.min(1280).max(65535).nullable(),
    })), errors: z.record(z.string()),
  }).optional(),
}));
const metadata = {
  revision: revisionSchema, current: z.boolean(), transaction_id: optionalText,
  submitted_at: timestamp.nullable(), committed_at: timestamp.nullable(),
  submitted_by: optionalText, committed_by: optionalText, description: optionalText,
  restored_from_revision: revisionSchema.optional(),
};
export const revisionMetadataSchema = z.object(metadata);
export const revisionDetailSchema = z.object({ ...metadata, config: configSchema });
export const revisionPageSchema = z.object({
  revisions: list(revisionMetadataSchema), next_before_revision: revisionSchema.optional(),
});
const decimal = z.string().regex(/^-?\d+$/);
export const statisticsSchema = z.object({
  bgp: bgpStatusSchema.optional(),
  sample: sampleSchema,
  uptime: z.object({
    scope: z.enum(["host", "simulator"]),
    collected_at: timestamp.nullable(),
    status: z.enum(["available", "unavailable", "simulated"]),
    data: z.object({
      uptime_seconds: z.number().finite().nonnegative(),
      idle_seconds: z.number().finite().nonnegative(),
    }).nullable(),
    error: z.string().nullable(),
  }),
  link_diagnostics: linkDiagnosticsSchema.optional(),
  gateways: list(gatewayStatisticsSchema).optional(),
  interfaces: list(z.object({
    name: z.string(), index: integer.optional(), kind: z.string(), ownership: z.string(),
    mtu: integer, admin_up: z.boolean(), oper_state: z.string(), mac: optionalText,
    status: z.string(), counter_bits: z.union([z.literal(32), z.literal(64)]).optional(),
    counters: z.record(decimal).nullable(), error: optionalText,
  })),
  protocols: list(z.object({
    name: z.string(), status: z.string(), groups: z.record(z.record(decimal)).nullable(), error: optionalText,
  })),
});
export interface Config extends z.infer<typeof configSchema> {
  discord?: DiscordConfig;
}
export type ManagedInterface = z.infer<typeof interfaceSchema>;
export type Route = z.infer<typeof routeSchema>;
export type FilterRule = z.infer<typeof filterSchema>;
export type MasqueradeRule = z.infer<typeof masqueradeSchema>;
export type SoftflowdConfig = z.infer<typeof softflowdSchema>;
export type Peer = z.infer<typeof peerSchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export interface StateView {
  runtime?: { wireguard_dns?: WireGuardDNS } | null;
  process_health?: PlatformStatus["process_health"];
  active_alerts?: PlatformStatus["active_alerts"];
  revision: string;
  desired: Config;
  observed?: unknown;
  drift: boolean;
  active_transaction?: Transaction;
}
export type RuntimeState = z.infer<typeof runtimeSchema>;
export type DHCPRelayStatus = z.infer<typeof dhcpRelayStatusSchema>;
export type ParentInterface = z.infer<typeof parentSchema>;
export type Revision = z.infer<typeof revisionDetailSchema>;
export type RevisionMetadata = z.infer<typeof revisionMetadataSchema>;
export type Statistics = z.infer<typeof statisticsSchema>;
export type GatewayMonitor = z.infer<typeof gatewayMonitorSchema>;
export type ExplicitGatewayMonitor = z.infer<typeof explicitGatewayMonitorSchema>;
export type GatewayStatistics = z.infer<typeof gatewayStatisticsSchema>;
export type GatewayStatisticsPage = z.infer<typeof gatewayStatisticsPageSchema>;
const connectionCount = z.number().int().nonnegative();
const connectionPort = connectionCount.max(65535).nullable();
const connectionTupleSchema = z.object({
  source: z.string(), destination: z.string(), source_port: connectionPort, destination_port: connectionPort,
  icmp_id: connectionPort, icmp_type: connectionCount.max(255).nullable(), icmp_code: connectionCount.max(255).nullable(), zone: connectionPort,
}).strict();
const connectionCountersSchema = z.object({ packets: z.string().regex(/^(0|[1-9]\d*)$/), bytes: z.string().regex(/^(0|[1-9]\d*)$/) }).strict().nullable();
export const connectionsPageSchema = z.object({
  schema: z.literal("netcontrol-connections/v1"),
  sample: z.object({ scope: z.string(), started_at: timestamp, collected_at: timestamp, status: z.enum(["available", "partial", "simulated"]) }).strict(),
  summary: z.object({ total: connectionCount.nullable(), matched: connectionCount.nullable(), returned: connectionCount, accounting_unavailable: connectionCount.nullable() }).strict(),
  limit: connectionCount.min(1).max(1000), offset: connectionCount.max(1000000), next_offset: connectionCount.max(1000000).nullable(),
  connections: z.array(z.object({
    id: z.string().regex(/^(0|[1-9]\d*)$/).nullable(), zone: connectionCount.max(65535), family: z.enum(["ipv4", "ipv6"]),
    protocol: connectionCount.max(255), protocol_name: z.enum(["tcp", "udp", "icmp", "icmpv6", "sctp", "other"]),
    state: z.string(), tcp_state: connectionCount.max(255).nullable(), status: connectionCount.max(4294967295),
    seen_reply: z.boolean(), assured: z.boolean(), source_nat: z.boolean(), destination_nat: z.boolean(), mark: connectionCount.max(4294967295),
    timeout_seconds: connectionCount.nullable(), original: connectionTupleSchema, reply: connectionTupleSchema,
    original_counters: connectionCountersSchema, reply_counters: connectionCountersSchema,
  }).strict()),
}).strict();
export type ConnectionsPage = z.infer<typeof connectionsPageSchema>;
export type Connection = ConnectionsPage["connections"][number];
export const connectionDeletionSchema = z.object({ status: z.enum(["deleted", "flushed"]), scope: z.string() }).strict();
export const upgradeVersionSchema = dateVersionSchema;
export const upgradeJobSchema = z.object({
  id: z.string(), version: upgradeVersionSchema, status: z.string(), created_at: timestamp, updated_at: timestamp,
  error: z.string().nullable(), last_successful_version: upgradeVersionSchema.nullable(),
}).strict();
export const upgradeStatusSchema = z.object({
  enabled: z.boolean(), repository: z.string().nullable(), job: upgradeJobSchema.nullable(), last_successful_version: upgradeVersionSchema.nullable(),
}).strict();
export type UpgradeJob = z.infer<typeof upgradeJobSchema>;
export type UpgradeStatus = z.infer<typeof upgradeStatusSchema>;
export type ApplianceService = "ntp" | "syslog" | "vnstat";
export type RepairService = "softflowd" | "dhcp-relay" | "gateway-monitoring" | "mdns" | "udp-broadcast-relay" | ApplianceService;
export interface PackageRequest {
  base_revision: string;
  confirm_timeout_seconds: number;
  config: Config;
  description?: string;
}
export const knownStatuses = ["applying", "applying_local", "pending_confirmation", "committed", "rolling_back", "rolled_back", "recovery_failed"];
export const terminal = (transaction: Transaction): boolean =>
  transaction.status === "committed" || transaction.status === "rolled_back";
