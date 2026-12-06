import { activeTransactionPage } from "../fixtures";
import { mount, flushPromises, type DOMWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import InterfacesView from "@/views/InterfacesView.vue";
import LoopbacksView from "@/views/LoopbacksView.vue";
import InterfaceDetailView from "@/views/InterfaceDetailView.vue";
import VLANsView from "@/views/VLANsView.vue";
import RoutesView from "@/views/RoutesView.vue";
import NATView from "@/views/NATView.vue";
import ConnectionsView from "@/views/ConnectionsView.vue";
import FirewallView from "@/views/FirewallView.vue";
import SettingsView from "@/views/SettingsView.vue";
import HomeAssistantView from "@/views/HomeAssistantView.vue";
import DynamicDnsView from "@/views/DynamicDnsView.vue";
import FirewallInputView from "@/views/FirewallInputView.vue";
import WireGuardView from "@/views/WireGuardView.vue";
import TunnelsView from "@/views/TunnelsView.vue";
import DHCPRelayView from "@/views/DHCPRelayView.vue";
import RelayStatus from "@/components/feature/RelayStatus.vue";
import ServiceWorkerStatus from "@/components/feature/ServiceWorkerStatus.vue";
import ServiceRepair from "@/components/feature/ServiceRepair.vue";
import SystemUpgrade from "@/components/feature/SystemUpgrade.vue";
import FieldInput from "@/components/base/FieldInput.vue";
import PhysicalInterfaceEditor from "@/components/feature/PhysicalInterfaceEditor.vue";
import ResourceRowEditor from "@/components/feature/ResourceRowEditor.vue";
import ResourceFilters from "@/components/feature/ResourceFilters.vue";
import ResourceTable from "@/components/feature/ResourceTable.vue";
import DHCPRetryButton from "@/components/feature/DHCPRetryButton.vue";
import ConfigDiff from "@/components/feature/ConfigDiff.vue";
import NTPView from "@/views/NTPView.vue";
import SyslogView from "@/views/SyslogView.vue";
import VnStatView from "@/views/VnStatView.vue";
import ServiceMaintenanceView from "@/views/ServiceMaintenanceView.vue";
import SoftflowdView from "@/views/SoftflowdView.vue";
import GatewayMonitorsView from "@/views/GatewayMonitorsView.vue";
import GatewayStatisticsPanel from "@/components/feature/GatewayStatisticsPanel.vue";
import InterfaceInventory from "@/components/feature/InterfaceInventory.vue";
import DatasetStatus from "@/components/base/DatasetStatus.vue";
import JsonPanel from "@/components/base/JsonPanel.vue";
import * as api from "@/services/netcontrol";
import { ApiFailure } from "@/services/api";
import { useControllerStore } from "@/stores/controller";
import { configSchema, dhcpClientSchema, runtimeSchema } from "@/types/domain";
import { displayResourceValue } from "@/services/resourceCollections";
import { cloneConfig, differences, requiredPermissions, validateConfig } from "@/services/configuration";
import { config, state, runtime, transaction, gatewayStatistics, monitor, statistics, connections, vnstatReporting, wireguardDns, mqttStatus, processHealthSnapshot, systemStatus } from "../fixtures";
import type { Component } from "vue";
import { bgpConfig, bgpRoutes } from "../bgpFixtures";
import { dragRule } from "../dragRule";
import { relayStatistics } from "../serviceTelemetryFixtures";

const box = { template: "<div><slot /></div>" };
const stubs = {
  VAlert: box, VDivider: true, VCard: box, VCardText: box, VCardActions: box, VTable: { template: "<table><slot /></table>" },
  VBtn: { props: ["disabled"], template: '<button :disabled="disabled"><slot /></button>' },
  VChip: { props: ["color", "size", "variant"], template: '<span class="status-chip" :data-color="color"><slot /></span>' },
  VSwitch: { props: ["modelValue", "label", "disabled"], emits: ["update:modelValue"], template: '<label>{{ label }}<input type="checkbox" :checked="modelValue" :disabled="disabled" @change="$emit(\'update:modelValue\', $event.target.checked)"></label>' },
  VDialog: { props: ["modelValue"], template: '<div v-if="modelValue" role="dialog"><slot /></div>' },
  VSelect: { props: ["modelValue", "label", "items", "disabled"], emits: ["update:modelValue"], template: '<label>{{ label }}<select :disabled="disabled" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option value="">Select</option><option v-for="item in items" :key="item.value ?? item" :value="item.value ?? item">{{ item.title ?? item }}</option></select></label>' },
  VTextField: true, VAutocomplete: true, VNumberInput: true, VTextarea: true, VCheckbox: true, VCombobox: true, VBtnToggle: true, VIcon: true, VExpansionPanels: box, VExpansionPanel: box, VExpansionPanelTitle: box, VExpansionPanelText: box,
  DatasetStatus: true, JsonPanel: true, VProgressLinear: true,
};
beforeEach(() => {
  setActivePinia(createPinia());
  const store = useControllerStore();
  store.connected = true; store.state.data = state(); store.runtime.data = runtime();
  vi.spyOn(api, "getMqttStatus").mockResolvedValue(mqttStatus());
  vi.spyOn(api, "getDHCPRelayStatistics").mockResolvedValue(relayStatistics());
  vi.spyOn(api, "getGatewayStatistics").mockResolvedValue({ sample: statistics().sample, monitors: [] });
  vi.spyOn(api, "getVnStatReporting").mockResolvedValue(vnstatReporting());
  vi.spyOn(api, "getSystemUpgrade").mockResolvedValue({ enabled: false, repository: null, job: null, last_successful_version: null });
  vi.spyOn(api, "getSystemStatus").mockResolvedValue(systemStatus());
  vi.spyOn(api, "getDiscoveredInterfaces").mockImplementation(async () => (store.state.data?.desired.interfaces ?? []).map((link, index) => ({ name: link.name, kind: link.kind, index, mac: null, mtu: link.mtu, up: link.up, addresses: [...link.addresses], ownership: "managed" as const, role: null, addressing_type: null })));
});
async function render(component: Component, path: string, props: Record<string, unknown> = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:pathMatch(.*)*", component }] });
  await router.push(path); await router.isReady();
  const wrapper = mount(component, { props, global: { plugins: [router], stubs } });
  await flushPromises();
  return wrapper;
}
function cellValue(cell: Pick<DOMWrapper<Element>, "element">): string {
  const content = cell.element.cloneNode(true) as Element;
  content.querySelectorAll(".compact-cell-label").forEach(label => label.remove());
  return (content.textContent ?? "").trim();
}
describe("October 17 frontend workflows", () => {
  it.each(["lan", "wan", "unassigned"] as const)("shows DHCP relay interface display names and the %s role in the existing column", async role => {
    const store = useControllerStore();
    store.draft = cloneConfig(store.state.data!.desired);
    const link = store.draft.interfaces[0]!;
    link.role = role;
    link.metadata = { display_name: "Office network ".repeat(8).trim(), description: "Not the display name" };
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    expect(wrapper.get(".relay-interface-name").text()).toBe(link.name.toUpperCase());
    expect(wrapper.get(".relay-interface-role").text()).toBe(role === "unassigned" ? "Unassigned" : role.toUpperCase());
    expect(wrapper.get(".relay-interface-description").text()).toBe(link.metadata.display_name);
    expect(wrapper.get(".relay-interface-description").attributes("title")).toBe(link.metadata.display_name);
    expect(wrapper.text()).not.toContain("Not the display name");
    expect(wrapper.findAll("thead th")).toHaveLength(7);
    wrapper.unmount();
  });
  it("keeps DHCP relay interface names and roles when no display name is configured", async () => {
    const store = useControllerStore();
    delete store.state.data!.desired.interfaces[0]!.metadata;
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    expect(wrapper.get(".relay-interface-name").text()).toBe("LAB0");
    expect(wrapper.get(".relay-interface-role").text()).toBe("LAN");
    expect(wrapper.find(".relay-interface-description").exists()).toBe(false);
    expect(store.draft).toBeNull();
    wrapper.unmount();
  });
  it("shows recovering workers and retains last failure history without changing configuration", async () => {
    const store = useControllerStore(), desired = cloneConfig(store.state.data!.desired);
    const wrapper = mount(ServiceWorkerStatus, { props: { status: {
      state: "error", retrying: true, restart_count: 2, error: "Link down", last_error: "Link down",
    } } });
    expect(wrapper.text()).toBe("Recovering");
    expect(wrapper.attributes("title")).toContain("Restart count: 2");
    await wrapper.setProps({ status: { state: "running", retrying: false, restart_count: 2, last_error: "Link down" } });
    expect(wrapper.text()).toBe("Running");
    expect(wrapper.attributes("title")).toContain("Last failure: Link down");
    expect(wrapper.attributes("title")).not.toContain("Current error");
    expect(store.draft).toBeNull(); expect(cloneConfig(store.state.data!.desired)).toEqual(desired);
    wrapper.unmount();
  });
  it("keeps syslog delivery failures out of page banners and leaves the editor usable", async () => {
    const store = useControllerStore();
    store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [{
      name: "syslog", scope: "host", state: "running", destination_errors: ["collector.example: disconnected"],
      source: "journald", host_source: "/run/systemd/journal/syslog",
      failed_deliveries: 3, captured_records: 10, forwarded_records: 7,
    }] });
    const wrapper = await render(SyslogView, "/services/syslog");
    expect(wrapper.text()).toContain("Running");
    expect(wrapper.text()).toContain("Source: journald");
    expect(wrapper.get('[title="/run/systemd/journal/syslog"]').text()).toContain("Source: journald");
    expect(wrapper.text()).not.toContain("missed destination deliveries");
    expect(wrapper.text()).toContain("collector.example: disconnected");
    expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    expect(wrapper.findAll("button").find(button => button.text() === "Add remote syslog server")!.attributes("disabled")).toBeUndefined();
    expect(store.draft).toBeNull();
    store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [{
      name: "syslog", scope: "host", state: "running", destination_errors: [], failed_deliveries: 0,
      last_error: "collector.example: disconnected",
    }] });
    await flushPromises();
    expect(wrapper.text()).not.toContain("Source:");
    expect(wrapper.text()).not.toContain("missed destination deliveries");
    expect(wrapper.find('[title*="Last failure: collector.example: disconnected"]').exists()).toBe(true);
    wrapper.unmount();
  });
  it.each(["available", "failed"])("keeps NTP sample time historical and independent of the current firewall clock (%s)", async outcome => {
    const store = useControllerStore();
    const serverTime = "2026-01-02T03:04:05.987+02:00";
    store.state.data!.desired.ntp = { enabled: true, servers: ["other.example", "clock.example"] };
    store.state.data!.desired.system = { hostname: "", domain: "", timezone: "America/Los_Angeles" };
    store.runtime.data = null;
    store.runtime.loading = true;
    store.runtime.stale = false;
    const wrapper = await render(NTPView, "/services/ntp");
    try {
      expect(wrapper.find("time").exists()).toBe(false);
      const sample = {
        name: "ntp", scope: "host", state: outcome === "available" ? "running" : "error",
        sample_status: "available", server: "clock.example", server_time: serverTime,
        error: outcome === "failed" ? "NTP read failed" : undefined,
      };
      store.runtime.loading = false;
      store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [sample] });
      await flushPromises();
      if (outcome === "failed") {
        expect(wrapper.find("time").exists()).toBe(false);
        expect(wrapper.find('[title*="NTP read failed"]').exists()).toBe(true);
        return;
      }
      expect(wrapper.get("thead").text()).not.toContain("Server time");
      expect(wrapper.findAll("tbody tr")[0]!.find('[title*="Last sync server time"]').exists()).toBe(false);
      expect(wrapper.findAll("tbody tr")[1]!.get('[title*="Last sync server time"]').attributes("title"))
        .toContain("Last sync server time (America/Los_Angeles): 2026-01-01 17:04:05");
      expect(wrapper.get("output").text()).toBe("2026-11-19 00:58:31");
      expect(store.runtime.data!.appliance_services[0]).toHaveProperty("server_time", serverTime);
      store.draft = cloneConfig(store.state.data!.desired);
      store.draft.system = { hostname: "", domain: "", timezone: "Asia/Kolkata" };
      await flushPromises();
      expect(wrapper.get("output").text()).toBe("2026-11-19 00:58:31");
      store.state.data = {
        ...store.state.data!, desired: { ...store.state.data!.desired, system: { hostname: "", domain: "", timezone: "Asia/Kolkata" } },
      };
      await flushPromises();
      expect(wrapper.get("output").text()).toBe("2026-11-19 14:28:31");
      store.state.data = {
        ...store.state.data, desired: { ...store.state.data.desired, system: { hostname: "", domain: "", timezone: "" } },
      };
      await flushPromises();
      expect(wrapper.get("output").attributes("aria-label")).toBe("Current firewall time (UTC)");
      expect(wrapper.get("output").text()).toBe("2026-11-19 08:58:31");
      store.runtime.stale = true;
      await flushPromises();
      expect(wrapper.find("time").exists()).toBe(false);
      store.runtime.stale = false;
      store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [{ ...sample, server_time: null }] });
      await flushPromises();
      expect(wrapper.find("time").exists()).toBe(false);
      expect(wrapper.findAll("tbody tr")[1]!.find('[title*="Last sync server time"]').exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it("syncs from the saved server row and accepts a matching worker sample even when time moves backward", async () => {
    vi.useFakeTimers();
    const store = useControllerStore();
    store.state.data!.desired.ntp = { enabled: true, servers: ["clock.example", "other.example"] };
    store.state.stale = false; store.runtime.stale = false;
    const previousWorker = {
      name: "ntp", scope: "host" as const, state: "running", sample_status: "available",
      server: "clock.example", started_at: "2026-11-19T03:00:00Z",
      server_time: "2026-11-19T03:01:00.123Z", collected_at: "2026-11-19T03:01:00.123Z",
    };
    const newWorker = {
      ...previousWorker, started_at: "2026-11-18T03:00:00Z",
      server_time: "2026-11-18T03:01:00.987654Z", collected_at: "2026-11-18T03:01:00.987654Z",
      offset_ms: -123.456, requested_step_ms: -123.456, delay_ms: 1.25,
    };
    store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [previousWorker] });
    vi.spyOn(api, "getPlatformStatus").mockResolvedValue(processHealthSnapshot());
    const read = vi.spyOn(api, "getApplianceStatus").mockResolvedValue({ instances: [previousWorker], error: "" });
    let finish!: (value: Awaited<ReturnType<typeof api.restartProcess>>) => void;
    const restart = vi.spyOn(api, "restartProcess").mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const wrapper = await render(NTPView, "/services/ntp");
    try {
      const buttons = wrapper.findAll("button").filter(button => button.text() === "Sync now");
      expect(buttons).toHaveLength(2);
      expect(wrapper.findAll("th").map(header => header.text()).slice(-2)).toEqual(["Sync", "Actions"]);
      expect(buttons[0]!.element.closest("td")?.nextElementSibling?.querySelector('[aria-label="Edit clock.example"]')).not.toBeNull();
      expect(buttons[0]!.element.closest("td")?.querySelector('[aria-label="Edit clock.example"]')).toBeNull();
      expect(buttons[0]!.element.closest("tr")?.textContent).toContain("clock.example");
      expect(buttons[1]!.element.closest("tr")?.textContent).toContain("other.example");
      expect(buttons[0]!.attributes("title")).toContain("Immediately steps");
      const before = cloneConfig(store.state.data!.desired);
      await buttons[0]!.trigger("click"); await buttons[1]!.trigger("click"); await flushPromises();
      expect(restart).toHaveBeenCalledOnce();
      expect(restart).toHaveBeenCalledWith("ntp");
      expect(wrapper.text()).toContain("Requesting sync...");
      expect(wrapper.find("time").exists()).toBe(false);
      finish({ target: "ntp", status: "restarted", worker: newWorker }); await flushPromises();
      expect(wrapper.text()).toContain("Sync requested.");
      expect(wrapper.text()).not.toContain("Synchronized");
      expect(wrapper.find("time").exists()).toBe(false);
      const clockReads = vi.mocked(api.getSystemStatus).mock.calls.length;
      read.mockResolvedValue({ instances: [newWorker], error: "" });
      await vi.advanceTimersByTimeAsync(3000); await flushPromises();
      expect(read).toHaveBeenCalledWith("ntp", expect.any(AbortSignal));
      expect(wrapper.get('[title*="Last sync server time"]').attributes("title")).toContain("Last sync server time (UTC): 2026-11-18 03:01:00");
      expect(api.getSystemStatus).toHaveBeenCalledTimes(clockReads + 1);
      expect(store.runtime.data!.appliance_services[0]).toHaveProperty("server_time", previousWorker.server_time);
      expect(wrapper.get("thead").text()).toContain("Requested step");
      expect(wrapper.text()).toContain("-123.456 ms");
      expect(wrapper.text()).not.toContain("Requested slew");
      expect(store.draft).toBeNull();
      expect(cloneConfig(store.state.data!.desired)).toEqual(before);
      read.mockRejectedValue(new ApiFailure("HTTP 503: NTP status unavailable", 503));
      await vi.advanceTimersByTimeAsync(3000); await flushPromises();
      expect(wrapper.get('[role="alert"]').text()).toContain("NTP status unavailable");
      expect(wrapper.find("time").exists()).toBe(false);
      const calls = read.mock.calls.length;
      wrapper.unmount();
      await vi.advanceTimersByTimeAsync(6000);
      expect(read).toHaveBeenCalledTimes(calls);
    } finally { wrapper.unmount(); store.$dispose(); vi.useRealTimers(); }
  });
  it.each([403, 409, 503])("keeps NTP sync HTTP %s failures inline without automatic resubmission", async code => {
    const store = useControllerStore();
    store.state.data!.desired.ntp = { enabled: true, servers: ["clock.example"] };
    store.state.stale = false;
    const restart = vi.spyOn(api, "restartProcess").mockRejectedValue(new ApiFailure(`HTTP ${code}: Sync rejected`, code, undefined, code >= 500));
    const read = vi.spyOn(api, "getApplianceStatus").mockResolvedValue({ instances: [], error: "NTP status unavailable" });
    const wrapper = await render(NTPView, "/services/ntp");
    try {
      await wrapper.get('button[aria-label="Sync now clock.example"]').trigger("click"); await flushPromises();
      expect(wrapper.get('[role="alert"]').text()).toContain(`HTTP ${code}`);
      expect(restart).toHaveBeenCalledOnce();
      expect(wrapper.get('button[aria-label="Sync now clock.example"]').attributes("disabled")).toBe(code === 403 ? "" : undefined);
      if (code === 503) expect(read).toHaveBeenCalledWith("ntp", expect.any(AbortSignal));
      expect(store.draft).toBeNull();
    } finally { wrapper.unmount(); store.$dispose(); }
  });
  it("disables NTP sync for unsaved servers and conflicting operations, and labels simulator requests", async () => {
    const store = useControllerStore();
    store.state.data!.desired.ntp = { enabled: true, servers: ["clock.example"] };
    store.state.stale = false;
    store.draft = cloneConfig(store.state.data!.desired);
    store.draft.ntp.servers.push("draft.example");
    const restart = vi.spyOn(api, "restartProcess").mockResolvedValue({ target: "ntp", status: "simulated" });
    vi.spyOn(api, "getPlatformStatus").mockResolvedValue(processHealthSnapshot());
    const read = vi.spyOn(api, "getApplianceStatus");
    const wrapper = await render(NTPView, "/services/ntp");
    try {
      const saved = () => wrapper.get('button[aria-label="Sync now clock.example"]');
      expect(wrapper.get('button[aria-label="Sync now draft.example"]').attributes("disabled")).toBeDefined();
      store.busy = true; await flushPromises();
      expect(saved().attributes("disabled")).toBeDefined();
      store.busy = false; store.upgradePending = true; await flushPromises();
      expect(saved().attributes("disabled")).toBeDefined();
      store.upgradePending = false; await flushPromises();
      const before = cloneConfig(store.draft);
      await saved().trigger("click"); await flushPromises();
      expect(wrapper.text()).toContain("Simulated; the appliance clock was not changed.");
      expect(restart).toHaveBeenCalledOnce();
      expect(read).not.toHaveBeenCalled();
      expect(store.draft).toEqual(before);
    } finally { wrapper.unmount(); store.$dispose(); }
  });
  it("does not display an NTP sync result after the firewall connection changes", async () => {
    const store = useControllerStore();
    store.state.data!.desired.ntp = { enabled: true, servers: ["clock.example"] }; store.state.stale = false;
    let finish!: (value: Awaited<ReturnType<typeof api.restartProcess>>) => void;
    vi.spyOn(api, "restartProcess").mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const wrapper = await render(NTPView, "/services/ntp");
    try {
      await wrapper.get('button[aria-label="Sync now clock.example"]').trigger("click"); await flushPromises();
      store.sessionVersion++; await flushPromises();
      finish({ target: "ntp", status: "simulated" }); await flushPromises();
      expect(wrapper.text()).not.toContain("Sync requested");
      expect(wrapper.text()).not.toContain("Simulated; the appliance clock");
    } finally { wrapper.unmount(); store.$dispose(); }
  });
  it("shows NTP recovery without displaying retained measurements as fresh", async () => {
    const store = useControllerStore();
    store.state.data!.desired.ntp = { enabled: true, servers: ["clock.example"] };
    store.runtime.stale = false;
    store.runtime.data = runtimeSchema.parse({ ...runtime(), appliance_services: [{
      name: "ntp", scope: "host", state: "error", retrying: true, restart_count: 2,
      last_error: "Clock permission denied", sample_status: "available", offset_ms: 17.2,
      server_time: "2026-01-02T03:04:05.987Z",
    }] });
    const wrapper = await render(NTPView, "/services/ntp");
    expect(wrapper.text()).toContain("Recovering");
    expect(wrapper.text()).not.toContain("17.2 ms");
    expect(wrapper.find("time").exists()).toBe(false);
    expect(wrapper.find('[title*="Clock permission denied"]').exists()).toBe(true);
    expect(store.readOnlyReason).toBe("");
    wrapper.unmount();
  });
  it("shows recovering gateways without presenting retained samples as fresh", async () => {
    const store = useControllerStore();
    store.state.data!.desired.gateway_monitors = [monitor()];
    store.gatewayStatistics.stale = false;
    const sample = { ...gatewayStatistics(), retrying: true, restart_count: 2, last_error: "Link down" };
    store.gatewayStatistics.data = { sample: statistics().sample, monitors: [sample] };
    const wrapper = await render(GatewayStatisticsPanel, "/gateway-monitors", { name: sample.name });
    const measurement = (key: string) => wrapper.findAll("dt").find(item => item.text() === key)!.element.nextElementSibling!.textContent!.trim();
    expect(measurement("Worker")).toBe("Recovering");
    expect(measurement("Sample")).toBe("stale");
    expect(measurement("Health")).toBe("unknown");
    expect(wrapper.find('[title*="Restart count: 2"]').exists()).toBe(true);
    expect(store.draft).toBeNull();
    wrapper.unmount();
  });
  it.each([true, false])("stages one DHCP DNS override choice (%s) for every configured interface", async value => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push(
      { ...desired.interfaces[0]!, name: "wan0", role: "wan", up: false },
      { ...desired.interfaces[0]!, name: "spare0", role: "unassigned" },
    );
    desired.dns = { lab0: {
      servers: ["192.0.2.53"], domains: [{ name: "example.test", route_only: true }],
      override_dhcp_dns: !value, metadata: { display_name: "Resolver", description: "" },
    } };
    const before = cloneConfig(desired), submit = vi.spyOn(api, "submitPackage");
    store.stage(desired);
    store.draft!.ntp = { enabled: true, servers: ["time.example.test"] };
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-dhcp-dns")!;
      toggle.vm.$emit("update:modelValue", value);
      await flushPromises();
      await wrapper.get("form").trigger("submit");
      expect(Object.keys(store.draft!.dns!)).toEqual(["lab0", "wan0", "spare0"]);
      for (const link of desired.interfaces) expect(store.draft!.dns![link.name]!.override_dhcp_dns).toBe(value);
      expect(store.draft!.dns!.lab0).toEqual({ ...before.dns!.lab0, override_dhcp_dns: value });
      expect(store.draft!.dns!.wan0).toEqual({ servers: [], domains: [], override_dhcp_dns: value });
      expect(store.draft!.ntp.servers).toEqual(["time.example.test"]);
      expect(requiredPermissions(differences(before, store.draft!))).toContain("interfaces.write");
      expect(wrapper.text()).toContain("Interfaces without configured DNS servers still use DHCP DNS");
      expect(cloneConfig(store.state.data!.desired)).toEqual(before);
      expect(submit).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("shows mixed DHCP DNS overrides without silently changing them on an unrelated save", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push({ ...desired.interfaces[0]!, name: "wan0", role: "wan" });
    desired.dns = { lab0: { servers: [], domains: [], override_dhcp_dns: false } };
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-dhcp-dns")!;
      expect(toggle.attributes("indeterminate")).toBe("true");
      expect(wrapper.text()).toContain("Current interfaces have different values");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.dns).toEqual(desired.dns);
      toggle.vm.$emit("update:modelValue", true);
      await flushPromises();
      expect(wrapper.text()).not.toContain("Current interfaces have different values");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.dns!.lab0!.override_dhcp_dns).toBe(true);
      expect(store.draft!.dns!.wan0!.override_dhcp_dns).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it("renders export instance names as plain text while keeping the edit action", async () => {
    const wrapper = await render(SoftflowdView, "/services/netflow");
    expect(wrapper.find("tbody").text()).toContain("capture");
    expect(wrapper.findAll("tbody a").some(link => link.text() === "capture")).toBe(false);
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.find('tr[aria-label="Export editor"]').exists()).toBe(true);
    expect(wrapper.find('tr[aria-label="Export options"]').attributes("style")).toContain("display: none");
    await wrapper.findAll("button").find(button => button.text() === "Show advanced")!.trigger("click");
    expect(wrapper.find('tr[aria-label="Export options"]').attributes("style") ?? "").not.toContain("display: none");
    expect(wrapper.findComponent(FieldInput).exists()).toBe(true);
    wrapper.unmount();
  });
  it("shows cumulative capture drops as a colored chip column without a warning banner or staging a change", async () => {
    const store = useControllerStore();
    store.runtime.data = runtimeSchema.parse({
      ...runtime(),
      softflowd: [{ name: "capture", state: "running", dropped_packets: "1234567", statistics_complete: false }],
    });
    const wrapper = await render(SoftflowdView, "/services/netflow");
    expect(wrapper.findAll("th").map(header => header.text())).toEqual(expect.arrayContaining(["Observed", "State", "Dropped packets"]));
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Observed enabled / runtime");
    expect(wrapper.text()).not.toContain("Capture statistics are incomplete");
    const chips = () => wrapper.findAll("tbody tr")[0]!.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")]);
    expect(chips().at(-3)).toEqual(["1,234,567", "red"]);
    expect(chips().at(-4)).toEqual(["Running", "success"]);
    expect(wrapper.find('[title*="capture statistics are incomplete"]').exists()).toBe(true);
    expect(store.runtime.data.softflowd[0]?.state).toBe("running");
    expect(store.draft).toBeNull();
    for (const [dropped, color] of [["0", "green"], ["5", "yellow"], ["1000", "orange"]] as const) {
      store.runtime.data = runtimeSchema.parse({ ...runtime(), softflowd: [{ name: "capture", state: "running", dropped_packets: dropped, statistics_complete: true }] });
      await flushPromises();
      expect(chips().at(-3)![1]).toBe(color);
    }
    store.runtime.data = runtime(); await flushPromises();
    expect(chips().at(-3)).toEqual(["—", "default"]);
    wrapper.unmount();
  });
  it("keeps export configuration in the inline editor and never clamps values on version changes", async () => {
    const store = useControllerStore(), draft = config();
    draft.routes[0]!.metric = 42;
    draft.softflowd[0]!.sampling_rate = 20000;
    draft.softflowd[0]!.max_message_size = 1500;
    store.stage(draft);
    const submit = vi.spyOn(api, "submitPackage"), confirm = vi.spyOn(window, "confirm"), alert = vi.spyOn(window, "alert");
    const wrapper = await render(SoftflowdView, "/services/netflow");
    try {
      await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      const field = (key: string) => editor.findAllComponents(FieldInput).find(input => input.props("field").key === key)!;
      expect(field("export_version").props("field").choices?.map(choice => choice.value)).toEqual([5, 10]);
      expect(field("sampling_rate").props("field").label).toBe("Sampling rate (1 in 20000)");
      expect(field("max_message_size").props("modelValue")).toBe(1500);
      expect(wrapper.find('tr[aria-label="Export options"]').attributes("style")).toContain("display: none");
      field("export_version").vm.$emit("update:modelValue", 5);
      await flushPromises();
      expect(field("sampling_rate").props("modelValue")).toBe(20000);
      expect(field("sampling_rate").props("field").hint).toContain("16383");
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      await flushPromises();
      expect(editor.props("errors")["editor.sampling_rate"]).toEqual(["Must be an integer 1..16383"]);
      expect(editor.props("form").sampling_rate).toBe(20000);
      expect(store.draft!.softflowd[0]!.export_version).toBe(10);
      expect(wrapper.find('tr[aria-label="Export options"]').attributes("style") ?? "").not.toContain("display: none");
      field("sampling_rate").vm.$emit("update:modelValue", 4);
      field("max_message_size").vm.$emit("update:modelValue", 131);
      await flushPromises();
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      await flushPromises();
      expect(editor.props("errors")["editor.max_message_size"]).toEqual(["Must be an integer 132..65507"]);
      expect(editor.props("form").max_message_size).toBe(131);
      expect(store.draft!.softflowd[0]!.max_message_size).toBe(1500);
      field("max_message_size").vm.$emit("update:modelValue", 132);
      await flushPromises();
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      await flushPromises();
      expect(store.draft!.softflowd[0]).toMatchObject({ export_version: 5, sampling_rate: 4, max_message_size: 132, enabled: false });
      expect(store.draft!.routes[0]!.metric).toBe(42);
      expect(submit).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled(); expect(alert).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("uses the byte-cap default only for new exports and preserves omission when editing", async () => {
    const store = useControllerStore();
    const wrapper = await render(SoftflowdView, "/services/netflow");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add NetFlow/IPFIX export")!.trigger("click");
      let editor = wrapper.getComponent(ResourceRowEditor);
      const field = (key: string) => editor.findAllComponents(FieldInput).find(input => input.props("field").key === key)!;
      expect(field("max_message_size").props("modelValue")).toBe(1200);
      expect(field("max_message_size").props("field").hint).toContain("blank = server default (1200)");
      expect(field("sampling_rate").props("field").label).toBe("Sampling rate (Unsampled)");
      await editor.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
      editor = wrapper.getComponent(ResourceRowEditor);
      expect(field("max_message_size").props("modelValue")).toBeUndefined();
      field("max_message_size").vm.$emit("update:modelValue", "");
      await flushPromises();
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft!.softflowd[0]).not.toHaveProperty("max_message_size");
    } finally { wrapper.unmount(); }
  });
  it.each(["success", "failure"] as const)("keeps message-size details neutral while loading until %s", async outcome => {
    const store = useControllerStore(), value = store.state.data!.desired.softflowd[0]!;
    store.runtime.data = null; store.runtime.loading = true; store.runtime.stale = false;
    const wrapper = mount(ResourceTable, {
      props: { section: "softflowd", rows: [{ value, index: 0, rowID: value.name }], total: 1, disabled: false, detail: true },
      global: { stubs: { ...stubs, RouterLink: box } },
    });
    try {
      expect(wrapper.text()).toContain("Message size (UDP payload bytes): ... configured / ... actual");
      expect(wrapper.text()).not.toMatch(/unavailable|unsupported|failed/i);
      store.runtime.loading = false;
      if (outcome === "success") store.runtime.data = runtimeSchema.parse({
        ...runtime(), softflowd: [{
          name: value.name, state: "running", max_message_size: 1200, message_size_limit: 548,
          exported_packets: "2", exported_bytes: "264", exported_flows: 0, export_errors: "1",
        }],
      });
      else store.runtime.error = "Read failed";
      await flushPromises();
      expect(wrapper.text()).toContain(outcome === "success"
        ? "Message size (UDP payload bytes): 1200 configured / 548 actual"
        : "Message size (UDP payload bytes): Unknown configured / Unknown actual");
      if (outcome === "success") {
        expect(wrapper.text()).toContain("Running");
        store.runtime.stale = true; await flushPromises();
        expect(wrapper.find('[title="Last-known runtime"]').exists()).toBe(true);
        store.runtime.data = runtimeSchema.parse({ ...runtime(), softflowd: [{ name: value.name, state: "disabled" }] });
        await flushPromises();
        expect(wrapper.text()).toContain("Unknown configured / Unknown actual");
      }
      await wrapper.setProps({ detail: false });
      expect(wrapper.text()).not.toContain("Message size");
      expect(store.draft).toBeNull();
    } finally { wrapper.unmount(); }
  });
  it.each([false, true])("colors export counter chips while preserving exact and unknown counts (detail=%s)", async detail => {
    const store = useControllerStore();
    const value = store.state.data!.desired.softflowd[0]!;
    store.runtime.data = null; store.runtime.loading = true;
    const wrapper = mount(ResourceTable, {
      props: { section: "softflowd", rows: [{ value, index: 0, rowID: value.name }], total: 1, disabled: false, detail },
      global: { stubs: { ...stubs, RouterLink: box } },
    });
    const chips = () => wrapper.findAll("tbody .status-chip").slice(-2).map(chip => [chip.text(), chip.attributes("data-color")]);
    try {
      expect(chips()).toEqual([["...", "default"], ["...", "default"]]);
      store.runtime.loading = false; store.runtime.error = "Read failed";
      await flushPromises();
      expect(chips()).toEqual([["Unknown", "default"], ["Unknown", "default"]]);
      store.runtime.error = null; store.runtime.stale = false;
      store.runtime.data = {
        ...runtime(), softflowd: [{ name: value.name, state: "running", exported_flows: "9007199254740993", exported_packets: "18446744073709551615" }],
      };
      await flushPromises();
      expect(chips()).toEqual([["9,007,199,254,740,993", "info"], ["18,446,744,073,709,551,615", "primary"]]);
      store.runtime.stale = true; await flushPromises();
      expect(wrapper.findAll('[title="Last-known counters"]')).toHaveLength(2);
      expect(chips()[0]).toEqual(["9,007,199,254,740,993", "info"]);
      store.runtime.data = {
        ...runtime(), softflowd: [{ name: value.name, state: "disabled", exported_flows: "0" }],
      };
      await flushPromises();
      expect(chips()).toEqual([["0", "info"], ["Unknown", "default"]]);
      expect(store.draft).toBeNull();
    } finally { wrapper.unmount(); }
  });
  it("labels the add button Add NetFlow/IPFIX export and stages an inline enabled toggle without a live request", async () => {
    const store = useControllerStore();
    const before = cloneConfig(store.state.data!.desired), submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(SoftflowdView, "/services/netflow");
    try {
      expect(wrapper.findAll("button").some(button => button.text() === "Add NetFlow/IPFIX export")).toBe(true);
      expect(wrapper.findAll("button").some(button => button.text() === "Add export")).toBe(false);
      expect(wrapper.findAll("thead th").map(header => header.text()).slice(-7)).toEqual(["Observed", "State", "Dropped packets", "Flow records", "Export datagrams", "Status", "Actions"]);
      const cells = wrapper.findAll("tbody tr")[0]!.findAll("td");
      expect(cells.at(-2)!.find('[aria-label="Export enabled for capture"]').exists()).toBe(true);
      expect(cells.at(-1)!.find('button[aria-label="Edit / stage"]').exists()).toBe(true);
      const toggle = () => wrapper.get<HTMLInputElement>('[aria-label="Export enabled for capture"] input');
      const enabled = before.softflowd[0]!.enabled;
      await toggle().setValue(!enabled); await flushPromises();
      expect(store.draft?.softflowd).toEqual([{ ...before.softflowd[0], enabled: !enabled }]);
      expect(cloneConfig(store.state.data!.desired)).toEqual(before); expect(submit).not.toHaveBeenCalled();
      await toggle().setValue(enabled); await flushPromises();
      expect(store.draft?.softflowd[0]).toEqual(before.softflowd[0]);
    } finally { wrapper.unmount(); }
  });

  it("stages Home Assistant credentials as a reference, preserving shared draft changes without applying", async () => {
    const store = useControllerStore(), draft = config(); draft.routes[0]!.metric = 42; store.stage(draft);
    const upload = vi.spyOn(api, "uploadMqttPassword").mockResolvedValue({ password_ref: "a".repeat(32) });
    const submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(HomeAssistantView, "/settings/home-assistant");
    const field = (id: string) => wrapper.findAllComponents({ name: "VTextField" }).find(input => input.attributes("id") === id)!;
    wrapper.findComponent(stubs.VSwitch).vm.$emit("update:modelValue", true);
    field("mqtt-endpoint").vm.$emit("update:modelValue", "mqtts://broker.example.test:8883");
    field("mqtt-username").vm.$emit("update:modelValue", "publisher");
    field("mqtt-password").vm.$emit("update:modelValue", "synthetic-password");
    wrapper.findComponent(stubs.VSelect).vm.$emit("update:modelValue", "lab0");
    await flushPromises();
    store.state.data = { ...state(), desired: { ...config() } }; await flushPromises();
    expect(field("mqtt-password").attributes("modelvalue")).toBe("synthetic-password");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(store.draft?.mqtt).toMatchObject({ enabled: true, username: "publisher", password_ref: "a".repeat(32), interval_seconds: 60 });
    expect(store.draft?.routes[0]?.metric).toBe(42); expect(submit).not.toHaveBeenCalled();
    expect(field("mqtt-password").attributes("modelvalue")).toBe("");
    expect(JSON.stringify(store.$state)).not.toContain("synthetic-password");
    await wrapper.get("form").trigger("submit"); await flushPromises(); expect(upload).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
  it("clears Home Assistant replacement passwords after validation or upload errors", async () => {
    const upload = vi.spyOn(api, "uploadMqttPassword").mockRejectedValue(new Error("Upload denied"));
    const wrapper = await render(HomeAssistantView, "/settings/home-assistant");
    const field = (id: string) => wrapper.findAllComponents({ name: "VTextField" }).find(input => input.attributes("id") === id)!;
    field("mqtt-password").vm.$emit("update:modelValue", "synthetic-password");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.text()).toContain("requires a username"); expect(upload).not.toHaveBeenCalled();
    expect(field("mqtt-password").attributes("modelvalue")).toBe("");
    field("mqtt-username").vm.$emit("update:modelValue", "publisher");
    field("mqtt-password").vm.$emit("update:modelValue", "synthetic-password");
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.text()).toContain("Upload denied"); expect(field("mqtt-password").attributes("modelvalue")).toBe("");
    expect(useControllerStore().draft).toBeNull(); wrapper.unmount();
  });
  it("does not stage a Home Assistant upload after dismissing the page", async () => {
    let resolve!: (value: { password_ref: string }) => void;
    const upload = vi.spyOn(api, "uploadMqttPassword").mockImplementation(() => new Promise(done => { resolve = done; }));
    const wrapper = await render(HomeAssistantView, "/settings/home-assistant");
    const fields = wrapper.findAllComponents({ name: "VTextField" });
    fields.find(input => input.attributes("id") === "mqtt-username")!.vm.$emit("update:modelValue", "publisher");
    fields.find(input => input.attributes("id") === "mqtt-password")!.vm.$emit("update:modelValue", "synthetic-password");
    await wrapper.get("form").trigger("submit"); wrapper.unmount();
    expect(upload.mock.calls[0]?.[1]?.aborted).toBe(true);
    resolve({ password_ref: "a".repeat(32) }); await flushPromises(); expect(useControllerStore().draft).toBeNull();
  });
  it.each(["success", "failure"] as const)("shows device MQTT topics only after a successful status read (%s)", async outcome => {
    let resolve!: (value: ReturnType<typeof mqttStatus>) => void, reject!: (reason: Error) => void;
    vi.mocked(api.getMqttStatus).mockReturnValue(new Promise((done, fail) => { resolve = done; reject = fail; }));
    const store = useControllerStore(), desired = cloneConfig(store.state.data!.desired);
    const wrapper = await render(HomeAssistantView, "/settings/mqtt-streaming");
    try {
      expect(wrapper.findAll(".mqtt-topic")).toHaveLength(0);
      expect(wrapper.text()).not.toContain("Unavailable");
      if (outcome === "failure") {
        reject(new Error("MQTT read denied")); await flushPromises();
        expect(wrapper.text()).toContain("MQTT read denied");
        expect(wrapper.findAll(".mqtt-topic")).toHaveLength(0);
      } else {
        const device_id = "0123456789abcdef0123456789abcdef";
        resolve({ ...mqttStatus(), device_id }); await flushPromises();
        expect(wrapper.findAll(".mqtt-topic").map(item => item.text())).toEqual([
          `netcontrol/${device_id}/state`, `netcontrol/${device_id}/availability`,
        ]);
        expect(wrapper.text()).toContain("Retained online / offline status.");
        store.mqttStatus.stale = true; store.mqttStatus.error = "MQTT read denied";
        await flushPromises();
        expect(wrapper.text()).toContain("MQTT read denied");
        expect(wrapper.findAll(".mqtt-topic")).toHaveLength(0);
        store.mqttStatus.stale = false; store.mqttStatus.error = null;
        store.mqttStatus.data = { ...mqttStatus(), device_id: "b".repeat(32) };
        await flushPromises();
        expect(wrapper.findAll(".mqtt-topic").map(item => item.text())).toEqual([
          `netcontrol/${"b".repeat(32)}/state`, `netcontrol/${"b".repeat(32)}/availability`,
        ]);
        store.connected = false; await flushPromises();
        expect(wrapper.findAll(".mqtt-topic")).toHaveLength(0);
      }
      expect(store.draft).toBeNull(); expect(cloneConfig(store.state.data!.desired)).toEqual(desired);
    } finally { wrapper.unmount(); }
  });
  it("keeps the MQTT publisher row compact when broker timing is available", async () => {
    vi.mocked(api.getMqttStatus).mockResolvedValue({ ...mqttStatus(), enabled: true, state: "running", last_published_at_unix: Date.UTC(2026, 9, 24, 12, 34, 56) / 1000 });
    const wrapper = await render(HomeAssistantView, "/settings/home-assistant");
    expect(wrapper.text()).not.toContain("Last broker acknowledgment");
    const rows = wrapper.findAll(".setting-row");
    expect(rows[0]!.get(".setting-name").text()).toBe("Publisher");
    expect(rows[0]!.text()).toContain("running");
    expect(rows[0]!.get(".setting-control").text()).toBe("running");
    expect(rows[1]!.get(".setting-name").text()).toBe("Enable MQTT");
    expect(wrapper.findAll(".status-chip")).toHaveLength(1);
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("success"); wrapper.unmount();
  });
  it("shows only current MQTT status and actionable errors through retry, recovery and disable", async () => {
    const sample = { ...mqttStatus(), enabled: true, state: "reconnecting", error: "MQTT connection reset by peer",
      connection_attempts: "18446744073709551615", reconnect_count: "9007199254740993",
      last_connected_at_unix: Date.UTC(2026, 9, 30, 20, 50, 0) / 1000,
      last_failure: { category: "connection_reset", message: "MQTT connection reset by peer", os_error_code: 0, at_unix: Date.UTC(2026, 9, 30, 20, 51, 43) / 1000 },
    };
    vi.mocked(api.getMqttStatus).mockResolvedValue(sample);
    const store = useControllerStore(), desired = cloneConfig(store.state.data!.desired);
    const wrapper = await render(HomeAssistantView, "/settings/mqtt-streaming");
    expect(wrapper.find(".mqtt-diagnostics").exists()).toBe(false);
    for (const label of ["Attempts / retries", "Last broker connection", "Last failure", "OS code", "18446744073709551615"]) {
      expect(wrapper.text()).not.toContain(label);
    }
    expect(wrapper.text()).toContain("Current error: MQTT connection reset by peer");
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("warning");
    store.mqttStatus.data = { ...sample, connection_attempts: "18446744073709551615" };
    await flushPromises();
    expect(wrapper.text()).toContain("Current error: MQTT connection reset by peer");
    store.mqttStatus.data = { ...sample, state: "running", error: null, last_published_at_unix: sample.last_connected_at_unix };
    await flushPromises();
    expect(wrapper.text()).not.toContain("Current error:");
    expect(wrapper.text()).not.toContain("MQTT connection reset by peer");
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("success");
    expect(wrapper.findAll(".status-chip")).toHaveLength(1);
    expect(wrapper.text()).not.toContain("Last broker acknowledgment");
    expect(store.mqttStatus.data.last_failure).toEqual(sample.last_failure);
    store.mqttStatus.data = { ...sample, state: "disabled", enabled: false, error: null };
    await flushPromises();
    expect(wrapper.text()).not.toContain("Current error:");
    expect(wrapper.text()).not.toContain("MQTT connection reset by peer");
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("default");
    store.mqttStatus.stale = true; store.mqttStatus.error = "HTTP 403: state.read required";
    await flushPromises();
    expect(wrapper.text()).toContain("Stale");
    expect(wrapper.text()).toContain("HTTP 403: state.read required");
    expect(store.draft).toBeNull(); expect(cloneConfig(store.state.data!.desired)).toEqual(desired);
    wrapper.unmount();
  });
  it("keeps MQTT history hidden and renders current errors only as text", async () => {
    const wrapper = await render(HomeAssistantView, "/settings/mqtt-streaming"), store = useControllerStore();
    expect(wrapper.find(".mqtt-diagnostics").exists()).toBe(false);
    const message = '<img src=x onerror="alert(1)">';
    store.mqttStatus.data = { ...mqttStatus(), state: "running", last_failure: {
      category: "future_failure", message, os_error_code: null, at_unix: 0,
    } };
    await flushPromises();
    expect(wrapper.text()).not.toContain(message);
    expect(wrapper.text()).not.toContain("future_failure");
    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("success");
    store.mqttStatus.data = { ...store.mqttStatus.data, state: "error", error: message };
    await flushPromises();
    expect(wrapper.text()).toContain(`Current error: ${message}`);
    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.find(".status-chip").attributes("data-color")).toBe("error");
    store.mqttStatus.data = mqttStatus();
    await flushPromises();
    expect(wrapper.text()).not.toContain("Current error:");
    expect(wrapper.text()).not.toContain("future_failure");
    store.mqttStatus.data = null; store.mqttStatus.stale = true;
    await flushPromises();
    expect(wrapper.find(".mqtt-diagnostics").exists()).toBe(false);
    expect(wrapper.text()).toContain("Unavailable");
    wrapper.unmount();
  });
  it("keeps probe details stable while a background refresh is pending and updates on completion", async () => {
    vi.useFakeTimers();
    const store = useControllerStore(), sample = gatewayStatistics();
    store.state.data!.desired.gateway_monitors = [monitor()];
    store.gatewayStatistics.stale = false;
    store.gatewayStatistics.data = { sample: statistics().sample, monitors: [sample] };
    const wrapper = await render(GatewayStatisticsPanel, "/gateway-monitors", { name: sample.name });
    const measurement = (name: string) => wrapper.findAll("dl > div").find(item => item.get("dt").text() === name)!.get("dd").text();
    let complete!: (value: NonNullable<typeof store.gatewayStatistics.data>) => void;
    vi.mocked(api.getGatewayStatistics).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    try {
      const refresh = store.refreshGatewayStatistics();
      await vi.advanceTimersByTimeAsync(7000);
      expect(store.gatewayStatistics.loading).toBe(true);
      expect(measurement("Sample")).toBe("available"); expect(measurement("Health")).toBe("up");
      expect(measurement("Mean RTT")).toBe("1.25 ms");
      complete({ sample: statistics().sample, monitors: [{ ...sample, collected_at: new Date().toISOString(), health: "down", rtt_avg_ms: 4.5 }] });
      await refresh; await flushPromises();
      expect(measurement("Health")).toBe("down"); expect(measurement("Mean RTT")).toBe("4.5 ms");
      vi.mocked(api.getGatewayStatistics).mockRejectedValueOnce(new Error("Probe read failed"));
      await store.refreshGatewayStatistics(); await flushPromises();
      expect(measurement("Health")).toBe("unknown"); expect(measurement("Sample")).toBe("stale");
    } finally { wrapper.unmount(); vi.useRealTimers(); }
  });
  it("shows probe statistics without expanding the monitor and preserves zero and unavailable values", async () => {
    const store = useControllerStore(); store.state.data!.desired.gateway_monitors = [monitor()];
    const measured = { ...gatewayStatistics(), rtt_avg_ms: 0, rtt_variation_ms: null };
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [measured] });
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      const summary = wrapper.get("tbody > tr");
      const measurement = (name: string) => cellValue(summary.get(`[data-metric="${name}"]`));
      expect(measurement("Mean RTT")).toBe("0 ms"); expect(measurement("Stddev")).toBe("1.25 ms");
      expect(measurement("RTT variation")).toBe("Unavailable"); expect(measurement("Loss")).toBe("33.33 %");
      expect(summary.text()).not.toContain("no monitor sample");
      expect(summary.get('[data-metric="Loss"]').attributes("title")).toBe("33.33 %");
      expect(wrapper.findAll("thead th").map(item => item.text())).toEqual(["Name", "Interface", "Probe Target", "Health", "Loss", "Mean RTT", "Stddev", "RTT variation", "Status", "Actions"]);
      expect(summary.findAll("td")).toHaveLength(10);
      expect(cellValue(summary.findAll("td")[2]!)).toBe(monitor().target);
      expect(summary.get(".status-chip").attributes("data-color")).toBe("success");
      expect(summary.get(".status-chip").text()).toBe("up");
      expect(summary.findAll(".status-chip")).toHaveLength(5);
      for (const [metric, color] of [["Loss", "red"], ["Mean RTT", "green"], ["Stddev", "green"], ["RTT variation", "default"]]) {
        expect(summary.get(`[data-metric="${metric}"] .status-chip`).attributes("data-color")).toBe(color);
      }
      expect(summary.get('[data-metric="Loss"] .status-chip').attributes("title")).toContain("red >= 5 %");
      expect(summary.get('[data-metric="Mean RTT"] .status-chip').attributes("aria-label")).toContain("Good");
      const row = summary.element.closest("tr")!;
      expect(row.textContent).toContain("uplink");
      expect(row.querySelector('[aria-label="Monitoring enabled for uplink"]')?.closest("td")).not.toBe(row.querySelector('[aria-label="Edit / stage"]')?.closest("td"));
      expect(summary.findAll("td")[8]!.find('[aria-label="Monitoring enabled for uplink"]').exists()).toBe(true);
      expect(wrapper.findAll("tbody > tr")).toHaveLength(1);
      expect(wrapper.find('[aria-label="uplink live statistics"]').exists()).toBe(false);
      expect(wrapper.get('[aria-label="Live statistics for uplink"]').attributes("aria-expanded")).toBe("false");
      expect(row.textContent).toContain(monitor().target);
      await wrapper.get('[aria-label="Live statistics for uplink"]').trigger("click");
      const detail = wrapper.get('[aria-label="uplink live statistics"]');
      expect(detail.text()).toContain(monitor().target);
      for (const key of ["Sample", "Sent", "Received", "Lost", "Pending"]) expect(detail.findAll("dt").map(item => item.text())).toContain(key);
    } finally { wrapper.unmount(); }
  });
  it.each(["stale", "disabled", "warming_up", "simulated", "error", "no-data", "worker-stopped"])("keeps metric chips neutral for %s samples", async condition => {
    const store = useControllerStore(); store.state.data!.desired.gateway_monitors = [monitor()];
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [gatewayStatistics()] });
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      const data = { ...store.gatewayStatistics.data!.monitors[0]! };
      if (condition === "stale") store.gatewayStatistics.stale = true;
      else if (condition === "disabled") store.state.data = {
        ...store.state.data!,
        desired: { ...store.state.data!.desired, gateway_monitors: [{ ...monitor(), enabled: false }] },
      };
      else if (condition === "warming_up" || condition === "simulated") data.sample_status = condition;
      else if (condition === "error") data.error = "Probe unavailable";
      else if (condition === "worker-stopped") data.process_state = "not_running";
      store.gatewayStatistics.data = { ...store.gatewayStatistics.data!, monitors: condition === "no-data" ? [] : [data] };
      await flushPromises();
      const chips = wrapper.findAll('tbody > tr [data-metric]:not([data-metric="Health"]) .status-chip');
      expect(chips).toHaveLength(4);
      for (const chip of chips) {
        expect(chip.attributes("data-color")).toBe("default");
        expect(chip.attributes("aria-label")).toContain("Unrated");
      }
      if (condition === "error") {
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        expect(wrapper.find('[title*="Current error: Probe unavailable"]').exists()).toBe(true);
      }
    } finally { wrapper.unmount(); }
  });
  it.each([
    { health: "up", color: "success" },
    { health: "degraded", color: "warning" },
    { health: "down", color: "error" },
    { health: "unknown", color: "default" },
  ])("colors the $health monitor health chip", async ({ health, color }) => {
    const store = useControllerStore(); store.state.data!.desired.gateway_monitors = [monitor()];
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [{ ...gatewayStatistics(), health }] });
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      const chip = wrapper.get('tbody > tr [data-metric="Health"] .status-chip');
      expect(chip.text()).toBe(health); expect(chip.attributes("data-color")).toBe(color);
    } finally { wrapper.unmount(); }
  });
  it("rederives monitor paths when interfaces change and retains explicit IPv6 probing on DHCP interfaces", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push({ ...cloneConfig(desired).interfaces[0]!, name: "lab1" });
    desired.interfaces[0]!.kind = "ethernet"; desired.interfaces[0]!.addresses = ["2001:db8::10/64"];
    desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    desired.routes = [{ enabled: true, destination: "0.0.0.0/0", interface: "lab1", gateway: "192.0.2.1", table: 254, metric: 0 }, { enabled: true, destination: "::/0", interface: "lab0", gateway: "2001:db8::1", table: 254, metric: 0 }];
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      editor.vm.$emit("change", "target", "1.1.1.1"); editor.vm.$emit("change", "interface", "lab1"); await flushPromises();
      expect(editor.props("form")).toMatchObject({ interface: "lab1", source_address: "192.0.2.10", gateway: "192.0.2.1", routing_table: 254 });
      expect(editor.props("form")).not.toHaveProperty("mode");
      editor.vm.$emit("change", "interface", "lab0"); await flushPromises();
      expect(editor.props("form").mode).toBe("dhcp"); expect(editor.props("form")).not.toHaveProperty("source_address");
      expect(editor.props("fields").find(field => field.key === "interface")?.choices?.map(choice => choice.value)).toEqual(["lab0", "lab1"]);
      editor.vm.$emit("change", "target", "2001:db8::20"); await flushPromises();
      expect(editor.props("form")).toMatchObject({ source_address: "2001:db8::10", gateway: "2001:db8::1", routing_table: 254 });
      expect(editor.props("form")).not.toHaveProperty("mode");
      editor.vm.$emit("change", "target", "1.1.1.1"); editor.vm.$emit("change", "interface", "lab1"); await flushPromises();
      expect(editor.props("form")).not.toHaveProperty("mode"); expect(editor.props("form").source_address).toBe("192.0.2.10");
    } finally { wrapper.unmount(); }
  });
  it("renders DHCP waiting and resolved paths read-only without reporting remote Down or inventing RTT", async () => {
    const store = useControllerStore();
    const automatic = configSchema.shape.gateway_monitors.parse([{ name: "wan-health", enabled: true, mode: "dhcp", interface: "lab0", target: "1.1.1.1" }])[0]!;
    store.state.data!.desired.gateway_monitors = [automatic];
    store.gatewayStatistics.stale = false;
    store.gatewayStatistics.data = { sample: statistics().sample, monitors: [{ ...gatewayStatistics(), name: automatic.name, mode: "dhcp", interface: "lab0", process_state: "waiting", sample_status: "waiting_for_dhcp", health: "down", resolved_source_address: null, resolved_gateway: null, resolved_routing_table: null, reason: "waiting for DHCP lease", loss_percent: null, rtt_avg_ms: null }] };
    const wrapper = await render(GatewayStatisticsPanel, "/gateway-monitors", { name: automatic.name });
    try {
      expect(wrapper.text()).toContain("Waiting for DHCP"); expect(wrapper.text()).toContain("waiting for DHCP lease");
      expect(wrapper.text()).toContain("unknown"); expect(wrapper.text()).not.toContain("down");
      const measurement = (name: string) => wrapper.findAll("dl > div").find(item => item.get("dt").text() === name)!.get("dd").text();
      expect(measurement("Mean RTT")).toBe("Unavailable"); expect(measurement("Resolved source")).toBe("Unavailable");
      store.gatewayStatistics.data = { ...store.gatewayStatistics.data!, monitors: [{ ...store.gatewayStatistics.data!.monitors[0]!, process_state: "running", sample_status: "warming_up", health: "unknown", resolved_source_address: "192.0.2.20", resolved_gateway: null, resolved_routing_table: 20000, reason: null }] };
      await flushPromises();
      expect(measurement("Resolved source")).toBe("192.0.2.20"); expect(measurement("Resolved gateway")).toBe("Direct");
      expect(measurement("Resolved table")).toBe("20000"); expect(automatic).not.toHaveProperty("source_address");
    } finally { wrapper.unmount(); }
  });
  it("derives DHCP monitor mode from the interface without a lease or mode choice", async () => {
    const store = useControllerStore();
    store.runtime.stale = false;
    store.runtime.data!.capabilities = { gateway_monitor_modes: ["explicit", "dhcp"], dhcp_gateway_monitor_address_families: ["ipv4"] };
    store.state.data!.desired.interfaces[0]!.kind = "ethernet"; store.state.data!.desired.interfaces[0]!.addresses = [];
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    store.state.data!.desired.routes = [];
    const submit = vi.spyOn(api, "submitPackage"), wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      expect(editor.props("fields").some(field => field.key === "mode")).toBe(false);
      for (const [key, value] of Object.entries({ name: "wan-health", interface: "lab0", target: "1.1.1.1" })) editor.vm.$emit("change", key, value);
      await flushPromises();
      expect(editor.props("fields").find(field => field.key === "interface")?.choices?.map(choice => choice.value)).toEqual(["lab0"]);
      expect(editor.props("form").mode).toBe("dhcp");
      expect(editor.props("form")).not.toHaveProperty("source_address");
      editor.vm.$emit("stage"); await flushPromises();
      expect(store.draft?.gateway_monitors[0]).toMatchObject({ name: "wan-health", mode: "dhcp", enabled: true, interface: "lab0", target: "1.1.1.1" });
      for (const key of ["source_address", "gateway", "routing_table"]) expect(store.draft?.gateway_monitors[0]).not.toHaveProperty(key);
      expect(submit).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("derives DHCP mode from valid configuration without requiring advertised capabilities", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
      expect(wrapper.getComponent(ResourceRowEditor).props("fields").some(field => field.key === "mode")).toBe(false);
      store.state.stale = false; store.state.lastSuccess = Date.now(); store.transactions.stale = false; store.transactions.data = {};
      const candidate = cloneConfig(store.state.data!.desired);
      candidate.interfaces[0]!.addresses = [];
      candidate.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
      candidate.routes = [];
      candidate.gateway_monitors = [configSchema.shape.gateway_monitors.parse([{ name: "wan-health", enabled: true, mode: "dhcp", interface: "lab0", target: "1.1.1.1" }])[0]!];
      store.stage(candidate);
      expect(store.validation).toEqual([]);
      expect(store.applyBlockedReason).toBe("");
      expect(store.canApply).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it.each([
    { component: GatewayMonitorsView, path: "/gateway-monitors" },
    { component: NTPView, path: "/ntp" },
    { component: FirewallInputView, path: "/firewall/input" },
    { component: SettingsView, path: "/settings" },
  ])("keeps missing configuration warnings off $path without enabling writes", async ({ component, path }) => {
    const store = useControllerStore();
    store.state.data = null;
    const wrapper = await render(component, path);
    try {
      expect(wrapper.text()).not.toContain("Committed desired configuration is unavailable");
      expect(wrapper.text()).not.toContain("Committed configuration is unavailable.");
      expect(store.readOnlyNotice).toBe("");
      expect(store.readOnlyReason).toContain("Committed desired configuration is unavailable");
      expect(store.canApply).toBe(false);
      const save = wrapper.findAll("button").find(button => /^(Save|Add monitor)$/.test(button.text()));
      if (save) expect(save.attributes("disabled")).toBeDefined();
      store.state.incompatible = true;
      await flushPromises();
      expect(wrapper.text()).not.toContain("Incompatible API data");
      expect(store.incompatible).toBe(true);
      expect(store.readOnlyReason).toContain("Committed desired configuration is unavailable");
      expect(store.canApply).toBe(false);
      if (save) expect(save.attributes("disabled")).toBeDefined();
    } finally { wrapper.unmount(); }
  });
  it("requires explicit connection deletion and separate namespace flush confirmation without changing drafts", async () => {
    const store = useControllerStore(), draft = config(); draft.routes[0]!.metric = 42; store.stage(draft);
    const before = JSON.stringify(store.draft), sample = connections();
    vi.spyOn(api, "getConnections").mockResolvedValue(sample);
    vi.spyOn(api, "getState").mockResolvedValue(state()); vi.spyOn(api, "getActiveTransactions").mockResolvedValue(activeTransactionPage({}));
    const remove = vi.spyOn(api, "deleteConnection").mockResolvedValue({ status: "deleted", scope: sample.sample.scope });
    const flush = vi.spyOn(api, "deleteAllConnections").mockResolvedValue({ status: "flushed", scope: sample.sample.scope });
    const wrapper = await render(ConnectionsView, "/connections");
    try {
      const headers = wrapper.findAll("thead th");
      expect(headers.at(-1)!.text()).toBe("Delete");
      expect(headers.at(-1)!.find("button").exists()).toBe(false);
      for (const row of wrapper.findAll(".connection-row")) {
        expect(row.findAll("td")).toHaveLength(headers.length);
        expect(row.get("td:last-child").classes()).toContain("connection-actions");
        expect(row.get(".connection-actions button").attributes("aria-label")).toMatch(/^Delete connection /);
        expect(row.get(".connection-state").find("button").exists()).toBe(false);
      }
      await wrapper.get(`[aria-label="Delete connection ${sample.connections[0]!.id}"]`).trigger("click");
      expect(remove).not.toHaveBeenCalled(); expect(flush).not.toHaveBeenCalled();
      expect(wrapper.get('[role="dialog"]').text()).toContain("Management access and NAT sessions can be interrupted");
      await wrapper.findAll("button").find(button => button.text() === "Delete state")!.trigger("click"); await flushPromises();
      expect(remove).toHaveBeenCalledWith(sample.connections[0]); expect(flush).not.toHaveBeenCalled();
      await wrapper.get('[aria-label="Flush all connection states"]').trigger("click");
      expect(wrapper.get('[role="dialog"]').text()).toContain("Current filters and pagination do not limit this flush");
      expect(wrapper.get('[role="dialog"]').text()).toContain("All IPv4 and IPv6");
      await wrapper.findAll("button").find(button => button.text() === "Flush ALL states")!.trigger("click"); await flushPromises();
      expect(flush).toHaveBeenCalledTimes(1); expect(flush).toHaveBeenCalledWith();
      expect(JSON.stringify(store.draft)).toBe(before);
    } finally { wrapper.unmount(); }
  });
  it.each([404, 504])("refreshes after connection deletion HTTP %s without destructive retries", async status => {
    const sample = connections(), store = useControllerStore();
    const read = vi.spyOn(api, "getConnections").mockResolvedValue(sample);
    vi.spyOn(api, "getState").mockResolvedValue(state()); vi.spyOn(api, "getActiveTransactions").mockResolvedValue(activeTransactionPage({}));
    const remove = vi.spyOn(api, "deleteConnection").mockRejectedValue(new ApiFailure("rejected", status, undefined, status === 504));
    const wrapper = await render(ConnectionsView, "/connections");
    try {
      await wrapper.get(`[aria-label="Delete connection ${sample.connections[0]!.id}"]`).trigger("click");
      await wrapper.findAll("button").find(button => button.text() === "Delete state")!.trigger("click"); await flushPromises();
      expect(remove).toHaveBeenCalledTimes(1); expect(read).toHaveBeenCalledTimes(2);
      expect(wrapper.text()).toContain(status === 404 ? "expired or changed" : "Outcome uncertain");
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false); expect(store.draft).toBeNull();
    } finally { wrapper.unmount(); }
  });
  it("keeps upgrade discovery separate from installation controls", async () => {
    const store = useControllerStore();
    store.state.stale = false;
    vi.spyOn(api, "getState").mockResolvedValue(state());
    const available = { enabled: true, repository: "operator/appliance", job: null, last_successful_version: null };
    vi.mocked(api.getSystemUpgrade).mockResolvedValue(available); vi.spyOn(api, "getActiveTransactions").mockResolvedValue(activeTransactionPage({}));
    const install = vi.spyOn(api, "startSystemUpgrade").mockResolvedValue({ id: "upgrade-1", version: "2026.10.29.2", status: "queued", created_at: "2026-10-24T00:00:00Z", updated_at: "2026-10-24T00:00:00Z", error: null, last_successful_version: null });
    const wrapper = await render(SystemUpgrade, "/services/maintenance");
    try {
      expect(wrapper.findAll("button").map(button => button.text())).toEqual(["Check for upgrade"]);
      expect(wrapper.find("input").exists()).toBe(false);
      expect(wrapper.text()).not.toContain("operator/appliance");
      expect(install).not.toHaveBeenCalled();
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it.each(["add", "edit"])("collapses advanced probe settings on %s without discarding values", async mode => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const store = useControllerStore();
    store.state.data!.desired.gateway_monitors = [{ ...monitor(), probe_interval_ms: 1500 }];
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    const open = async () => {
      if (mode === "add") await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
      else await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
    };
    try {
      await open();
      const editor = wrapper.getComponent(ResourceRowEditor);
      const options = editor.get(".resource-editor-options");
      const toggle = editor.findAll("button").find(button => button.text() === "Show advanced")!;
      expect(editor.get(".probe-target-controls").text()).toContain("Show advanced");
      expect(editor.get(".probe-target-controls").findAllComponents(FieldInput)[0]!.props("field").key).toBe("target");
      expect(toggle.attributes("append-icon")).toBe("mdi-chevron-down");
      expect(editor.get(".editor-actions").text()).not.toContain("Show advanced");
      expect(wrapper.text()).not.toContain("Following DHCP lease and gateway changes requires a backend update");
      expect((options.element as HTMLElement).style.display).toBe("none");
      expect(toggle.attributes("aria-expanded")).toBe("false");
      expect(toggle.attributes("aria-controls")).toBe(options.attributes("id"));
      expect(editor.props("form").probe_interval_ms).toBe(mode === "add" ? 1000 : 1500);
      await toggle.trigger("click");
      expect((options.element as HTMLElement).style.display).not.toBe("none");
      expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("metadata");
      expect(options.text()).not.toMatch(/Labels|Display name|Description/);
      expect(toggle.text()).toBe("Hide advanced");
      expect(toggle.attributes("append-icon")).toBe("mdi-chevron-up");
      const interval = editor.findAllComponents(FieldInput).find(field => field.props("field").key === "probe_interval_ms")!;
      interval.vm.$emit("update:modelValue", 2000);
      await flushPromises();
      await toggle.trigger("click");
      expect((options.element as HTMLElement).style.display).toBe("none");
      expect(editor.props("form").probe_interval_ms).toBe(2000);
      await toggle.trigger("click");
      expect(interval.props("modelValue")).toBe(2000);
      await editor.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      await open();
      expect(wrapper.getComponent(ResourceRowEditor).get(".resource-editor-options").isVisible()).toBe(false);
      expect(store.draft).toBeNull();
    } finally { wrapper.unmount(); }
  });
  it.each([
    { component: RoutesView, path: "/routes", key: "interface" },
    { component: NATView, path: "/nat", key: "out_interface" },
    { component: SoftflowdView, path: "/softflowd", key: "interface" },
    { component: GatewayMonitorsView, path: "/gateway-monitors", key: "interface" },
    { component: VLANsView, path: "/vlans", key: "parent" },
  ])("shows reactive display names and interface identities in $path choices", async ({ component, path, key }) => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0] = {
      ...config().interfaces[0]!, kind: "ethernet", metadata: { display_name: "WAN", description: "" },
    };
    store.state.data!.desired.firewall.input = { policy: "drop", interfaces: [{ interface: "lab0", rules: [] }] };
    const wrapper = await render(component, path);
    await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
    const choiceField = () => wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === key)!;
    expect(choiceField().props("field").choices).toContainEqual({ title: "LAB0 (WAN)", value: "lab0" });
    await choiceField().get("select").setValue("lab0");
    expect(choiceField().props("modelValue")).toBe("lab0");

    store.draft = cloneConfig(store.state.data!.desired);
    store.draft.interfaces[0]!.metadata = { display_name: "Office", description: "" };
    await flushPromises();
    expect(choiceField().props("field").choices).toContainEqual({ title: "LAB0 (Office)", value: "lab0" });
    wrapper.unmount();
  });
  it("rejects unsupported DHCP monitor paths without changing DHCP configuration", async () => {
    const store = useControllerStore();
    const desired = store.state.data!.desired;
    desired.interfaces[0] = { ...desired.interfaces[0]!, kind: "ethernet", addresses: [] };
    desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    const before = cloneConfig(desired), submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    expect(wrapper.text()).not.toContain("DHCP-learned IPv4 addresses and routes are not supported");
    await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.props("fields").some(field => field.key === "mode")).toBe(false);
    for (const [key, value] of Object.entries({ name: "wan", interface: "lab0", target: "1.1.1.1" })) {
      editor.vm.$emit("change", key, value);
    }
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.get('[role="alert"]').text()).toContain("does not advertise DHCP monitor support");
    expect(store.draft).toBeNull();
    expect(cloneConfig(store.state.data!.desired)).toEqual(before);
    expect(submit).not.toHaveBeenCalled();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await editor.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
    expect(wrapper.text()).not.toContain("DHCP-learned IPv4 addresses and routes are not supported");
    wrapper.unmount();
  });
  it("stages route status without popup confirmation, path rewrites or live requests", async () => {
    const store = useControllerStore();
    store.state.data!.desired.routes[0]!.gateway = "192.0.2.1";
    store.state.data!.desired.routes[0]!.metadata = { display_name: "Management path", description: "Keep all fields" };
    const before = cloneConfig(store.state.data!.desired), submit = vi.spyOn(api, "submitPackage");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await render(RoutesView, "/routes");
    try {
      const toggle = () => wrapper.get<HTMLInputElement>('[aria-label="Route enabled for 198.51.100.0/24"] input');
      await toggle().setValue(false);
      expect(store.draft).toEqual({ ...before, routes: [{ ...before.routes[0], enabled: false }] });
      expect(store.draft!.routes[0]!.table).toBe(10000);
      expect(cloneConfig(store.state.data!.desired)).toEqual(before); expect(submit).not.toHaveBeenCalled();
      expect(toggle().element.checked).toBe(false);
      await toggle().setValue(true);
      expect(store.draft?.routes[0]).toEqual(before.routes[0]);
      expect(confirm).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("saves a disabled route from the inline editor without popup confirmation", async () => {
    const store = useControllerStore(), confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await render(RoutesView, "/routes");
    try {
      await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      editor.vm.$emit("change", "enabled", false); await flushPromises();
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.routes[0]!.enabled).toBe(false);
      expect(confirm).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("filters routes by enabled status without hiding disabled records by default", async () => {
    const store = useControllerStore();
    store.state.data!.desired.routes = Array.from({ length: 21 }, (_, index) => ({ ...config().routes[0]!, metric: index + 1, enabled: index % 2 === 0 }));
    const wrapper = await render(RoutesView, "/routes");
    try {
      expect(wrapper.findAll("tbody tr")).toHaveLength(21);
      const status = wrapper.getComponent(ResourceFilters).findAll("select").find(select => select.find('option[value="Disabled"]').exists())!;
      await status.setValue("Disabled"); expect(wrapper.findAll("tbody tr")).toHaveLength(10);
      await status.setValue("Enabled"); expect(wrapper.findAll("tbody tr")).toHaveLength(11);
    } finally { wrapper.unmount(); }
  });
  it("filters routes by interface identity while showing display names", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.metadata = { display_name: "WAN", description: "" };
    store.state.data!.desired.routes = Array.from({ length: 21 }, () => ({ ...config().routes[0]! }));
    const wrapper = await render(RoutesView, "/routes");
    const filters = wrapper.getComponent(ResourceFilters);
    const select = filters.findAll("select").find(select => select.text().includes("LAB0 (WAN)"))!;
    expect(select.find('option[value="All"]').exists()).toBe(true);
    await select.setValue("lab0");
    expect(filters.props("modelValue").interface).toBe("lab0");
    wrapper.unmount();
  });
  it("stages Dynamic DNS entries with a secret reference only and clears the secret", async () => {
    const store = useControllerStore();
    vi.spyOn(api, "getDynamicDnsStatus").mockResolvedValue({ entries: [] });
    const upload = vi.spyOn(api, "uploadDynamicDnsSecret").mockResolvedValue({ secret_ref: "b".repeat(32) });
    const wrapper = await render(DynamicDnsView, "/services/dynamic-dns");
    await wrapper.findAll("button").find(button => button.text() === "Add entry")!.trigger("click");
    const set = (label: string, value: unknown) => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("label") === label)!.vm.$emit("update:modelValue", value);
    set("Name", "azure-wan"); set("Tenant ID", "11111111-1111-4111-8111-111111111111"); set("Client ID", "22222222-2222-4222-8222-222222222222");
    set("Azure DNS zone resource ID", "/subscriptions/x/resourceGroups/dns-rg/providers/Microsoft.Network/dnszones/example.com");
    set("Record name (@ for the zone apex)", "home"); set("Client secret", "synthetic-secret");
    wrapper.findComponent(stubs.VSelect).vm.$emit("update:modelValue", "lab0");
    await flushPromises(); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(store.draft?.dynamic_dns).toEqual([expect.objectContaining({ name: "azure-wan", secret_ref: "b".repeat(32), source_interface: "lab0", ttl_seconds: 300 })]);
    expect(JSON.stringify(store.$state)).not.toContain("synthetic-secret");
    expect(wrapper.find("form").exists()).toBe(false);
    wrapper.unmount();
  });
  it("marks enabled IPv4 routes on DHCP interfaces as waiting without a valid lease, never changing configured intent", async () => {
    const store = useControllerStore(), base = config().routes[0]!;
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    store.state.data!.desired.routes = [{ ...base, destination: "198.51.100.0/24" }, { ...base, destination: "203.0.113.0/24", enabled: false }, { ...base, destination: "2001:db8:1::/48" }];
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: {}, errors: { lab0: "no offers" } } }; store.runtime.stale = false; store.runtime.lastSuccess = Date.now();
    const wrapper = await render(RoutesView, "/routes");
    const waiting = () => wrapper.findAll("tbody tr").map(row => row.text().includes("DHCP error"));
    expect(waiting()).toEqual([true, false, false]);
    expect(wrapper.find('[title*="no offers"]').exists()).toBe(true);
    const lease = { client: store.state.data!.desired.dhcp_clients!.lab0!, address: "192.0.2.10/24", server: "192.0.2.1", acquired_at: Math.floor(Date.now() / 1000), lifetime: 3600, renewal: 1800, rebinding: 3000, routes: [], dns: [], domain: "", mtu: null };
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { lab0: lease }, errors: {} } }; await flushPromises();
    expect(waiting()).toEqual([false, false, false]);
    expect(store.state.data!.desired.routes[0]!.enabled).toBe(true);
    wrapper.unmount();
  });
  it("keeps Direct routes direct instead of silently pinning an inferred default gateway", async () => {
    const store = useControllerStore();
    store.state.data!.desired.routes = [{ ...config().routes[0]!, destination: "0.0.0.0/0", gateway: "192.0.2.1", table: 254, metric: 100 }];
    const wrapper = await render(RoutesView, "/routes");
    for (const destination of ["20.243.160.145/32", "192.0.2.128/25"]) {
      await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      editor.vm.$emit("change", "destination", destination); editor.vm.$emit("change", "interface", "lab0"); editor.vm.$emit("change", "metric", 1);
      await flushPromises();
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.routes.find(route => route.destination === destination)?.gateway).toBeUndefined();
      store.discardDraft();
    }
    wrapper.unmount();
  });
  it("explicitly converts a pinned route to DHCP while preserving its table, metric and metadata without a live write", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces[0] = { ...desired.interfaces[0]!, kind: "ethernet", addresses: [] };
    desired.dhcp_clients = { lab0: dhcpClientSchema.parse({}) };
    desired.routes[0] = { ...desired.routes[0]!, gateway: "172.16.6.1", metric: 77, enabled: false,
      metadata: { display_name: "VPN endpoint", description: "Preserve" } };
    const before = cloneConfig(desired), submit = vi.spyOn(api, "submitPackage");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await render(RoutesView, "/routes");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.props("form").gateway_mode).toBe("static");
    const mode = editor.findAllComponents(FieldInput).find(input => input.props("field").key === "gateway_mode")!;
    await mode.get("select").setValue("dhcp");
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.routes[0]).toEqual({ ...before.routes[0], gateway: "dhcp" });
    expect(wrapper.text()).toContain("DHCP gateway");
    expect(desired.routes).toEqual(before.routes);
    expect(submit).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    expect(wrapper.getComponent(ResourceRowEditor).props("form").gateway_mode).toBe("dhcp");
    await wrapper.getComponent(ResourceRowEditor).findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.routes[0]).toEqual({ ...before.routes[0], gateway: "dhcp" });
    wrapper.unmount();
  });
  it.each([["destination", "interface"], ["interface", "destination"]])(
    "defaults new DHCP routes automatically with input order %j", async (first, second) => {
      const store = useControllerStore(), desired = store.state.data!.desired;
      desired.interfaces[0] = { ...desired.interfaces[0]!, kind: "ethernet", addresses: [] };
      desired.dhcp_clients = { lab0: dhcpClientSchema.parse({}) };
      desired.routes = [];
      const submit = vi.spyOn(api, "submitPackage");
      const wrapper = await render(RoutesView, "/routes");
      await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
      const editor = wrapper.getComponent(ResourceRowEditor);
      const values: Record<string, string> = { destination: "203.0.113.1/32", interface: "lab0" };
      editor.vm.$emit("change", first!, values[first!]);
      editor.vm.$emit("change", second!, values[second!]);
      await flushPromises();
      expect(editor.props("form").gateway_mode).toBe("dhcp");
      expect(editor.props("form").gateway).toBe("dhcp");
      expect(wrapper.get('tr[aria-label="Route editor"]').findAll("select")).toHaveLength(2);
      expect(wrapper.find('[aria-label="Route options"]').exists()).toBe(false);
      expect(editor.findAllComponents(FieldInput).find(field => field.props("field").key === "gateway")!.props("field").disabled).toBe(true);
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.routes).toEqual([{ enabled: true, destination: "203.0.113.1/32", interface: "lab0", gateway: "dhcp", table: 254, metric: 1 }]);
      expect(submit).not.toHaveBeenCalled(); expect(desired.routes).toEqual([]);
      wrapper.unmount();
    },
  );
  it("derives and displays each saved gateway type without persisting an extra type field", async () => {
    const store = useControllerStore(), base = config().routes[0]!;
    store.state.data!.desired.routes = [
      { ...base, metric: 1 }, { ...base, metric: 2, gateway: "172.16.6.1" }, { ...base, metric: 3, gateway: "dhcp" },
    ];
    const before = cloneConfig(store.state.data!.desired);
    const wrapper = await render(RoutesView, "/routes");
    const headers = wrapper.findAll("th").map(header => header.text()), column = headers.indexOf("Gateway type");
    expect(column).toBeGreaterThan(-1);
    expect(wrapper.findAll("tbody tr").map(row => cellValue(row.findAll("td")[column]!))).toEqual(["Direct", "Static address", "DHCP gateway"]);
    expect(cloneConfig(store.state.data!.desired)).toEqual(before); expect(store.draft).toBeNull();
    wrapper.unmount();
  });
  it("retains an explicit inline type override but derives a new default when the interface changes", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces[0] = { ...desired.interfaces[0]!, kind: "ethernet", addresses: [] };
    desired.interfaces.push({ ...desired.interfaces[0], name: "wan1" });
    desired.dhcp_clients = { lab0: dhcpClientSchema.parse({}) };
    const wrapper = await render(RoutesView, "/routes");
    await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    editor.vm.$emit("change", "interface", "lab0");
    editor.vm.$emit("change", "destination", "203.0.113.1/32"); await flushPromises();
    expect(editor.props("form").gateway_mode).toBe("dhcp");
    const mode = editor.findAllComponents(FieldInput).find(input => input.props("field").key === "gateway_mode")!;
    await mode.get("select").setValue("direct");
    editor.vm.$emit("change", "destination", "203.0.113.2/32"); await flushPromises();
    expect(editor.props("form").gateway_mode).toBe("direct");
    expect(editor.props("form").gateway).toBeUndefined();
    editor.vm.$emit("change", "interface", "wan1"); await flushPromises();
    expect(editor.props("form").gateway_mode).toBe("direct");
    editor.vm.$emit("change", "interface", "lab0"); await flushPromises();
    expect(editor.props("form").gateway_mode).toBe("dhcp");
    editor.vm.$emit("change", "destination", "2001:db8::/32"); await flushPromises();
    expect(editor.props("form").gateway_mode).toBe("direct");
    expect(editor.props("form").gateway).toBeUndefined();
    wrapper.unmount();
  });
  it.each(["ethernet", "vlan"] as const)("offers DHCP gateways for draft %s clients and IPv4, retaining invalid selections for inline correction", async kind => {
    const store = useControllerStore();
    store.draft = cloneConfig(store.state.data!.desired);
    store.draft.interfaces[0] = kind === "ethernet" ? { ...store.draft.interfaces[0]!, kind, addresses: [] } :
      { ...store.draft.interfaces[0]!, kind, addresses: [], vlan: { parent: "eth0", id: 20 } };
    store.draft.dhcp_clients = { lab0: dhcpClientSchema.parse({}) };
    const wrapper = await render(RoutesView, "/routes");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    const choices = () => editor.props("fields").find(field => field.key === "gateway_mode")!.choices;
    expect(choices()).toContainEqual({ title: "DHCP gateway", value: "dhcp" });
    editor.vm.$emit("change", "destination", "2001:db8::/32"); await flushPromises();
    expect(choices()?.some(choice => choice.value === "dhcp")).toBe(false);
    editor.vm.$emit("change", "destination", "203.0.113.1/32"); await flushPromises();
    delete store.draft.dhcp_clients; await flushPromises();
    expect(choices()?.some(choice => choice.value === "dhcp")).toBe(false);
    editor.vm.$emit("change", "gateway_mode", "dhcp"); await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.get('[role="alert"]').text()).toContain("DHCPv4 on the selected managed Ethernet");
    expect(editor.props("form").gateway).toBe("dhcp");
    expect(store.draft.routes[0]!.gateway).toBeUndefined();
    wrapper.unmount();
  });
  it("distinguishes initial DHCP loading, waiting, errors, expiry and recovery without rewriting a route", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces[0] = { ...desired.interfaces[0]!, kind: "ethernet", addresses: [] };
    desired.dhcp_clients = { lab0: dhcpClientSchema.parse({}) };
    desired.routes[0]!.gateway = "dhcp";
    const before = cloneConfig(desired);
    store.runtime.data = null; store.runtime.loading = true;
    const wrapper = await render(RoutesView, "/routes");
    const feedback = () => wrapper.findAll(".status-chip").filter(chip => /Waiting for DHCP|DHCP error/.test(chip.text()));
    expect(feedback()).toHaveLength(0);
    store.runtime.loading = false; store.runtime.error = "HTTP 503: runtime unavailable"; await flushPromises();
    expect(feedback()[0]!.attributes("title")).toContain("runtime unavailable");
    store.runtime.error = null; store.runtime.data = { ...runtime(), dhcp_clients: { leases: {}, errors: {} } };
    store.runtime.stale = false; await flushPromises();
    expect(feedback()[0]!.text()).toBe("Waiting for DHCP");
    const lease = { client: desired.dhcp_clients.lab0!, address: "10.4.50.70/24", server: "10.4.40.40",
      acquired_at: Math.floor(Date.now() / 1000), lifetime: 3600, renewal: 1800, rebinding: 3000,
      routes: [], dns: [], domain: "", mtu: null };
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { lab0: lease }, errors: {} } }; await flushPromises();
    expect(feedback()).toHaveLength(0);
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { lab0: lease }, errors: { lab0: "No usable DHCP default gateway" } } }; await flushPromises();
    expect(feedback()[0]!.text()).toBe("DHCP error");
    expect(feedback()[0]!.attributes("title")).toContain("No usable DHCP default gateway");
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { lab0: { ...lease, acquired_at: 0 } }, errors: {} } }; await flushPromises();
    expect(feedback()[0]!.text()).toBe("Waiting for DHCP");
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { lab0: { ...lease, address: "172.16.6.20/24" } }, errors: {} } }; await flushPromises();
    expect(feedback()).toHaveLength(0);
    expect(cloneConfig(desired)).toEqual(before); expect(store.draft).toBeNull();
    wrapper.unmount();
  });
  it.each([
    { component: RoutesView, path: "/routes", section: "routes" as const, identity: "203.0.113.0/24", invalid: "metric", valid: 0,
      values: { destination: "203.0.113.0/24", interface: "lab0", table: 10000, metric: 0 } },
    { component: GatewayMonitorsView, path: "/gateway-monitors", section: "gateway_monitors" as const, identity: "backup", invalid: "probe_interval_ms", valid: 1000,
      values: { name: "backup", interface: "lab0", target: "198.51.100.1", routing_table: 10001 } },
  ])("adds and validates $section inline while protecting dirty input", async ({ component, path, section, identity, invalid, valid, values }) => {
    const store = useControllerStore();
    if (section === "gateway_monitors") {
      store.state.data!.desired.routes.push({ ...store.state.data!.desired.routes[0]!, table: 254 });
    }
    const before = cloneConfig(store.state.data!.desired), submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(component, path);
    await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    let editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("metadata");
    if (section === "gateway_monitors") expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("routing_table");
    if (section === "gateway_monitors") {
      expect(editor.props("fields").map(field => field.key)).not.toContain("enabled");
      expect(editor.props("fields").map(field => field.key)).not.toContain("source_address");
      expect(editor.props("fields").map(field => field.key)).not.toContain("gateway");
      expect(editor.props("form").enabled).toBe(true);
    }
    if (section === "routes") expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("table");
    if (section === "routes") expect(editor.findAllComponents(FieldInput).find(field => field.props("field").key === "gateway")!.props("field").disabled).toBe(true);
    for (const [key, value] of Object.entries(values)) editor.vm.$emit("change", key, value);
    editor.vm.$emit("change", invalid, -1);
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(true);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    if (section === "gateway_monitors") {
      expect(editor.get(".resource-editor-options").isVisible()).toBe(true);
      expect(editor.findAll("button").find(button => button.text() === "Hide advanced")!.attributes("aria-expanded")).toBe("true");
    }
    expect(store.draft).toBeNull();
    editor.vm.$emit("change", invalid, valid);
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft?.[section]).toHaveLength(before[section].length + 1);
    if (section === "gateway_monitors") {
      expect(store.draft?.gateway_monitors.at(-1)?.routing_table).toBe(254);
      expect(store.draft?.gateway_monitors.at(-1)?.source_address).toBe("192.0.2.10");
      expect(store.draft?.gateway_monitors.at(-1)?.enabled).toBe(true);
      expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Enabled");
      await wrapper.get('input[type="checkbox"]').setValue(false);
      expect(store.draft?.gateway_monitors.at(-1)?.enabled).toBe(false);
      await wrapper.get('input[type="checkbox"]').setValue(true);
      expect(store.draft?.gateway_monitors.at(-1)?.enabled).toBe(true);
      expect(store.draft?.gateway_monitors.slice(0, -1)).toEqual(before.gateway_monitors);
    }
    if (section === "routes") {
      expect(store.draft?.routes.at(-1)?.table).toBe(10000);
      expect(store.draft?.routes.at(-1)?.gateway).toBeUndefined();
      expect(store.draft?.routes.slice(0, -1)).toEqual(before.routes);
    }
    expect(store.draft?.interfaces).toEqual(before.interfaces);
    expect(store.draft?.firewall).toEqual(before.firewall);
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Changes");
    const saved = cloneConfig(store.draft!);
    const row = wrapper.findAll("tbody tr").find(item => item.text().includes(identity))!;
    await row.get('[aria-label="Edit / stage"]').trigger("click");
    editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.props("form")[invalid]).toBe(valid);
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("metadata");
    if (section === "gateway_monitors") expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).toContain("latency_threshold_ms");
    editor.vm.$emit("change", invalid, valid + 1); await flushPromises(); await flushPromises();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await wrapper.findAll("button").find(button => button.text().startsWith("Add "))!.trigger("click");
    expect(confirm).toHaveBeenCalled();
    expect(wrapper.getComponent(ResourceRowEditor).props("form")[invalid]).toBe(valid + 1);
    confirm.mockReturnValue(true);
    await editor.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft).toEqual(saved); expect(store.editorDirty).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("adds and edits masquerading inline with local validation and draft-only saves", async () => {
    const store = useControllerStore();
    store.state.data!.desired.firewall.nat.masquerade[0]!.metadata = { display_name: "Existing", description: "Keep this" };
    Object.assign(store.state.data!.desired.firewall.nat.masquerade[0]!, { origin: "import", import_source: "other_provider" });
    const before = cloneConfig(store.state.data!.desired), submit = vi.spyOn(api, "submitPackage");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await render(NATView, "/nat");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      let editor = wrapper.getComponent(ResourceRowEditor);
      expect(editor.props("position")).toBe(2);
      expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).toEqual(["family", "source", "out_interface"]);
      expect(editor.findAll("td").map(cell => Number(cell.attributes("colspan") ?? 1)).reduce((sum, count) => sum + count, 0)).toBe(8);
      editor.vm.$emit("change", "out_interface", "lab0");
      editor.vm.$emit("change", "source", "2001:db8::/64");
      await flushPromises();
      editor.vm.$emit("stage"); await flushPromises();
      expect(wrapper.get('[role="alert"]').text()).toBeTruthy();
      expect(editor.props("errors").editor).toContain("Source must match selected family");
      expect(store.draft).toBeNull();
      editor.vm.$emit("change", "source", "192.0.2.0/24"); await flushPromises();
      editor.vm.$emit("stage"); await flushPromises();
      expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
      expect(store.draft?.firewall.nat.masquerade).toEqual([
        ...before.firewall.nat.masquerade, { origin: "manual", import_source: null, family: "ipv4", source: "192.0.2.0/24", out_interface: "lab0" },
      ]);
      await wrapper.findAll('[aria-label="Edit / stage"]')[0]!.trigger("click");
      editor = wrapper.getComponent(ResourceRowEditor);
      expect(editor.props("position")).toBe(1);
      expect(editor.props("form").metadata).toEqual(before.firewall.nat.masquerade[0]!.metadata);
      expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).toEqual(["family", "source", "out_interface"]);
      expect(editor.find("fieldset").exists()).toBe(false);
      editor.vm.$emit("change", "source", "198.51.100.0/24"); await flushPromises();
      editor.vm.$emit("stage"); await flushPromises();
      expect(store.draft?.firewall.nat.masquerade[0]).toEqual({ ...before.firewall.nat.masquerade[0], source: "198.51.100.0/24" });
      expect(store.draft?.routes).toEqual(before.routes);
      expect(store.draft?.interfaces).toEqual(before.interfaces);
      expect(cloneConfig(store.state.data!.desired)).toEqual(before);
      expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Changes");
      expect(submit).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("cancels, switches and drags inline masquerade rules without popups or stale edits", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.firewall.nat.masquerade.push({ family: "ipv6", out_interface: "lab0" });
    const before = cloneConfig(desired), confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const wrapper = await render(NATView, "/nat");
    try {
      await wrapper.findAll('[aria-label="Edit / stage"]')[0]!.trigger("click");
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "source", "192.0.2.0/24"); await flushPromises();
      await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
      expect(wrapper.findAllComponents(ResourceRowEditor)).toHaveLength(1);
      expect(wrapper.getComponent(ResourceRowEditor).props("form").family).toBe("ipv6");
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "source", "2001:db8::/64"); await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
      expect(wrapper.getComponent(ResourceRowEditor).props("position")).toBe(3);
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "source", "192.0.2.0/24"); await flushPromises();
      await wrapper.get('[aria-label="Masquerade editor"]').trigger("keydown", { key: "Escape" });
      expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
      expect(store.draft).toBeNull(); expect(store.editorDirty).toBe(false);
      await wrapper.findAll('[aria-label="Edit / stage"]')[0]!.trigger("click");
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "source", "192.0.2.0/24"); await flushPromises();
      expect(wrapper.get('[aria-label="Drag rule 2"]').attributes("disabled")).toBeDefined();
      await wrapper.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      expect(wrapper.find('[aria-label="Move up"]').exists()).toBe(false);
      expect(wrapper.find('[aria-label="Move down"]').exists()).toBe(false);
      await dragRule(wrapper.get('[aria-label="Drag rule 2"]'), wrapper.get('[data-rule-index="0"]').element);
      expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
      expect(store.draft?.firewall.nat.masquerade).toEqual([...before.firewall.nat.masquerade].reverse());
      await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "out_interface", "lab0"); await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
      expect(store.editorDirty).toBe(false);
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(confirm).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it.each([
    ["legacy firewall", FirewallView, "/firewall"],
    ["masquerade", NATView, "/nat"],
  ] as const)("drags %s rules across multiple positions without swapping intervening rules", async (name, component, path) => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    if (name === "legacy firewall") desired.firewall.rules.push({ source: "198.51.100.0/24", action: "drop" }, { action: "accept" });
    else desired.firewall.nat.masquerade.push({ family: "ipv4", out_interface: "lab0", source: "192.0.2.0/25" }, { family: "ipv4", out_interface: "lab0", source: "192.0.2.128/25" });
    const before = cloneConfig(desired);
    const original = name === "legacy firewall" ? before.firewall.rules : before.firewall.nat.masquerade;
    const wrapper = await render(component, path);
    try {
      expect(wrapper.find('button[aria-label^="Move "]').exists()).toBe(false);
      await dragRule(wrapper.get('[aria-label="Drag rule 1"]'), wrapper.get('[data-rule-index="2"]').element, "touch");
      const actual = name === "legacy firewall" ? store.draft!.firewall.rules : store.draft!.firewall.nat.masquerade;
      expect(actual).toEqual([original[1], original[2], original[0]]);
      expect(cloneConfig(store.state.data!.desired)).toEqual(before);
      store.busy = true; await flushPromises();
      expect(wrapper.get('[aria-label="Drag rule 1"]').attributes("disabled")).toBeDefined();
    } finally { wrapper.unmount(); }
  });
  it("adds masquerading inline to an empty table and disables editing in read-only mode", async () => {
    const store = useControllerStore();
    store.state.data!.desired.firewall.nat.masquerade = [];
    const wrapper = await render(NATView, "/nat");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
      expect(wrapper.findAllComponents(ResourceRowEditor)).toHaveLength(1);
      expect(wrapper.getComponent(ResourceRowEditor).props("position")).toBe(1);
      expect(wrapper.text()).not.toContain("No configured resources.");
      wrapper.getComponent(ResourceRowEditor).vm.$emit("change", "out_interface", "lab0"); await flushPromises();
      wrapper.getComponent(ResourceRowEditor).vm.$emit("stage"); await flushPromises();
      expect(store.draft?.firewall.nat.masquerade).toEqual([{ origin: "manual", import_source: null, family: "ipv4", out_interface: "lab0" }]);
      store.busy = true; await flushPromises();
      expect(wrapper.findAll("button").find(button => button.text() === "Add rule")!.attributes("disabled")).toBeDefined();
      expect(wrapper.get('[aria-label="Edit / stage"]').attributes("disabled")).toBeDefined();
    } finally { wrapper.unmount(); }
  });
  it("preserves edited route tables and pinned gateways unless explicitly changed", async () => {
    const store = useControllerStore();
    store.state.data!.desired.routes[0]!.gateway = "192.0.2.1";
    const before = cloneConfig(store.state.data!.desired);
    expect(before.routes[0]!.table).toBe(10000);
    const wrapper = await render(RoutesView, "/routes");
    await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("table");
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Table");
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).toContain("gateway");
    expect(wrapper.findAll("th").map(header => header.text())).toContain("Gateway");
    editor.vm.$emit("change", "metric", 42);
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft?.routes).toEqual([{ ...before.routes[0], metric: 42 }, ...before.routes.slice(1)]);
    expect(cloneConfig(store.state.data!.desired)).toEqual(before);
    wrapper.unmount();
  });
  it("saves edited gateway monitors in table 254 without a routing table control", async () => {
    const store = useControllerStore();
    store.state.data!.desired.gateway_monitors = [{ ...monitor(), metadata: { display_name: "Office uplink", description: "Retained monitor notes" } }];
    store.state.data!.desired.routes.push({ ...store.state.data!.desired.routes[0]!, table: 254 });
    const before = cloneConfig(store.state.data!.desired);
    expect(before.gateway_monitors[0]!.routing_table).toBe(10000);
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("routing_table");
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("metadata");
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Routing table");
    editor.vm.$emit("change", "routing_table", 10001);
    editor.vm.$emit("change", "latency_threshold_ms", 175);
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft?.gateway_monitors).toEqual([{ ...before.gateway_monitors[0], routing_table: 254, latency_threshold_ms: 175 }]);
    expect(store.draft?.gateway_monitors[0]?.metadata).toEqual(before.gateway_monitors[0]!.metadata);
    expect(store.draft?.routes).toEqual(before.routes);
    expect(cloneConfig(store.state.data!.desired)).toEqual(before);
    wrapper.unmount();
  });
  it.each([
    { target: "198.51.100.1", source: "192.0.2.10", network: "198.51.100.0/24", sourceNetwork: "192.0.2.0/24", via: undefined },
    { target: "2001:db8:1::1", source: "2001:db8::10", network: "2001:db8:1::/64", sourceNetwork: "2001:db8::/64", via: undefined },
    { target: "2001:db8:1::1", source: "2001:db8::10", network: "2001:db8:1::/64", sourceNetwork: "2001:db8::/64", via: "2001:db8::1" },
  ])("derives the monitor source and gateway for $target through $via", async ({ target, source, network, via }) => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.addresses = ["2001:db8::10/64", "192.0.2.10/24"];
    store.state.data!.desired.routes = [{ enabled: true, destination: network, interface: "lab0", table: 254, metric: 1, ...(via ? { gateway: via } : {}) }];
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    expect(editor.props("fields").map(field => field.key)).not.toContain("gateway");
    expect(editor.props("fields").find(field => field.key === "target")?.label).toBe("Probe Target");
    for (const [key, value] of Object.entries({ name: "automatic", interface: "lab0", target })) editor.vm.$emit("change", key, value);
    await flushPromises();
    expect(editor.props("form").source_address).toBe(source);
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft?.gateway_monitors[0]).toMatchObject({ enabled: true, source_address: source, gateway: via ?? target, routing_table: 254 });
    wrapper.unmount();
  });
  it("updates the monitor source on interface changes and reports missing addresses at Interface", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces.push({ ...store.state.data!.desired.interfaces[0]!, name: "empty0", addresses: [] });
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    for (const [key, value] of Object.entries({ name: "automatic", interface: "lab0", target: "198.51.100.1" })) editor.vm.$emit("change", key, value);
    await flushPromises(); expect(editor.props("form").source_address).toBe("192.0.2.10");
    editor.vm.$emit("change", "interface", "empty0"); await flushPromises();
    expect(editor.props("form").source_address).toBe("");
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(editor.props("errors")["editor.interface"]).toEqual(["The selected interface needs a configured source IP of the same IP version as the probe target, not the same address or subnet."]);
    expect(store.draft).toBeNull();
    editor.vm.$emit("change", "interface", "lab0"); await flushPromises();
    expect(editor.props("form").source_address).toBe("192.0.2.10");
    wrapper.unmount();
  });
  it("derives the monitor gateway by prefix length then metric on its selected interface and table", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push({ ...desired.interfaces[0]!, name: "other0", addresses: ["203.0.113.10/24"] });
    desired.routes = [
      { enabled: true, destination: "0.0.0.0/0", interface: "lab0", gateway: "192.0.2.1", table: 254, metric: 1 },
      { enabled: true, destination: "198.51.100.0/24", interface: "lab0", gateway: "192.0.2.2", table: 254, metric: 20 },
      { enabled: true, destination: "198.51.100.0/24", interface: "lab0", gateway: "192.0.2.3", table: 254, metric: 5 },
      { enabled: true, destination: "198.51.100.1/32", interface: "lab0", gateway: "192.0.2.4", table: 10000, metric: 1 },
      { enabled: true, destination: "198.51.100.1/32", interface: "other0", gateway: "203.0.113.1", table: 254, metric: 1 },
    ];
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    for (const [key, value] of Object.entries({ name: "automatic", interface: "lab0", target: "198.51.100.1" })) editor.vm.$emit("change", key, value);
    await flushPromises(); expect(editor.props("form").gateway).toBe("192.0.2.3");
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.findComponent(ResourceRowEditor).exists()).toBe(false);
    expect(store.draft?.gateway_monitors[0]?.gateway).toBe("192.0.2.3");
    wrapper.unmount();
  });
  it.each(["missing", "ambiguous"])("rejects a %s monitor route without changing the draft", async mode => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.routes = mode === "missing" ? [] : ["192.0.2.1", "192.0.2.2"].map(gateway => ({ enabled: true, destination: "198.51.100.0/24", interface: "lab0", gateway, table: 254, metric: 1 }));
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.findAll("button").find(button => button.text() === "Add monitor")!.trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    for (const [key, value] of Object.entries({ name: "automatic", interface: "lab0", target: "198.51.100.1" })) editor.vm.$emit("change", key, value);
    await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(editor.props("errors")["editor.target"]).toEqual(["In Static Routes, add or enable a route covering this probe IP on this interface; if routes tie, lower the intended route's metric."]);
    expect(editor.props("error")).toBe("Cannot determine which gateway to use to reach this probe IP on the selected interface.");
    expect(store.draft).toBeNull();
    wrapper.unmount();
  });
  it("preserves disabled monitor state and its suitable source, and validates the saved-row switch", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.addresses.push("192.0.2.20/24");
    store.state.data!.desired.gateway_monitors = [{ ...monitor(), enabled: false, source_address: "192.0.2.20", routing_table: 254 }];
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
    const editor = wrapper.getComponent(ResourceRowEditor);
    editor.vm.$emit("change", "latency_threshold_ms", 175); await flushPromises();
    await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.gateway_monitors[0]).toMatchObject({ enabled: false, source_address: "192.0.2.20", latency_threshold_ms: 175 });
    store.connected = false; await flushPromises();
    expect(wrapper.get('input[type="checkbox"]').attributes("disabled")).toBeDefined();
    store.connected = true; await flushPromises();
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(store.draft?.gateway_monitors[0]?.enabled).toBe(false);
    expect(wrapper.getComponent(ResourceRowEditor).props("error")).toBe("Cannot determine which gateway to use to reach this probe IP on the selected interface.");
    expect(wrapper.text()).toContain("In Static Routes, add or enable a route covering this probe IP");
    wrapper.unmount();
  });
  it("separates physical inventory from dummy interfaces and read-only loopback", async () => {
    useControllerStore().state.data!.desired.interfaces = [];
    const link = { name: "eth0", kind: "ethernet", index: 2, mac: null, mtu: 1500, up: true, addresses: [] as string[], ownership: "unmanaged" as const, role: null, addressing_type: null };
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([link, { ...link, name: "dummy0", kind: "dummy" }, { ...link, name: "lo", kind: "loopback", ownership: "loopback", role: "loopback", addressing_type: "static", addresses: ["127.0.0.1/8", "::1/128"] }]);
    const physical = await render(InterfaceInventory, "/interfaces");
    try {
      expect(physical.findAll("tbody tr").map(row => cellValue(row.find("td")))).toEqual(["ETH0"]);
    } finally { physical.unmount(); }
    const loopbacks = await render(InterfaceInventory, "/loopbacks", { loopbacks: true });
    try {
      expect(loopbacks.findAll("tbody tr").map(row => cellValue(row.find("td")))).toEqual(["DUMMY0", "LO"]);
      expect(loopbacks.findAll("th").map(header => header.text())).not.toContain("Reload DHCP");
      const loopback = loopbacks.findAll("tbody tr").find(row => row.text().includes("127.0.0.1/8"))!;
      expect(loopback.text()).toContain("Read-only"); expect(loopback.find("button").exists()).toBe(false);
    } finally { loopbacks.unmount(); }
  });
  it.each([
    { up: true, addresses: ["127.0.0.1/8", "::1/128"] },
    { up: false, addresses: ["127.0.0.1/8"] },
    { up: true, addresses: [] },
    { up: false, addresses: [] },
  ])("keeps kernel loopback labels fixed and read-only with $up admin state and $addresses", async ({ up, addresses }) => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    store.state.data = null;
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([{
      name: "kernel0", kind: "loopback", ownership: "loopback", index: 1, mac: null, mtu: 65536, up, addresses,
      role: "loopback", addressing_type: "static",
    }]);
    const wrapper = await render(InterfaceInventory, "/loopbacks", { loopbacks: true });
    try {
      const cells = wrapper.get("tbody tr").findAll("td").map(cellValue);
      expect(cells).toEqual(["KERNEL0", "Loopback", up ? "Up" : "Down", "65536", addresses.filter(address => !address.includes(":")).join(", ") || "None", "Static", "Read-only"]);
      expect(wrapper.find("tbody button, tbody select, tbody input").exists()).toBe(false);
      expect(store.draft).toBeNull();
      expect(submit).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it.each([
    { kind: "ethernet" }, { kind: "dummy" },
    { kind: "vlan", vlan: { parent: "lab0", id: 10 } },
    { kind: "wireguard", wireguard: { key_ref: "wg-key", listen_port: 51820, peers: [] } },
  ])("never accepts a managed Loopback role on $kind", fields => {
    const desired = config(), link = { ...desired.interfaces[0]!, ...fields };
    expect(configSchema.safeParse({ ...desired, interfaces: [{ ...link, role: "wan" }] }).success).toBe(true);
    const result = configSchema.safeParse({ ...desired, interfaces: [{ ...link, role: "loopback" }] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map(issue => issue.path.join("."))).toContain("interfaces.0.role");
  });
  it("edits dummy settings from Loopbacks without copying live addresses or writing to the firewall", async () => {
    const store = useControllerStore(), before = config(), submit = vi.spyOn(api, "submitPackage");
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([
      { name: "lab0", kind: "dummy", index: 2, mac: null, mtu: 1500, up: true, addresses: ["203.0.113.99/32"], ownership: "managed", role: null, addressing_type: null },
      { name: "lo", kind: "loopback", index: 1, mac: null, mtu: 65536, up: true, addresses: ["127.0.0.1/8", "::1/128"], ownership: "loopback", role: "loopback", addressing_type: "static" },
    ]);
    const wrapper = await render(LoopbacksView, "/loopbacks");
    try {
      expect(wrapper.get("tbody").text()).toContain("203.0.113.99/32");
      expect(wrapper.findAll("th").map(header => header.text())).toEqual(["Name", "Role", "Admin state", "MTU", "Active Addresses", "Mode", "Actions"]);
      expect(wrapper.text()).not.toMatch(/dummy/i);
      const loopback = wrapper.findAll("tbody tr").find(row => cellValue(row.find("td")) === "LO")!;
      expect(loopback.find("button").exists()).toBe(false); expect(loopback.text()).toContain("Read-only");
      await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
      const fields = wrapper.findAllComponents(FieldInput);
      expect(fields.map(field => field.props("field").key)).toEqual(["name", "role", "addresses"]);
      expect(fields.find(field => field.props("field").key === "role")!.props("field").choices).toEqual([
        { title: "WAN", value: "wan" }, { title: "LAN", value: "lan" }, { title: "Unassigned", value: "unassigned" },
      ]);
      expect(cellValue(wrapper.get('[aria-label="Loopback editor"]').findAll("td")[3]!)).toBe("1500");
      expect(wrapper.find('input[type="checkbox"]').exists()).toBe(true);
      expect(wrapper.text()).not.toContain("not carrier readiness");
      expect(wrapper.text()).not.toMatch(/dummy/i);
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.find('tbody tr[aria-label="Loopback editor"]').exists()).toBe(true);
      expect(fields.find(field => field.props("field").key === "addresses")!.props("modelValue")).toBe("192.0.2.10/24");
      fields.find(field => field.props("field").key === "addresses")!.vm.$emit("update:modelValue", "10.10.0.1/32");
      await flushPromises(); await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces[0]).toMatchObject({ name: "lab0", kind: "dummy", mtu: 1500, addresses: ["10.10.0.1/32", "2001:db8::10/64"] });
      expect(cloneConfig(store.state.data!.desired)).toEqual(before); expect(store.draft?.routes).toEqual(before.routes);
      expect(store.draft?.interfaces.some(link => link.name === "lo")).toBe(false); expect(submit).not.toHaveBeenCalled();
      expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Changes");
      expect(wrapper.find("tbody").text()).not.toContain("Unsaved");
    } finally { wrapper.unmount(); }
  });
  it("creates staged dummy loopbacks even before discovery and refuses to manage lo", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([]);
    const wrapper = await render(LoopbacksView, "/loopbacks");
    try {
      expect(wrapper.get("tbody").text()).toContain("LAB0");
      await wrapper.findAll("button").find(button => button.text() === "Add loopback")!.trigger("click");
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.findAll('tbody tr[aria-label="Loopback editor"]')).toHaveLength(1);
      const fields = wrapper.findAllComponents(FieldInput), name = fields.find(field => field.props("field").key === "name")!;
      const admin = wrapper.get('input[type="checkbox"]');
      expect((admin.element as HTMLInputElement).checked).toBe(true);
      expect(fields.map(field => field.props("field").key)).toEqual(["name", "role", "addresses"]);
      expect(cellValue(wrapper.get('[aria-label="Loopback editor"]').findAll("td")[3]!)).toBe("65535");
      expect(wrapper.text()).not.toContain("not carrier readiness");
      await admin.setValue(false);
      name.vm.$emit("update:modelValue", "lo");
      fields.find(field => field.props("field").key === "role")!.vm.$emit("update:modelValue", "unassigned");
      await flushPromises(); await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft).toBeNull(); expect(wrapper.text()).toContain("Only loopback interfaces other than lo");
      name.vm.$emit("update:modelValue", "dummy1");
      await flushPromises(); await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces[1]).toMatchObject({ name: "dummy1", kind: "dummy", role: "unassigned", mtu: 65535, up: false, addresses: [] });
      expect(wrapper.get("tbody").text()).toContain("DUMMY1"); expect(submit).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("adopts an unmanaged dummy through Loopbacks without treating live addresses as configuration", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([{ name: "dummy1", kind: "dummy", index: 3, mac: null, mtu: 9000, up: false, addresses: ["203.0.113.99/32"], ownership: "unmanaged", role: null, addressing_type: null }]);
    const wrapper = await render(LoopbacksView, "/loopbacks");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Manage this interface")!.trigger("click");
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.findAll('tbody tr[aria-label="Loopback editor"]')).toHaveLength(1);
      expect(wrapper.findAllComponents(FieldInput).some(field => field.props("field").key === "mtu")).toBe(false);
      expect(cellValue(wrapper.get('[aria-label="Loopback editor"]').findAll("td")[3]!)).toBe("9000");
      expect(wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!.props("modelValue")).toBe("");
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces.find(link => link.name === "dummy1")).toMatchObject({ kind: "dummy", role: "unassigned", mtu: 9000, up: false, addresses: [] });
      expect(submit).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("keeps loopback validation inline and protects unstaged input when switching rows", async () => {
    const store = useControllerStore(), before = config();
    const wrapper = await render(LoopbacksView, "/loopbacks");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      const add = wrapper.findAll("button").find(button => button.text() === "Add loopback")!;
      await add.trigger("click");
      const field = (key: string) => wrapper.findAllComponents(FieldInput).find(input => input.props("field").key === key)!;
      field("name").vm.$emit("update:modelValue", "dummy1");
      field("addresses").vm.$emit("update:modelValue", "invalid");
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(wrapper.get('[role="alert"]').text()).not.toBe("");
      expect(store.draft).toBeNull();
      await add.trigger("click");
      await wrapper.get('[aria-label="Edit / stage"]').trigger("click");
      await wrapper.get('[aria-label="Delete"]').trigger("click");
      expect(confirm).toHaveBeenCalledTimes(3);
      expect(field("name").props("modelValue")).toBe("dummy1");
      field("addresses").vm.$emit("update:modelValue", "2001:db8::1/64");
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(wrapper.get('[role="alert"]').text()).toContain("Enter IPv4");
      field("addresses").vm.$emit("update:modelValue", "10.10.0.1/32, 10.10.0.2/32");
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces[1]).toMatchObject({ name: "dummy1", addresses: ["10.10.0.1/32", "10.10.0.2/32"] });
      expect(cloneConfig(store.state.data!.desired)).toEqual(before);
      await add.trigger("click");
      field("name").vm.$emit("update:modelValue", "dummy2");
      await flushPromises();
      confirm.mockReturnValue(true);
      await wrapper.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      expect(wrapper.find('[aria-label="Loopback editor"]').exists()).toBe(false);
      expect(store.editorDirty).toBe(false);
    } finally { confirm.mockRestore(); wrapper.unmount(); }
  });
  it("inserts a single loopback editor in an empty inventory even when discovery fails", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces = [];
    vi.mocked(api.getDiscoveredInterfaces).mockRejectedValue(new Error("Discovery failed"));
    const wrapper = await render(LoopbacksView, "/loopbacks");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Add loopback")!.trigger("click");
      expect(wrapper.text()).toContain("Discovery failed");
      expect(wrapper.findAll('tbody tr[aria-label="Loopback editor"]')).toHaveLength(1);
      expect(wrapper.text()).not.toContain("No discovered interfaces");
      wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "name")!.vm.$emit("update:modelValue", "dummy1");
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces).toHaveLength(1);
      expect(store.draft?.interfaces[0]).toMatchObject({ name: "dummy1", kind: "dummy", role: "unassigned", up: true });
    } finally { wrapper.unmount(); }
  });
  it("shows exact read-only connection counters and NAT details and resets paging on filter changes", async () => {
    const store = useControllerStore(), draft = config(); draft.routes[0]!.metric = 42; store.stage(draft);
    const before = JSON.stringify(store.draft), submit = vi.spyOn(api, "submitPackage");
    const read = vi.spyOn(api, "getConnections").mockImplementation(async (query = {}) => ({ ...connections(), offset: query.offset ?? 0, next_offset: query.offset ? null : 100 }));
    const wrapper = await render(ConnectionsView, "/connections");
    try {
      expect(wrapper.get(".connection-bytes").attributes("title")).toBe("18446744073709551615 bytes");
      expect(wrapper.get(".connection-bytes").text()).toBe("18.4 EB"); expect(wrapper.text()).toContain("9007199254740993");
      expect(wrapper.findAll("th").map(header => header.text())).toEqual(["Protocol", "Source", "Destination", "State", "Sent packets", "Received packets", "Sent bytes", "Received bytes", "Timeout", "Delete"]);
      expect(wrapper.get('[data-label="Received packets"]').text()).toBe("Unavailable");
      expect(wrapper.get('[data-label="Received bytes"]').text()).toBe("Unavailable");
      expect(wrapper.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")])).toContainEqual(["TCP", "info"]);
      expect(wrapper.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")])).toContainEqual(["ESTABLISHED", "success"]);
      expect(wrapper.text()).toContain("SNAT");
      expect(wrapper.get('[data-label="Source"]').text()).toBe("192.0.2.10");
      expect(wrapper.find('[title^="Source port"]').exists()).toBe(false);
      expect(wrapper.get('[data-label="Destination"] [title="Destination port 443"]').text()).toBe("443");
      expect(wrapper.find('[aria-label^="Connection details"]').exists()).toBe(false);
      expect(wrapper.find(".connection-details").exists()).toBe(false);
      await wrapper.get('[aria-label="Next connections page"]').trigger("click"); await flushPromises();
      expect(read).toHaveBeenLastCalledWith({ limit: 100, offset: 100 }, expect.any(AbortSignal));
      await wrapper.get('[aria-label="More filters"]').trigger("click");
      await wrapper.findAll("select").find(select => select.element.parentElement?.textContent?.startsWith("Family"))!.setValue("ipv6");
      await wrapper.get('form[aria-label="Connection filters"]').trigger("submit"); await flushPromises();
      expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ family: "ipv6", offset: 0 }), expect.any(AbortSignal));
      expect(JSON.stringify(store.draft)).toBe(before); expect(submit).not.toHaveBeenCalled();
      expect(localStorage.getItem("connections")).toBeNull();
    } finally { wrapper.unmount(); }
  });
  it("filters connection states locally while preserving sorting, paging and refresh selection", async () => {
    const sample = connections(), original = sample.connections[0]!;
    const rows = [original, { ...original, id: "43", state: "UNREPLIED" }, { ...original, id: "44", state: "ESTABLISHED", original_counters: { packets: "2", bytes: "1000" } }];
    const read = vi.spyOn(api, "getConnections").mockResolvedValue({ ...sample, connections: rows, summary: { ...sample.summary, returned: 3, matched: 3 }, next_offset: 100 });
    const wrapper = await render(ConnectionsView, "/connections");
    const stateSelect = wrapper.findAll("select").find(select => select.element.parentElement?.textContent?.startsWith("State"))!;
    try {
      expect(stateSelect.text()).toContain("All states"); expect(stateSelect.text()).toContain("UNREPLIED");
      await stateSelect.setValue("ESTABLISHED");
      expect(wrapper.findAll(".connection-row")).toHaveLength(2); expect(wrapper.text()).toContain("2 shown");
      await wrapper.findAll("th").find(header => header.text() === "Sent packets")!.get("button").trigger("click");
      expect(wrapper.findAll('[data-label="Sent packets"]').map(cell => cell.text())).toEqual(["2", "9007199254740993"]);
      expect(read).toHaveBeenCalledTimes(1);
      read.mockResolvedValue({ ...sample, connections: [{ ...original, state: "CUSTOM_STATE" }] });
      await wrapper.get('[aria-label="Next connections page"]').trigger("click"); await flushPromises();
      expect(read).toHaveBeenLastCalledWith({ limit: 100, offset: 100 }, expect.any(AbortSignal));
      expect(wrapper.findAll(".connection-row")).toHaveLength(0);
      expect(wrapper.text()).toContain("No ESTABLISHED connections on this page."); expect(wrapper.text()).toContain("0 shown");
      expect(stateSelect.element.value).toBe("ESTABLISHED"); expect(stateSelect.text()).toContain("CUSTOM_STATE");
      await stateSelect.setValue(""); expect(wrapper.findAll(".connection-row")).toHaveLength(1);
      await stateSelect.setValue("CUSTOM_STATE");
      await wrapper.get('[aria-label="Refresh connections"]').trigger("click"); await flushPromises();
      expect(stateSelect.element.value).toBe("CUSTOM_STATE"); expect(wrapper.findAll(".connection-row")).toHaveLength(1);
      expect(read).toHaveBeenCalledTimes(3);
    } finally { wrapper.unmount(); }
  });
  it("sorts connection headers both ways with exact counters, natural addresses and unavailable values last", async () => {
    const sample = connections(), original = sample.connections[0]!;
    const rows = [
      { ...original, id: "1", protocol_name: "udp" as const, state: "UNREPLIED", original: { ...original.original, source: "192.0.2.10", destination: "198.51.100.20" }, original_counters: { packets: "9007199254740993", bytes: "9007199254740993" }, reply_counters: { packets: "9007199254740992", bytes: "9007199254740992" }, timeout_seconds: 120 },
      { ...original, id: "2", protocol_name: "tcp" as const, state: "ESTABLISHED", original: { ...original.original, source: "192.0.2.2", destination: "198.51.100.3" }, original_counters: { packets: "9007199254740992", bytes: "9007199254740992" }, reply_counters: { packets: "9007199254740993", bytes: "9007199254740993" }, timeout_seconds: 9 },
      { ...original, id: "3", protocol_name: "icmp" as const, state: "NEW", original_counters: null, timeout_seconds: null },
    ];
    const read = vi.spyOn(api, "getConnections").mockResolvedValue({ ...sample, connections: rows });
    const wrapper = await render(ConnectionsView, "/connections");
    const packets = () => wrapper.findAll('.connection-row [data-label="Sent packets"]').map(cell => cell.text());
    const header = (label: string) => wrapper.findAll("th").find(cell => cell.text() === label)!;
    try {
      expect(wrapper.get('[data-label="Received bytes"]').attributes("title")).toBe("9007199254740992 bytes");
      expect(wrapper.get('[data-label="Received packets"]').text()).toBe("9007199254740992");
      for (const label of ["Sent packets", "Sent bytes", "Timeout"]) {
        await header(label).get("button").trigger("click");
        expect(header(label).attributes("aria-sort")).toBe("ascending");
        expect(packets()).toEqual(["9007199254740992", "9007199254740993", "Unavailable"]);
        await header(label).get("button").trigger("click");
        expect(header(label).attributes("aria-sort")).toBe("descending");
        expect(packets()).toEqual(["9007199254740993", "9007199254740992", "Unavailable"]);
      }
      for (const label of ["Received packets", "Received bytes"]) {
        await header(label).get("button").trigger("click");
        expect(header(label).attributes("aria-sort")).toBe("ascending");
        expect(packets()).toEqual(["9007199254740993", "9007199254740992", "Unavailable"]);
        await header(label).get("button").trigger("click");
        expect(header(label).attributes("aria-sort")).toBe("descending");
        expect(packets()).toEqual(["9007199254740992", "9007199254740993", "Unavailable"]);
      }
      for (const label of ["Source", "Destination", "State"]) {
        await header(label).get("button").trigger("click");
        expect(packets()[0]).toBe("9007199254740992");
      }
      await header("Protocol").get("button").trigger("click");
      expect(packets()).toEqual(["Unavailable", "9007199254740992", "9007199254740993"]);
      await header("Sent packets").get("button").trigger("click");
      await wrapper.get('[aria-label="Refresh connections"]').trigger("click"); await flushPromises();
      expect(packets()).toEqual(["9007199254740992", "9007199254740993", "Unavailable"]);
      expect(read).toHaveBeenCalledTimes(2);
      expect(rows.map(row => row.id)).toEqual(["1", "2", "3"]);
    } finally { wrapper.unmount(); }
  });
  it("does not overlap connection reads, backs off on 503, and pauses when hidden or unmounted", async () => {
    vi.useFakeTimers();
    let finish!: (value: ReturnType<typeof connections>) => void;
    const read = vi.spyOn(api, "getConnections").mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const wrapper = await render(ConnectionsView, "/connections");
    try {
      await vi.advanceTimersByTimeAsync(20000); expect(read).toHaveBeenCalledTimes(1);
      finish(connections()); await flushPromises();
      read.mockRejectedValue(new ApiFailure("HTTP 503: kernel unavailable", 503));
      await vi.advanceTimersByTimeAsync(5000); await flushPromises();
      expect(read).toHaveBeenCalledTimes(2); expect(wrapper.text()).toContain("Stale snapshot");
      expect(wrapper.get(".connection-bytes").attributes("title")).toBe("18446744073709551615 bytes");
      await vi.advanceTimersByTimeAsync(9999); expect(read).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1); expect(read).toHaveBeenCalledTimes(3);
      visibility.mockReturnValue("hidden"); document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(60000); expect(read).toHaveBeenCalledTimes(3);
      read.mockResolvedValue(connections()); visibility.mockReturnValue("visible"); document.dispatchEvent(new Event("visibilitychange")); await flushPromises();
      expect(read).toHaveBeenCalledTimes(4);
      wrapper.unmount(); await vi.advanceTimersByTimeAsync(60000); expect(read).toHaveBeenCalledTimes(4);
    } finally { wrapper.unmount(); visibility.mockRestore(); vi.useRealTimers(); }
  });
  it("shows simulated connections as unmeasured and clears snapshots on disconnect", async () => {
    vi.spyOn(api, "getConnections").mockResolvedValue({ ...connections(), connections: [], next_offset: null, sample: { ...connections().sample, status: "simulated" }, summary: { total: null, matched: null, returned: 0, accounting_unavailable: null } });
    const wrapper = await render(ConnectionsView, "/connections");
    expect(wrapper.text()).toContain("Simulated; no measured connections"); expect(wrapper.text()).toContain("Total: Unavailable");
    useControllerStore().connected = false; await flushPromises(); expect(wrapper.find("table").exists()).toBe(false);
    wrapper.unmount();
  });
  it("reloads only committed DHCP interfaces without changing the shared draft", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    store.transactions.data = {}; store.transactions.stale = false;
    const draft = config(); draft.routes[0]!.metric = 42; store.stage(draft);
    const before = JSON.stringify(store.draft), refresh = vi.spyOn(store, "refreshRuntime").mockResolvedValue();
    let finish!: (value: { interface: string; status: "retrying" }) => void;
    const retry = vi.spyOn(api, "retryDHCP").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const wrapper = mount(DHCPRetryButton, { props: { name: "lab0" }, global: { stubs } });
    await wrapper.get("button").trigger("click"); await wrapper.get("button").trigger("click");
    await flushPromises();
    expect(retry).toHaveBeenCalledTimes(1); expect(retry).toHaveBeenCalledWith("lab0");
    expect(wrapper.get("button").attributes("disabled")).toBeDefined();
    finish({ interface: "lab0", status: "retrying" }); await flushPromises();
    expect(wrapper.text()).toContain("awaiting a lease update"); expect(refresh).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(store.draft)).toBe(before);
    store.state.data = { ...store.state.data!, desired: { ...store.state.data!.desired, interfaces: store.state.data!.desired.interfaces.map(link => ({ ...link, up: false })) } }; await flushPromises();
    expect(wrapper.get("button").attributes("disabled")).toBeDefined();
    store.state.data = { ...store.state.data!, desired: { ...store.state.data!.desired, dhcp_clients: {} } }; await flushPromises();
    expect(wrapper.find("button").exists()).toBe(false); wrapper.unmount();
  });
  it("keeps DHCP retry errors inline and does not retry the action automatically", async () => {
    const store = useControllerStore();
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    store.transactions.data = {}; store.transactions.stale = false;
    vi.spyOn(store, "refreshRuntime").mockResolvedValue();
    const retry = vi.spyOn(api, "retryDHCP").mockRejectedValue(new Error("HTTP 503: simulator unsupported"));
    const wrapper = mount(DHCPRetryButton, { props: { name: "lab0" }, global: { stubs } });
    await wrapper.get("button").trigger("click"); await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain("HTTP 503"); expect(retry).toHaveBeenCalledOnce();
    expect(store.draft).toBeNull(); wrapper.unmount();
  });
  it("edits physical settings with compact dropdowns and preserves hidden settings", async () => {
    const store = useControllerStore(), base = { ...config().interfaces[0]!, kind: "ethernet" as const, metadata: { display_name: "", description: "Saved interface notes" } };
    store.state.data!.desired.interfaces = [base];
    store.state.data!.desired.dns = { lab0: { servers: ["192.0.2.53"], domains: [] } };
    const wrapper = await render(InterfacesView, "/interfaces");
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("DHCP");
    expect(wrapper.findComponent(DHCPRetryButton).exists()).toBe(false);
    expect(wrapper.find('a[href="/interfaces/lab0"]').exists()).toBe(false);
    await wrapper.find("tbody tr").trigger("click");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Changing a management NIC");
    const editor = wrapper.getComponent(PhysicalInterfaceEditor);
    expect(editor.findComponent(DHCPRetryButton).exists()).toBe(false);
    expect(editor.findAll("td")).toHaveLength(wrapper.findAll("th").length);
    expect(editor.findAllComponents(FieldInput).map(field => field.props("field").key)).toEqual(["display_name", "mtu", "addresses", "ipv6_addresses"]);
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(editor.find("td[colspan]").exists()).toBe(false);
    expect(editor.findAll("select")).toHaveLength(3);
    const headers = wrapper.findAll("th").map(header => header.text());
    for (const [heading, key] of [["Name", "display_name"], ["MTU", "mtu"], ["IPv4", "addresses"], ["IPv6", "ipv6_addresses"]]) {
      expect(editor.findAll("td")[headers.indexOf(heading!)]!.getComponent(FieldInput).props("field").key).toBe(key);
    }
    expect(wrapper.text()).not.toContain("Saved interface notes");
    expect(editor.findAllComponents(FieldInput).every(field => field.props("field").kind !== "lines")).toBe(true);
    await editor.get('select[aria-label="Role"]').setValue("wan");
    const admin = editor.get('select[aria-label="Admin state"]');
    expect((admin.element as HTMLSelectElement).value).toBe("true");
    await admin.setValue("false");
    editor.findAllComponents(FieldInput).find(field => field.props("field").key === "display_name")!.vm.$emit("update:modelValue", "Office uplink");
    editor.vm.$emit("change", "mtu", 1450);
    editor.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!.vm.$emit("update:modelValue", "10.10.0.1/24");
    await flushPromises(); await editor.get("form").trigger("submit");
    expect(store.draft?.interfaces[0]).toEqual({ ...base, role: "wan", up: false, metadata: { display_name: "Office uplink", description: "Saved interface notes" }, mtu: 1450, addresses: ["10.10.0.1/24", "2001:db8::10/64"] });
    expect(wrapper.find("tbody").text()).toContain("1450");
    expect(store.state.data!.desired.interfaces[0]!.up).toBe(true);
    expect(store.draft?.dns).toEqual(store.state.data!.desired.dns);
    expect(wrapper.findComponent(PhysicalInterfaceEditor).exists()).toBe(false);
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Changes");
    expect(wrapper.find("tbody").text()).not.toContain("Unsaved");
    expect(wrapper.find("tbody tr").findAll("td")).toHaveLength(9);
  });
  it("switches inline IPv4 to DHCP without removing IPv6 or existing client options", async () => {
    const store = useControllerStore(); store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    const wrapper = await render(InterfacesView, "/interfaces");
    await wrapper.find("tbody tr").trigger("click");
    const editor = wrapper.getComponent(PhysicalInterfaceEditor);
    await editor.get('select[aria-label="IPv4 configuration"]').setValue("dhcp");
    const address = editor.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!;
    expect(address.props("modelValue")).toBe("DHCP");
    expect(address.props("field").disabled).toBe(true);
    await flushPromises(); await editor.get("form").trigger("submit");
    expect(store.draft?.interfaces[0]!.addresses).toEqual(["2001:db8::10/64"]);
    expect(store.draft?.dhcp_clients?.lab0).toMatchObject({ route_metric: 0, use_domains: "no" });
    expect(store.draft?.interfaces[0]!.role).toBe("lan");
    expect(wrapper.find("tbody").text()).toContain("DHCP");
  });
  it("places DHCP default-route control after Mode and stages false without a live write", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage"), retry = vi.spyOn(api, "retryDHCP");
    const confirm = vi.spyOn(window, "confirm");
    store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    const wrapper = await render(InterfacesView, "/interfaces");
    try {
      const headers = wrapper.findAll("th").map(header => header.text());
      expect(headers.slice(headers.indexOf("Mode"), headers.indexOf("IPv4") + 1)).toEqual(["Mode", "DHCP default route", "IPv4"]);
      await wrapper.find("tbody tr").trigger("click");
      const editor = wrapper.getComponent(PhysicalInterfaceEditor);
      expect(editor.find('[aria-label="Accept DHCP default route"]').exists()).toBe(false);
      await editor.get('select[aria-label="IPv4 configuration"]').setValue("dhcp");
      const checkbox = editor.get<HTMLInputElement>('[aria-label="Accept DHCP default route"]');
      expect(checkbox.element.checked).toBe(true);
      expect(editor.findAll("td")[headers.indexOf("DHCP default route")]!.find("input").exists()).toBe(true);
      await checkbox.setValue(false);
      expect(store.draft).toBeNull();
      await editor.get("form").trigger("submit");
      expect(store.draft?.dhcp_clients?.lab0?.use_default_route).toBe(false);
      expect(store.draft?.interfaces[0]!.addresses).toEqual(["2001:db8::10/64"]);
      await wrapper.find("tbody tr").trigger("click");
      const reopened = wrapper.getComponent(PhysicalInterfaceEditor);
      expect(reopened.get<HTMLInputElement>('[aria-label="Accept DHCP default route"]').element.checked).toBe(false);
      reopened.vm.$emit("change", "mtu", 1450); await flushPromises();
      await reopened.get("form").trigger("submit");
      expect(store.draft?.dhcp_clients?.lab0?.use_default_route).toBe(false);
      expect(submit).not.toHaveBeenCalled(); expect(retry).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it.each([true, false])("preserves other VLAN DHCP options when staging default-route acceptance %s", async accepted => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces[0]!.kind = "ethernet";
    desired.interfaces.push({
      ...desired.interfaces[0]!, name: "wan20", kind: "vlan", addresses: ["2001:db8:20::1/64"], vlan: { parent: "lab0", id: 20 },
    });
    desired.dhcp_clients = { wan20: dhcpClientSchema.parse({ use_default_route: !accepted, route_metric: 100, hostname: "router" }) };
    const wrapper = await render(VLANsView, "/vlans");
    try {
      await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
      const checkbox = wrapper.get<HTMLInputElement>('[aria-label="Accept DHCP default route"]');
      expect(checkbox.element.checked).toBe(!accepted);
      await checkbox.setValue(accepted);
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.dhcp_clients?.wan20).toEqual({ ...desired.dhcp_clients.wan20, use_default_route: accepted });
      expect(store.draft?.interfaces[1]!.addresses).toEqual(["2001:db8:20::1/64"]);
    } finally { wrapper.unmount(); }
  });
  it("edits IPv6 in its own cell, validates in place, and cancels without a popup", async () => {
    const store = useControllerStore(); store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    const confirm = vi.spyOn(window, "confirm");
    const wrapper = await render(InterfacesView, "/interfaces");
    await wrapper.find("tbody tr").trigger("click");
    const editor = wrapper.getComponent(PhysicalInterfaceEditor);
    const ipv6 = editor.findAllComponents(FieldInput).find(field => field.props("field").key === "ipv6_addresses")!;
    ipv6.vm.$emit("update:modelValue", "2001:db8::20/64");
    await flushPromises(); await editor.get("form").trigger("submit");
    expect(store.draft?.interfaces[0]!.addresses).toEqual(["192.0.2.10/24", "2001:db8::20/64"]);
    await wrapper.find("tbody tr").trigger("click");
    const invalid = wrapper.getComponent(PhysicalInterfaceEditor);
    invalid.vm.$emit("change", "mtu", 1);
    await flushPromises(); await invalid.get("form").trigger("submit");
    expect(wrapper.get('[role="alert"]').text()).not.toBe("");
    expect(store.draft?.interfaces[0]!.mtu).toBe(1500);
    await invalid.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
    expect(confirm).not.toHaveBeenCalled();
    expect(wrapper.findComponent(PhysicalInterfaceEditor).exists()).toBe(false);
    expect(store.editorDirty).toBe(false);
    wrapper.unmount();
  });
  it("excludes managed and unmanaged VLANs and dummy links from Physical interfaces", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!;
    store.state.data!.desired.interfaces.push(
      { ...base, name: "eth0", kind: "ethernet" },
      { ...base, name: "vlan30", kind: "vlan", vlan: { parent: "eth0", id: 30 } },
      { ...base, name: "wg0", kind: "wireguard", wireguard: { key_ref: "key", listen_port: 51820, peers: [] } },
    );
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([
      ...store.state.data!.desired.interfaces.map((link, index) => ({ name: link.name, kind: link.name === "vlan30" ? "unknown" : link.kind, index, mac: null, mtu: link.mtu, up: link.up, addresses: link.addresses, ownership: "managed" as const, role: null, addressing_type: null })),
      { name: "unmanaged20", kind: "vlan", index: 20, mac: null, mtu: 1500, up: true, addresses: [], ownership: "unmanaged", role: null, addressing_type: null },
    ]);
    const wrapper = await render(InterfacesView, "/interfaces");
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.find("tbody").text()).toContain("ETH0");
    for (const name of ["LAB0", "VLAN30", "WG0", "UNMANAGED20"]) expect(wrapper.find("tbody").text()).not.toContain(name);
    expect(wrapper.findAll("button").some(button => button.text() === "Add interface")).toBe(false);
    expect(wrapper.find('button[aria-label="Edit / stage"]').exists()).toBe(true);
  });
  it("stages VLAN DHCP/static mode without copying runtime leases or losing IPv6, identity or client options", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push({
      ...desired.interfaces[0]!, name: "vlan30", kind: "vlan", addresses: ["10.30.0.1/24", "2001:db8:30::1/64"],
      vlan: { parent: "lab0", id: 30 },
    });
    const wrapper = await render(VLANsView, "/vlans");
    const edit = async () => { await wrapper.get('button[aria-label="Edit / stage"]').trigger("click"); };
    const save = async () => { await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click"); await flushPromises(); };
    await edit();
    await wrapper.get('select[aria-label="IPv4 configuration"]').setValue("dhcp");
    await save();
    const client = dhcpClientSchema.parse({ use_default_route: true });
    expect(store.draft!.dhcp_clients?.vlan30).toEqual(client);
    expect(store.draft!.interfaces[1]).toMatchObject({ addresses: ["2001:db8:30::1/64"], vlan: { parent: "lab0", id: 30 } });
    expect(desired.interfaces[1]!.addresses).toEqual(["10.30.0.1/24", "2001:db8:30::1/64"]);
    expect(wrapper.find("tbody").text()).toContain("DHCP");
    const committed = cloneConfig(store.draft!);
    committed.dhcp_clients!.vlan30 = { ...client, hostname: "tagged-wan", route_metric: 123 };
    store.discardDraft(); store.state.data = { ...store.state.data!, desired: committed };
    store.runtime.data = { ...runtime(), dhcp_clients: { leases: { vlan30: {
      client: committed.dhcp_clients!.vlan30!, address: "10.30.0.99/24", server: "10.30.0.254",
      acquired_at: Date.now() / 1000, lifetime: 3600, renewal: 1800, rebinding: 3000,
      routes: [], dns: ["192.0.2.53"], domain: "", mtu: null,
    } }, errors: { vlan30: "DHCP renewal failed" } } };
    await flushPromises();
    expect(wrapper.find("tbody").text()).toContain("10.30.0.99/24");
    expect(wrapper.get('[role="alert"]').text()).toContain("DHCP renewal failed");
    expect(wrapper.find('button[aria-label="Reload DHCP vlan30"]').exists()).toBe(true);
    await edit();
    const address = wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!;
    expect(address.props("field").disabled).toBe(true);
    expect(address.props("modelValue")).toBe("10.30.0.99/24");
    await save();
    expect(store.draft!.dhcp_clients!.vlan30).toEqual(committed.dhcp_clients!.vlan30);
    expect(store.draft!.interfaces[1]!.addresses).toEqual(["2001:db8:30::1/64"]);
    await edit();
    await wrapper.get('select[aria-label="IPv4 configuration"]').setValue("static");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!.vm.$emit("update:modelValue", "10.30.0.2/24");
    await flushPromises(); await save();
    expect(store.draft!.dhcp_clients?.vlan30).toBeUndefined();
    expect(store.draft!.interfaces[1]!.addresses).toEqual(["10.30.0.2/24", "2001:db8:30::1/64"]);
    wrapper.unmount();
  });
  it.each(["lan", "wan", "unassigned"] as const)("creates VLANs inheriting parent role %s without altering other interfaces", async role => {
    const store = useControllerStore(), before = config(), submit = vi.spyOn(api, "submitPackage");
    before.interfaces[0] = { ...before.interfaces[0]!, name: "eth0", kind: "ethernet", role };
    store.state.data!.desired.interfaces = before.interfaces;
    const wrapper = await render(VLANsView, "/vlans");
    expect(wrapper.text()).not.toContain("lab0");
    await wrapper.findAll("button").find(button => button.text() === "Add VLAN")!.trigger("click");
    const fields = wrapper.findAllComponents(FieldInput);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.find('tbody tr[aria-label="VLAN editor"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("No configured resources.");
    expect(fields.map(field => field.props("field").key)).toEqual(["name", "id", "mtu", "parent", "addresses"]);
    fields.find(field => field.props("field").key === "name")!.vm.$emit("update:modelValue", "vlan30");
    fields.find(field => field.props("field").key === "id")!.vm.$emit("update:modelValue", 30);
    await flushPromises();
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "parent")!.vm.$emit("update:modelValue", "eth0");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.interfaces).toHaveLength(2);
    expect(store.draft?.interfaces[0]).toEqual(before.interfaces[0]);
    expect(store.draft?.interfaces[1]).toMatchObject({ name: "vlan30", kind: "vlan", role, mtu: 1500, up: true, addresses: [], vlan: { parent: "eth0", id: 30 } });
    expect(store.draft?.routes).toEqual(before.routes);
    expect(wrapper.findAll("th").map(header => header.text())).toEqual(["Name", "VLAN ID", "Admin state", "MTU", "Parent", "IPv4", "Actions"]);
    expect(wrapper.findAll("tbody td").map(cellValue)).toContain("30");
    expect(wrapper.find('a[href="/vlans/vlan30"]').exists()).toBe(false);
    const nameCell = wrapper.get("tbody tr td");
    expect(cellValue(nameCell)).toBe(`VLAN30${displayResourceValue(role, "role")}`);
    expect(nameCell.get(".vlan-role").text()).toBe(displayResourceValue(role, "role"));
    expect(nameCell.get(".vlan-role").classes()).toContain("text-caption");
    expect(nameCell.get(".vlan-role").classes()).toContain("text-medium-emphasis");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!.vm.$emit("update:modelValue", "10.30.0.1/24");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.interfaces[1]!.addresses).toEqual(["10.30.0.1/24"]);
    expect(wrapper.find("tbody").text()).toContain("10.30.0.1/24");
    expect(submit).not.toHaveBeenCalled();
  });
  it("shows VLAN admin state as colored chips and aligns its inline editor", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!;
    store.state.data!.desired.interfaces.push(
      { ...base, name: "vlan30", kind: "vlan", up: true, vlan: { parent: "lab0", id: 30 } },
      { ...base, name: "vlan40", kind: "vlan", up: false, vlan: { parent: "lab0", id: 40 } },
    );
    const wrapper = await render(VLANsView, "/vlans");
    try {
      const headers = wrapper.findAll("th").map(header => header.text());
      const adminIndex = headers.indexOf("Admin state");
      expect(adminIndex).toBe(2);
      const rows = wrapper.findAll("tbody tr");
      expect(rows[0]!.findAll("td")[adminIndex]!.get(".status-chip").text()).toBe("Up");
      expect(rows[0]!.findAll("td")[adminIndex]!.get(".status-chip").attributes("data-color")).toBe("success");
      expect(rows[1]!.findAll("td")[adminIndex]!.get(".status-chip").text()).toBe("Down");
      expect(rows[1]!.findAll("td")[adminIndex]!.get(".status-chip").attributes("data-color")).toBe("error");
      await rows[0]!.get('button[aria-label="Edit / stage"]').trigger("click");
      const editor = wrapper.get('[aria-label="VLAN editor"]');
      expect(editor.findAll("td")).toHaveLength(headers.length);
      const admin = editor.findAll("td")[adminIndex]!.get('input[type="checkbox"]');
      expect((admin.element as HTMLInputElement).checked).toBe(true);
      await admin.setValue(false);
      await editor.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.interfaces.find(link => link.name === "vlan30")?.up).toBe(false);
      const chip = wrapper.findAll("tbody tr")[0]!.findAll("td")[adminIndex]!.get(".status-chip");
      expect(chip.text()).toBe("Down");
      expect(chip.attributes("data-color")).toBe("error");
    } finally { wrapper.unmount(); }
  });
  it("offers only physical Ethernet interfaces as VLAN parents", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!;
    store.draft = config();
    store.draft!.interfaces.push(
      { ...base, name: "eth0", kind: "ethernet" },
      { ...base, name: "vlan30", kind: "vlan", vlan: { parent: "eth0", id: 30 } },
      { ...base, name: "wg0", kind: "wireguard", wireguard: { key_ref: "key", listen_port: 51820, peers: [] } },
    );
    store.runtime.data!.parent_interfaces = [
      { name: "eth0", kind: "ethernet", available: true },
      { name: "eth1", kind: "ethernet", available: true },
      { name: "eth2", kind: "ethernet", available: false },
      { name: "lo", kind: "loopback", available: true },
      { name: "veth0", kind: "veth", available: true },
      { name: "runtime-vlan", kind: "vlan", available: true },
      { name: "unknown0", available: true },
      { name: "lab0", kind: "ethernet", available: true },
    ];
    const wrapper = await render(VLANsView, "/vlans");
    await wrapper.findAll("button").find(button => button.text() === "Add VLAN")!.trigger("click");
    const parent = wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "parent")!;
    expect(parent.props("field").choices).toEqual([
      { title: "ETH0", value: "eth0" },
      { title: "ETH1", value: "eth1" },
    ]);
    expect(parent.findAll("option").map(option => option.attributes("value"))).toEqual(["", "eth0", "eth1"]);
    wrapper.unmount();
  });
  it("keeps the global repair action only on service maintenance", async () => {
    for (const page of [DHCPRelayView, NTPView, SyslogView, VnStatView, SoftflowdView, GatewayMonitorsView]) {
      const wrapper = await render(page, "/services/test");
      expect(wrapper.findComponent(ServiceRepair).exists()).toBe(false);
      wrapper.unmount();
    }
    const wrapper = await render(ServiceMaintenanceView, "/services/maintenance");
    expect(wrapper.findAllComponents(ServiceRepair)).toHaveLength(1);
    expect(wrapper.text()).toContain("Reconcile all managed services");
  });
  it("edits VLAN behavior at its original shared-config index and retains immutable identity", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!;
    const metadata = { display_name: "Guest network", description: "Saved VLAN notes" };
    store.state.data!.desired.interfaces.push({ ...base, name: "vlan30", kind: "vlan", role: "unassigned", addresses: ["2001:db8:30::1/64"], vlan: { parent: "lab0", id: 30 }, metadata });
    store.draft = { ...store.state.data!.desired, interfaces: [{ ...base, role: "wan" }, store.state.data!.desired.interfaces[1]!] };
    const wrapper = await render(VLANsView, "/vlans");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    const fields = wrapper.findAllComponents(FieldInput);
    expect(fields.map(field => field.props("field").key)).toEqual(["name", "id", "mtu", "parent", "addresses"]);
    expect(fields.filter(field => ["id", "parent"].includes(field.props("field").key)).every(field => field.props("field").disabled)).toBe(true);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.text()).not.toContain("Saved VLAN notes");
    fields.find(field => field.props("field").key === "mtu")!.vm.$emit("update:modelValue", 1450);
    fields.find(field => field.props("field").key === "addresses")!.vm.$emit("update:modelValue", "10.30.0.1/24, 10.30.0.2/24");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.interfaces[0]).toEqual({ ...base, role: "wan" });
    expect(store.draft?.interfaces[1]).toEqual({ ...store.state.data!.desired.interfaces[1], role: "wan", mtu: 1450, addresses: ["10.30.0.1/24", "10.30.0.2/24", "2001:db8:30::1/64"] });
  });
  it("keeps VLAN IPv4 validation inline without changing saved settings", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!;
    store.state.data!.desired.interfaces.push({ ...base, name: "vlan30", kind: "vlan", addresses: ["2001:db8:30::1/64"], vlan: { parent: "lab0", id: 30 } });
    const wrapper = await render(VLANsView, "/vlans");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    const address = wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!;
    expect(address.props("field").disabled).toBeFalsy();
    address.vm.$emit("update:modelValue", "invalid");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.get('[role="alert"]').text()).not.toBe("");
    expect(store.draft).toBeNull();
    address.vm.$emit("update:modelValue", "2001:db8::1/64");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(wrapper.get('[role="alert"]').text()).toContain("Enter IPv4");
    address.vm.$emit("update:modelValue", "10.30.0.1/24");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.dhcp_clients?.vlan30).toBeUndefined();
    expect(store.draft?.interfaces[1]!.addresses).toEqual(["10.30.0.1/24", "2001:db8:30::1/64"]);
    expect(store.state.data!.desired.interfaces[1]!.addresses).toEqual(["2001:db8:30::1/64"]);
    wrapper.unmount();
  });
  it("warns about VLAN deletion dependencies without silently removing them", async () => {
    const store = useControllerStore(), base = config().interfaces[0]!, submit = vi.spyOn(api, "submitPackage");
    store.state.data!.desired.interfaces.push(
      { ...base, name: "vlan30", kind: "vlan", addresses: [], vlan: { parent: "lab0", id: 30 } },
      { ...base, name: "vlan40", kind: "vlan", addresses: [], vlan: { parent: "vlan30", id: 40 } },
    );
    store.state.data!.desired.routes.push({ enabled: true, destination: "10.30.0.0/24", interface: "vlan30", table: 10000, metric: 1 });
    store.state.data!.desired.dns = { vlan30: { servers: ["192.0.2.53"], domains: [] } };
    const wrapper = await render(VLANsView, "/vlans");
    await wrapper.findAll("tbody tr").find(row => row.text().includes("VLAN30"))!.get('button[aria-label="Delete"]').trigger("click");
    expect(wrapper.text()).toContain("Child VLAN vlan40");
    expect(wrapper.text()).toContain("Route 10.30.0.0/24");
    await wrapper.findAll("button").find(button => button.text() === "Stage deletion")!.trigger("click");
    expect(store.draft?.interfaces.map(link => link.name)).toEqual(["lab0", "vlan40"]);
    expect(store.draft?.routes).toEqual(store.state.data!.desired.routes);
    expect(store.draft?.dns?.vlan30).toBeUndefined();
    expect(store.validation.length).toBeGreaterThan(0);
    expect(store.state.data!.desired.interfaces).toHaveLength(3);
    expect(submit).not.toHaveBeenCalled();
  });
  it("protects unstaged inline VLAN input when adding again or cancelling", async () => {
    const wrapper = await render(VLANsView, "/vlans");
    const add = wrapper.findAll("button").find(button => button.text() === "Add VLAN")!;
    await add.trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "name")!.vm.$emit("update:modelValue", "vlan30");
    await flushPromises();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      await add.trigger("click");
      expect(confirm).toHaveBeenCalledOnce();
      expect(wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "name")!.props("modelValue")).toBe("vlan30");
      confirm.mockReturnValue(true);
      await wrapper.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
      expect(wrapper.find('[aria-label="VLAN editor"]').exists()).toBe(false);
      expect(useControllerStore().draft).toBeNull();
      expect(useControllerStore().editorDirty).toBe(false);
    } finally { confirm.mockRestore(); wrapper.unmount(); }
  });
  it("keeps WireGuard protocol settings on WireGuard while Interfaces preserves them", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces.push({ name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: ["10.0.0.1/24"], dhcp_relay: { enabled: false, servers: [] }, wireguard: { key_ref: "tunnel-key", listen_port: 51820, peers: [] } });
    const wrapper = await render(InterfaceDetailView, "/interfaces/wg0", { name: "wg0" });
    expect(wrapper.get('button[aria-label="Edit tunnel interface wg0"]').attributes("to")).toBe("/tunnels");
    await wrapper.findAll("tbody tr").find(row => row.text().includes("WG0"))!.get('button[aria-label="Edit / stage"]').trigger("click");
    const fields = wrapper.findAllComponents(FieldInput);
    expect(fields.some(field => field.props("field").key === "wireguard")).toBe(false);
    expect(fields.some(field => field.props("field").key === "dhcp_relay")).toBe(false);
    fields.find(field => field.props("field").key === "mtu")!.vm.$emit("update:modelValue", 1450);
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.interfaces.find(link => link.kind === "wireguard")).toMatchObject({ mtu: 1450, wireguard: { key_ref: "tunnel-key", listen_port: 51820, peers: [] } });
  });
  it("adds, edits and deletes a peer with synchronized routes without touching other tunnel settings", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    const tunnel = { name: "wg0", kind: "wireguard" as const, role: "wan" as const, mtu: 1420, up: true, addresses: ["10.0.0.1/24"], dhcp_relay: { enabled: false, servers: [] }, wireguard: { key_ref: "tunnel-key", listen_port: 51820, peers: [] } };
    store.state.data!.desired.interfaces.push(tunnel);
    store.state.data!.desired.dns = { wg0: { servers: ["192.0.2.53"], domains: [] } };
    const wrapper = await render(WireGuardView, "/wireguard");
    expect(wrapper.findAll("th").map(header => header.text())).toContain("Public key");
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Listen port");
    await wrapper.findAll("button").find(button => button.text() === "Add peer")!.trigger("click");
    const field = (label: string) => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("label") === label)!;
    const key = btoa("\x01".repeat(32));
    field("Public key").vm.$emit("update:modelValue", key);
    field("Allowed networks (comma separated)").vm.$emit("update:modelValue", "10.20.0.0/24, 10.30.0.0/24");
    await flushPromises(); await wrapper.get("form").trigger("submit");
    const staged = store.draft?.interfaces.find(link => link.name === "wg0");
    expect(staged).toEqual({ ...tunnel, wireguard: { ...tunnel.wireguard, peers: [{ public_key: key, allowed_ips: ["10.20.0.0/24", "10.30.0.0/24"], persistent_keepalive_seconds: 0, enabled: true }] } });
    expect(store.draft?.routes.slice(1)).toEqual(["10.20.0.0/24", "10.30.0.0/24"].map(destination => expect.objectContaining({
      destination, interface: "wg0", table: 254, metric: 1, enabled: true,
    })));
    expect(store.draft?.dns).toEqual(store.state.data!.desired.dns);
    expect(store.editorDirty).toBe(false); expect(submit).not.toHaveBeenCalled();
    await wrapper.get('button[aria-label^="Edit peer"]').trigger("click");
    field("Allowed networks (comma separated)").vm.$emit("update:modelValue", "10.40.0.0/24");
    await flushPromises(); await wrapper.get("form").trigger("submit");
    expect(store.draft?.routes.slice(1)).toEqual([expect.objectContaining({ destination: "10.40.0.0/24", interface: "wg0" })]);
    await wrapper.get('button[aria-label^="Delete peer"]').trigger("click");
    expect(store.draft?.routes).toEqual(store.state.data!.desired.routes);
    expect(submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("stages DNS peer endpoints without resolution or replacing the configured name", async () => {
    const store = useControllerStore(), lookup = vi.spyOn(api, "lookupDNS"), submit = vi.spyOn(api, "submitPackage");
    const dns = wireguardDns();
    store.state.data!.desired.interfaces.push({
      name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [],
      dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        public_key: dns.peers[0]!.public_key, endpoint: "192.0.2.1:51820",
        allowed_ips: ["10.0.0.0/24"], persistent_keepalive_seconds: 25,
      }] },
    });
    const wrapper = await render(WireGuardView, "/wireguard");
    await wrapper.get('button[aria-label^="Edit peer"]').trigger("click");
    const endpoint = wrapper.findAllComponents({ name: "VTextField" }).find(field => field.attributes("label") === "Endpoint (optional, hostname or IP:port)")!;
    endpoint.vm.$emit("update:modelValue", "VPN.example.test:51820");
    await flushPromises(); await wrapper.get("form").trigger("submit");
    expect(store.draft).toBeNull();
    expect(wrapper.text()).toContain("lowercase ASCII DNS");
    endpoint.vm.$emit("update:modelValue", "vpn.example.test:51820");
    await flushPromises(); await wrapper.get("form").trigger("submit");
    expect(store.draft?.interfaces.find(link => link.name === "wg0")).toMatchObject({
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        endpoint: "vpn.example.test:51820", allowed_ips: ["10.0.0.0/24"], persistent_keepalive_seconds: 25,
      }] },
    });
    expect(lookup).not.toHaveBeenCalled(); expect(submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("keeps configured, selected and actual DNS endpoints distinct and reports failure, recovery and stale data", async () => {
    const store = useControllerStore(), dns = wireguardDns(), peer = dns.peers[0]!;
    dns.error = "DNS worker stopped"; peer.error = "Resolver timed out";
    store.state.data!.desired.interfaces.push({
      name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [],
      dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        public_key: peer.public_key, endpoint: peer.endpoint, allowed_ips: ["10.0.0.0/24"], persistent_keepalive_seconds: 25,
      }] },
    });
    const desired = cloneConfig(store.state.data!.desired);
    store.state.data = { ...store.state.data!, runtime: { wireguard_dns: {
      ...dns, peers: [{ ...peer, interface: "other", resolved_endpoint: "203.0.113.99:51820" },
        { ...peer, endpoint: "old.example.test:51820", resolved_endpoint: "203.0.113.98:51820" }, peer],
    } } };
    store.state.stale = false;
    store.runtime.data = { ...runtime(), wireguard: [{ interface: "wg0", public_key: null, listen_port: 51820, peers: [{
      public_key: peer.public_key, endpoint: "198.51.100.40:51820", rx_bytes: "10", tx_bytes: "20", last_handshake_unix_seconds: 0,
    }] }] };
    const wrapper = await render(WireGuardView, "/wireguard");
    expect(wrapper.text()).toContain("DNS refresh: DNS worker stopped");
    expect(wrapper.text()).toContain("DNS: Resolver timed out");
    expect(wrapper.text()).toContain("NEVER");
    await wrapper.get('button[aria-label^="Details for wg0"]').trigger("click");
    const details = wrapper.get(".peer-details");
    expect(wrapper.get("tbody tr").text()).toContain("vpn.example.test:51820");
    expect(details.text()).toContain("DNS selection192.0.2.20:51820");
    expect(details.text()).toContain("Actual endpoint198.51.100.40:51820");
    expect(details.text()).toContain("DNS last success (UTC)2026-10-30 19:53:27");
    expect(details.text()).not.toContain("203.0.113.99");
    expect(details.text()).not.toContain("203.0.113.98");
    expect(details.text()).not.toMatch(/\.987|T19:/);
    store.state.data = { ...store.state.data!, runtime: { wireguard_dns: {
      ...dns, error: null, peers: [{ ...peer, error: null, resolved_endpoint: "192.0.2.21:51820" }],
    } } };
    await flushPromises();
    expect(wrapper.text()).not.toContain("Resolver timed out");
    expect(wrapper.text()).not.toContain("DNS worker stopped");
    expect(details.text()).toContain("192.0.2.21:51820");
    store.state.stale = true; await flushPromises();
    expect(details.text()).toContain("DNS data stale");
    store.state.error = "State read failed"; await flushPromises();
    expect(details.text()).toContain("DNS data unavailable: State read failed");
    store.state.data = { ...store.state.data!, runtime: undefined }; await flushPromises();
    expect(details.text()).toContain("DNS selectionUnavailable");
    expect(details.text()).toContain("DNS last success (UTC)Unavailable");
    expect(store.draft).toBeNull(); expect(cloneConfig(store.state.data!.desired)).toEqual(desired);
    wrapper.unmount();
  });
  it("shows Never for an unsuccessful DNS selection and hides DNS measurements when disabling the peer", async () => {
    const store = useControllerStore(), dns = wireguardDns(), peer = dns.peers[0]!;
    peer.last_success_unix_ms = 0; peer.error = "Lookup failed";
    store.state.data!.desired.interfaces.push({
      name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [],
      dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        public_key: peer.public_key, endpoint: peer.endpoint, allowed_ips: [], persistent_keepalive_seconds: 25,
      }] },
    });
    store.state.data = { ...store.state.data!, runtime: { wireguard_dns: dns } };
    const wrapper = await render(WireGuardView, "/wireguard");
    await wrapper.get('button[aria-label^="Details for wg0"]').trigger("click");
    expect(wrapper.get(".peer-details").text()).toContain("DNS last success (UTC)Never");
    expect(wrapper.text()).not.toContain("1970-01-01");
    expect(wrapper.text()).toContain("DNS: Lookup failed");
    await wrapper.get('input[type="checkbox"]').setValue(false);
    await flushPromises();
    expect(wrapper.text()).not.toContain("DNS last success");
    expect(wrapper.text()).not.toContain("DNS: Lookup failed");
    expect(store.draft?.interfaces.find(link => link.name === "wg0")).toMatchObject({ wireguard: { peers: [{ enabled: false, endpoint: peer.endpoint }] } });
    wrapper.unmount();
  });
  it("deletes a tunnel with only generated routes and removes those routes in the same draft", async () => {
    const store = useControllerStore(), candidate = cloneConfig(store.state.data!.desired);
    candidate.interfaces.push({
      ...candidate.interfaces[0]!, name: "wg0", kind: "wireguard",
      wireguard: { key_ref: "key", listen_port: 51820, peers: [
        { public_key: btoa("\x01".repeat(32)), allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 0 },
      ] },
    });
    store.stage(candidate);
    expect(store.draft?.routes).toHaveLength(2);
    const wrapper = await render(TunnelsView, "/tunnels");
    await wrapper.get('button[aria-label="Delete wg0"]').trigger("click");
    expect(store.draft?.interfaces.some(link => link.name === "wg0")).toBe(false);
    expect(store.draft?.routes).toEqual(store.state.data!.desired.routes);
    wrapper.unmount();
  });
  it("creates a tunnel interface named tun_wg0 with no peers and keeps peers when editing it", async () => {
    const store = useControllerStore();
    const wrapper = await render(TunnelsView, "/tunnels");
    await wrapper.findAll("button").find(button => button.text() === "Add tunnel")!.trigger("click");
    expect(wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("label") === "Name")!.attributes("modelvalue")).toBe("tun_wg0");
    wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("label") === "Private Key")!.vm.$emit("update:modelValue", "tunnel-key");
    await flushPromises(); await wrapper.get("form").trigger("submit");
    expect(store.draft?.interfaces.find(link => link.name === "tun_wg0")).toMatchObject({ kind: "wireguard", role: "unassigned", mtu: 1420, up: true, wireguard: { key_ref: "tunnel-key", listen_port: 51820, peers: [] } });
    expect(wrapper.text()).toContain("TUN_WG0");
    wrapper.unmount();
  });
  it("toggles WireGuard peers on and off, hides stats for disabled peers and rejects enabling a duplicate allowed network", async () => {
    const store = useControllerStore(), first = btoa("\x01".repeat(32)), spare = btoa("\x02".repeat(32));
    store.state.data!.desired.interfaces.push({ name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [], dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "k", listen_port: 51820, peers: [
        { public_key: first, allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 25 },
        { public_key: spare, allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 25, enabled: false },
      ] } });
    expect(validateConfig(store.state.data!.desired).filter(issue => issue.path.includes("peers"))).toEqual([]);
    store.runtime.data = { ...runtime(), wireguard: [{ interface: "wg0", public_key: "tunnel-public", listen_port: 51820, peers: [
      { public_key: first, endpoint: null, rx_bytes: "5", tx_bytes: "6", last_handshake_unix_seconds: 1792800000 },
      { public_key: spare, endpoint: null, rx_bytes: "7", tx_bytes: "8", last_handshake_unix_seconds: 1792800000 },
    ] }] };
    const wrapper = await render(WireGuardView, "/wireguard");
    const rows = () => wrapper.findAll("tbody tr");
    expect(rows()[1]!.classes()).toContain("peer-disabled"); expect(rows()[1]!.findAll(".status-chip")).toHaveLength(0);
    await rows()[0]!.get('input[type="checkbox"]').setValue(false);
    expect(store.draft?.interfaces.find(link => link.name === "wg0")).toMatchObject({ wireguard: { peers: [{ public_key: first, enabled: false }, { public_key: spare, enabled: false }] } });
    expect(store.draft?.routes[1]).toMatchObject({ destination: "10.20.0.0/24", interface: "wg0", enabled: false });
    await rows()[1]!.get('input[type="checkbox"]').setValue(true);
    expect(store.draft?.interfaces.find(link => link.name === "wg0")).toMatchObject({ wireguard: { peers: [{ enabled: false }, { enabled: true }] } });
    expect(store.draft?.routes[1]).toMatchObject({ destination: "10.20.0.0/24", interface: "wg0", enabled: true });
    await rows()[0]!.get('input[type="checkbox"]').setValue(true); await flushPromises();
    expect(wrapper.text()).toContain("Duplicate allowed network across enabled peers");
    expect(store.draft?.interfaces.find(link => link.name === "wg0")).toMatchObject({ wireguard: { peers: [{ enabled: false }, { enabled: true }] } });
    wrapper.unmount();
  });
  it("colors WireGuard handshakes by keepalive multiples, shows NEVER for epoch and counter changes, and keeps allowed networks in details", async () => {
    const store = useControllerStore(), key = btoa("\x01".repeat(32)), idle = btoa("\x02".repeat(32));
    store.state.data!.desired.interfaces.push({ name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [], dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "k", listen_port: 51820, peers: [
        { public_key: key, allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 25 }, { public_key: idle, allowed_ips: ["10.30.0.0/24"], persistent_keepalive_seconds: 25 },
      ] } });
    const sample = (rx: string) => ({ ...runtime(), wireguard: [{ interface: "wg0", public_key: "tunnel-public", listen_port: 51820, peers: [
      { public_key: key, endpoint: "203.0.113.7:51820", rx_bytes: rx, tx_bytes: "9210", last_handshake_unix_seconds: 1792800000 },
      { public_key: idle, endpoint: null, rx_bytes: "0", tx_bytes: "0", last_handshake_unix_seconds: 0 },
    ] }] });
    store.runtime.data = sample("18432"); store.runtime.lastSuccess = (1792800000 + 60) * 1000;
    const wrapper = await render(WireGuardView, "/wireguard");
    const rows = () => wrapper.findAll("tbody tr");
    expect(wrapper.findAll("th").map(header => header.text())).not.toContain("Allowed networks");
    const chips = (row: number) => rows()[row]!.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")]);
    expect(chips(0)[0]).toEqual(["60 seconds ago", "green"]);
    expect(rows()[0]!.get(".status-chip").attributes("title")).toContain("Green up to 5x, yellow up to 10x, orange up to 15x, red beyond.");
    expect(chips(1)[0]).toEqual(["NEVER", "red"]);
    expect(rows()[0]!.text()).toContain("18.43 KB"); expect(rows()[0]!.text()).toContain("203.0.113.7:51820");
    expect(chips(0)).toHaveLength(1);
    store.runtime.data = sample("19456"); store.runtime.lastSuccess = (1792800000 + 20) * 1000; await flushPromises();
    expect(chips(0)).toEqual([["20 seconds ago", "green"], ["+1.02 KB", "green"], ["+0 B", "default"]]);
    expect(rows()[0]!.text()).not.toContain("10.20.0.0/24");
    await rows()[0]!.get('button[aria-expanded="false"]').trigger("click");
    const details = wrapper.get(".peer-details").text();
    expect(details).toContain("tunnel-public"); expect(details).toContain("51820"); expect(details).toContain("10.20.0.0/24");
    await rows()[0]!.get('button[aria-expanded="true"]').trigger("click");
    for (const [age, color] of [[125, "green"], [126, "yellow"], [250, "yellow"], [251, "orange"], [375, "orange"], [376, "red"]] as const) {
      store.runtime.lastSuccess = (1792800000 + age) * 1000; await flushPromises();
      expect(chips(0)[0]?.[1], `handshake age ${age}s with 25s keepalive`).toBe(color);
      expect(chips(1)[0]).toEqual(["NEVER", "red"]);
    }
    wrapper.unmount();
  });
  it("shows BGP-learned allowed networks read-only, refreshes them, and keeps them out of peer edits", async () => {
    const store = useControllerStore(), candidate = bgpConfig(), key = btoa("\x01".repeat(32)), routes = bgpRoutes();
    candidate.interfaces.push({
      name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [],
      dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        public_key: key, allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 25,
      }] },
    });
    candidate.bgp!.neighbors[0]!.interface = "wg0";
    candidate.bgp!.neighbors[0]!.wireguard_public_key = key;
    routes.routes[0] = { ...routes.routes[0]!, prefix: "198.51.101.0/24", interface: "wg0", installed: true, reason: null };
    const read = vi.spyOn(api, "getBGPRoutes").mockResolvedValue(routes);
    store.state.data = { ...state(), desired: candidate };
    store.state.stale = false;
    const wrapper = await render(WireGuardView, "/wireguard");
    expect(read).toHaveBeenCalledTimes(1);
    await wrapper.get('button[aria-expanded="false"]').trigger("click");
    expect(wrapper.get(".configured-networks").text()).toContain("10.20.0.0/24");
    expect(wrapper.get(".learned-network").text()).toContain("198.51.101.0/24");
    expect(wrapper.get(".learned-network").text()).toContain("BGP learned from remote (read-only)");
    expect(wrapper.get(".learned-network").findAll("input, textarea, button")).toHaveLength(0);
    await wrapper.get('button[aria-label^="Edit peer"]').trigger("click");
    const allowed = wrapper.findAllComponents({ name: "VTextField" })
      .find(field => field.attributes("label") === "Allowed networks (comma separated)")!;
    expect(allowed.attributes("modelvalue")).toBe("10.20.0.0/24");
    await wrapper.get("form").trigger("submit");
    expect(store.draft?.interfaces.find(link => link.kind === "wireguard")).toMatchObject({
      wireguard: { peers: [{ allowed_ips: ["10.20.0.0/24"] }] },
    });
    expect(store.draft?.routes.some(route => route.destination === "198.51.101.0/24")).toBe(false);
    store.draft!.bgp!.neighbors[0]!.wireguard_public_key = "different-key";
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(true);
    store.bgpRoutes.data = { ...routes, routes: [] };
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(false);
    store.bgpRoutes.data = routes;
    store.bgpRoutes.stale = true;
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(false);
    expect(wrapper.get(".peer-details").text()).toContain("BGP-learned networks unavailable");
    store.bgpRoutes.stale = false;
    store.bgpRoutes.error = "Access denied";
    await flushPromises();
    expect(wrapper.get(".peer-details").text()).toContain("Access denied");
    store.bgpRoutes.error = null;
    store.bgpRoutes.lastSuccess = Date.now() - 16000;
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(false);
    store.bgpRoutes.lastSuccess = Date.now();
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(true);
    store.connected = false;
    await flushPromises();
    expect(wrapper.find(".learned-network").exists()).toBe(false);
    wrapper.unmount();
  });
  it("does not flash a learned-network warning before the first BGP read completes", async () => {
    const store = useControllerStore(), candidate = bgpConfig(), key = btoa("\x01".repeat(32));
    candidate.interfaces.push({
      name: "wg0", kind: "wireguard", role: "wan", mtu: 1420, up: true, addresses: [],
      dhcp_relay: { enabled: false, servers: [] },
      wireguard: { key_ref: "key", listen_port: 51820, peers: [{
        public_key: key, allowed_ips: ["10.20.0.0/24"], persistent_keepalive_seconds: 25,
      }] },
    });
    candidate.bgp!.neighbors[0]!.interface = "wg0";
    candidate.bgp!.neighbors[0]!.wireguard_public_key = key;
    store.state.data = { ...state(), desired: candidate };
    store.state.stale = false;
    let finish!: (value: ReturnType<typeof bgpRoutes>) => void;
    vi.spyOn(api, "getBGPRoutes").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const wrapper = await render(WireGuardView, "/wireguard");
    await wrapper.get('button[aria-expanded="false"]').trigger("click");
    expect(wrapper.get(".peer-details").text()).not.toContain("unavailable");
    finish(bgpRoutes());
    await flushPromises();
    wrapper.unmount();
  });
  it("labels host-input interface selection from the shared draft and retains unknown interface names", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.metadata = { display_name: "LAN", description: "Internal network notes" };
    store.state.data!.desired.firewall.input = { policy: "drop", interfaces: [
      { interface: "lab0", rules: [] }, { interface: "missing0", rules: [] },
    ] };
    const wrapper = await render(FirewallInputView, "/firewall/input");
    try {
      expect(wrapper.get("section").attributes("aria-label")).toBe("Firewall destined");
      const select = wrapper.get("select");
      expect(select.findAll("option").map(option => option.text())).toEqual(["Select", "LAB0 (LAN)", "MISSING0"]);
      await select.setValue("missing0");
      store.draft = cloneConfig(store.state.data!.desired);
      store.draft.interfaces[0]!.metadata!.display_name = "Office";
      await flushPromises();
      expect(select.findAll("option")[1]!.text()).toBe("LAB0 (Office)");
      expect((select.element as HTMLSelectElement).value).toBe("missing0");
      expect(store.draft.firewall.input!.interfaces.map(ingress => ingress.interface)).toEqual(["lab0", "missing0"]);
    } finally { wrapper.unmount(); }
  });
  it("stages host-input rules separately while preserving forwarding and other settings", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    store.state.data!.desired.firewall.input = { policy: "drop", interfaces: [{ interface: "lab0", rules: [{ protocol: "udp", destination_ports: [68], action: "accept" }] }] };
    const wrapper = await render(FirewallInputView, "/firewall/input");
    expect(wrapper.get(".rule-section--system").text()).toContain("Est./related");
    expect(wrapper.get(".rule-section--user").text()).toContain("68");
    await wrapper.get('button[aria-label="Edit rule 1"]').trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "protocol")!.vm.$emit("update:modelValue", "tcp");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "ports")!.vm.$emit("update:modelValue", "443, 80");
    await flushPromises();
    await wrapper.get(".rule-editor form").trigger("submit");
    await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "action")!.vm.$emit("update:modelValue", "drop");
    await flushPromises();
    await wrapper.get(".rule-editor form").trigger("submit");
    expect(store.draft?.firewall.input?.interfaces[0]!.rules).toEqual([
      { protocol: "tcp", destination_ports: [443, 80], action: "accept" }, { origin: "manual", import_source: null, action: "drop" },
    ]);
    expect(store.draft?.firewall.rules).toEqual(config().firewall.rules);
    expect(store.draft?.routes).toEqual(config().routes);
    expect(store.editorDirty).toBe(false); expect(submit).not.toHaveBeenCalled();
  });
  it("blocks unmanaged ingress input rules before staging", async () => {
    const store = useControllerStore();
    store.state.data!.desired.firewall.input = { policy: "drop", interfaces: [{ interface: "missing0", rules: [] }] };
    const wrapper = await render(FirewallInputView, "/firewall/input");
    await wrapper.findAll("button").find(button => button.text() === "Add rule")!.trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "action")!.vm.$emit("update:modelValue", "drop");
    await flushPromises();
    await wrapper.get(".rule-editor form").trigger("submit");
    expect(store.draft).toBeNull(); expect(wrapper.text()).toContain("unique managed ingress interface");
    expect(store.editorDirty).toBe(true);
  });
  it("limits input policy settings to filtering and the default without replacing interface rules", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.firewall.input = { policy: "drop", interfaces: [{ interface: "lab0", metadata: { display_name: "LAN", description: "" }, rules: [
      { action: "accept", origin: "import", import_source: "sando", metadata: { display_name: "", description: "Preserved" } },
    ] }] };
    const wrapper = await render(FirewallInputView, "/firewall/input");
    try {
      await wrapper.findAll("button").find(button => button.text() === "Edit input policy")!.trigger("click");
      const fields = wrapper.findAllComponents(FieldInput);
      expect(fields.map(field => field.props("field").key)).toEqual(["policy"]);
      fields[0]!.vm.$emit("update:modelValue", "accept");
      desired.firewall.input!.interfaces[0]!.rules.push({ action: "drop" });
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
      expect(store.draft?.firewall.input).toEqual({ ...desired.firewall.input, policy: "accept" });
      expect(wrapper.find('table[aria-label="Input rules"]').exists()).toBe(true);
      expect(store.editorDirty).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it("warns when removing host-input protection from a package", () => {
    const before = config(), after = config(); before.firewall.input = { policy: "drop", interfaces: [] };
    const wrapper = mount(ConfigDiff, { props: { before, after }, global: { stubs } });
    expect(wrapper.text()).toContain("Removing input filtering removes host protection, including WAN protection");
  });
  it("keeps healthy dataset reads quiet while preserving errors", async () => {
    const store = useControllerStore(); store.state.stale = false; store.state.lastSuccess = Date.now();
    const wrapper = mount(DatasetStatus, { props: { query: store.state, label: "Configuration" }, global: { stubs } });
    expect(wrapper.text()).toBe("");
    store.state.error = "Read failed"; await flushPromises();
    expect(wrapper.text()).toContain("Read failed");
  });
  it("renders nested values as readable labeled fields instead of JSON", () => {
    const wrapper = mount(JsonPanel, { props: { label: "Settings", value: { enabled: false, addresses: ["172.16.10.2/24"], servers: [] } } });
    expect(wrapper.findAll("dt").map(field => field.text())).toEqual(["Enabled", "Addresses", "Servers"]);
    expect(wrapper.findAll("dd").map(field => field.text())).toEqual(["No", "172.16.10.2/24", "None"]);
    expect(wrapper.find("pre").exists()).toBe(false);
  });
  it("explicitly manages a discovered NIC without copying live addresses or writing", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    const link = { name: "eth0", kind: "ethernet", index: 2, mac: "02:00:00:00:00:01", mtu: 1500, up: true, addresses: ["192.0.2.99/24"], ownership: "unmanaged" as const, role: null, addressing_type: null };
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([link, { ...link, name: "lo", kind: "loopback", ownership: "loopback", role: "loopback", addressing_type: "static" }]);
    const wrapper = await render(InterfacesView, "/interfaces");
    await flushPromises();
    expect(wrapper.findAll('button[aria-label="Manage this interface"]')).toHaveLength(1);
    await wrapper.get('button[aria-label="Manage this interface"]').trigger("click");
    const fields = wrapper.findAllComponents(FieldInput);
    expect(fields.find(field => field.props("field").key === "addresses")!.props("modelValue")).toBe("");
    expect(wrapper.getComponent(PhysicalInterfaceEditor).props("form").addresses).toEqual([]);
    expect((wrapper.get('select[aria-label="Role"]').element as HTMLSelectElement).value).toBe("unassigned");
    await wrapper.get('select[aria-label="IPv4 configuration"]').setValue("dhcp");
    await flushPromises();
    await wrapper.getComponent(PhysicalInterfaceEditor).get("form").trigger("submit");
    expect(store.draft?.interfaces.find(item => item.name === "eth0")).toMatchObject({ kind: "ethernet", role: "unassigned", addresses: [] });
    expect(store.draft?.dhcp_clients?.eth0).toMatchObject({ use_domains: "no", route_metric: 0 });
    expect(store.draft?.dns?.eth0).toBeUndefined();
    expect(store.state.data!.desired.interfaces).toHaveLength(1);
    expect(submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("shows physical inventory without lo and never stages discovered DHCP addresses", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0] = { ...config().interfaces[0]!, kind: "ethernet", addresses: [], metadata: { display_name: "Office", description: "" } };
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    const link = { name: "lab0", kind: "ethernet", index: 2, mac: null, mtu: 1500, up: true, addresses: ["192.0.2.99/24", "2001:db8::99/64"], ownership: "managed" as const, role: null, addressing_type: null };
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([
      link,
      { ...link, name: "lo", kind: "loopback", ownership: "loopback", role: "loopback", addressing_type: "static", addresses: ["127.0.0.1/8", "::1/128"] },
      { ...link, name: "spare0", ownership: "unmanaged", up: false, addresses: [] },
      { ...link, name: "br0", kind: "bridge", ownership: "unmanaged", addresses: ["198.51.100.1/24"] },
    ]);
    const wrapper = await render(InterfacesView, "/interfaces");
    expect(wrapper.find("select").exists()).toBe(false);
    expect(wrapper.find('[aria-label="Refresh interfaces"]').exists()).toBe(false);
    const headers = wrapper.findAll("th").map(header => header.text());
    const active = headers.indexOf("IPv4");
    expect(headers).toEqual(["Name", "Role", "Admin state", "MTU", "Mode", "DHCP default route", "IPv4", "IPv6", "Actions"]);
    const displayedRows = wrapper.findAll("tbody tr"); expect(displayedRows).toHaveLength(3);
    expect(displayedRows.map(row => cellValue(row.find("td")).split("Office")[0])).toEqual(["BR0", "LAB0", "SPARE0"]);
    const rows = ["LAB0", "SPARE0", "BR0"].map(name => displayedRows.find(row => cellValue(row.find("td")).startsWith(name))!);
    expect(rows[0]!.text()).toContain("Office"); expect(rows[0]!.text()).toContain("LAB0");
    expect(rows[0]!.findAll("td")[active]!.text()).toContain("192.0.2.99/24");
    expect(rows[0]!.findAll("td")[active]!.text()).not.toContain("2001:db8::99/64");
    expect(rows[0]!.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")])).toEqual([
      ["LAN", "info"], ["Up", "success"], ["DHCP", "primary"],
    ]);
    expect(wrapper.find("tbody").text()).not.toContain("127.0.0.1/8");
    expect(rows[1]!.text()).toContain("Down"); expect(rows[1]!.find('button[aria-label="Manage this interface"]').exists()).toBe(true);
    expect(rows[1]!.findAll(".status-chip").map(chip => [chip.text(), chip.attributes("data-color")])).toEqual([
      ["—", "default"], ["Down", "error"], ["—", "default"],
    ]);
    expect(rows[1]!.findAll("td")[active]!.text()).toContain("None");
    expect(rows[2]!.find("td").attributes("title")).toContain("Bridge"); expect(rows[2]!.find("button").exists()).toBe(false);
    await rows[0]!.trigger("click");
    const editor = wrapper.getComponent(PhysicalInterfaceEditor);
    expect(editor.props("form").addresses).toEqual([]);
    const address = editor.findAllComponents(FieldInput).find(field => field.props("field").key === "addresses")!;
    expect(address.props("modelValue")).toBe("192.0.2.99/24");
    expect(address.props("field").disabled).toBe(true);
    address.vm.$emit("update:modelValue", "198.51.100.2/24");
    await flushPromises();
    expect(editor.props("form").addresses).toEqual([]);
    editor.vm.$emit("change", "display_name", "Updated office"); await flushPromises();
    await editor.get("form").trigger("submit");
    expect(store.draft?.interfaces[0]!.addresses).toEqual([]);
    expect(store.draft?.interfaces[0]!.metadata).toEqual({ display_name: "Updated office", description: "" });
    expect(store.draft?.dhcp_clients?.lab0).toEqual(store.state.data!.desired.dhcp_clients.lab0);
    wrapper.unmount();
  });
  it("shows live addresses instead of configured static addresses and distinguishes interface role chips", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.role = "wan";
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([{
      name: "lab0", kind: "dummy", index: 2, mac: null, mtu: 1500, up: true,
      addresses: ["192.0.2.99/24"], ownership: "managed", role: null, addressing_type: null,
    }]);
    const wrapper = await render(LoopbacksView, "/loopbacks");
    try {
      expect(wrapper.get("tbody").text()).toContain("192.0.2.99/24");
      expect(wrapper.get("tbody").text()).not.toContain("192.0.2.10/24");
      expect(wrapper.get("tbody").text()).not.toContain("2001:db8::10/64");
      expect(wrapper.findAll(".status-chip").find(chip => chip.text() === "WAN")!.attributes("data-color")).toBe("secondary");
      const draft = config(); draft.interfaces[0]!.role = "unassigned"; store.stage(draft);
      await flushPromises();
      expect(wrapper.findAll(".status-chip").find(chip => chip.text() === "Unassigned")!.attributes("data-color")).toBe("default");
      expect(store.draft!.interfaces[0]!.addresses).toEqual(config().interfaces[0]!.addresses);
    } finally { wrapper.unmount(); }
  });
  it("keeps discovered inventory visible without configuration or runtime and retains stale rows", async () => {
    const store = useControllerStore();
    store.state.data = null; store.state.error = "Configuration denied";
    store.runtime.data = null; store.runtime.error = "Runtime denied";
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([{ name: "lo", kind: "loopback", index: 1, mac: null, mtu: 65536, up: true, ownership: "loopback", role: "loopback", addressing_type: "static", addresses: ["127.0.0.1/8", "::1/128"] }]);
    const wrapper = await render(LoopbacksView, "/loopbacks");
    expect(wrapper.find("tbody").text()).toContain("127.0.0.1/8");
    expect(wrapper.find("tbody").text()).not.toContain("::1/128");
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    vi.mocked(api.getDiscoveredInterfaces).mockRejectedValue(new Error("Discovery failed"));
    await wrapper.getComponent(InterfaceInventory).vm.refresh(); await flushPromises();
    expect(wrapper.text()).toContain("inventory stale");
    expect(wrapper.find("tbody").text()).toContain("127.0.0.1/8");
    expect(wrapper.text()).not.toContain("No discovered interfaces match");
    wrapper.unmount();
  });
  it("preserves discovery errors without repeating DHCP lease diagnostics", async () => {
    const store = useControllerStore();
    store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    store.runtime.data!.dhcp_clients = { leases: {}, errors: { lab0: "DHCP lease unavailable" } };
    vi.mocked(api.getDiscoveredInterfaces).mockRejectedValue(new Error("Discovery failed"));
    const wrapper = mount(InterfaceInventory, { global: { stubs } });
    await flushPromises();
    expect(wrapper.text()).toContain("Discovery failed");
    expect(wrapper.text()).not.toContain("DHCP lease unavailable");
    expect(wrapper.text()).not.toContain("No discovered interfaces.");
    expect(store.state.data!.desired.interfaces[0]!.addresses).toEqual(config().interfaces[0]!.addresses);
    wrapper.unmount();
  });
  it("adds, edits and deletes NTP servers inline, enabling the service whenever servers exist, without a network write", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(NTPView, "/services/ntp");
    const field = () => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("aria-label") === "Host")!;
    const press = async (label: string) => { await wrapper.findAll("button").find(button => button.text() === label)!.trigger("click"); await flushPromises(); };
    expect(wrapper.text()).not.toContain("Labels"); expect(wrapper.text()).not.toContain("Display name");
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false); expect(wrapper.text()).not.toMatch(/Enabled|Disabled/);
    await press("Add NTP upstream server"); field().vm.$emit("update:modelValue", "clock.example"); await flushPromises(); await press("Save");
    expect(store.draft?.ntp).toEqual({ enabled: true, servers: ["clock.example"] });
    expect(store.draft?.interfaces).toEqual(config().interfaces); expect(store.draft?.syslog).toEqual(config().syslog);
    await wrapper.get('button[aria-label="Edit clock.example"]').trigger("click");
    field().vm.$emit("update:modelValue", "::1"); await flushPromises(); await press("Save");
    expect(store.draft?.ntp).toEqual({ enabled: true, servers: ["::1"] });
    await wrapper.get('button[aria-label="Delete ::1"]').trigger("click");
    expect(store.draft?.ntp).toEqual({ enabled: false, servers: [] });
    expect(submit).not.toHaveBeenCalled(); wrapper.unmount();
  });  it("blocks invalid syslog servers inline and stages valid ones with port and transport", async () => {
    const store = useControllerStore();
    const wrapper = await render(SyslogView, "/services/syslog");
    const field = () => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("aria-label") === "Host")!;
    const press = async (label: string) => { await wrapper.findAll("button").find(button => button.text() === label)!.trigger("click"); await flushPromises(); };
    await press("Add remote syslog server"); field().vm.$emit("update:modelValue", "UPPER.example"); await flushPromises(); await press("Save");
    expect(store.draft).toBeNull(); expect(wrapper.text()).toContain("lowercase ASCII DNS");
    field().vm.$emit("update:modelValue", "logs.example"); await flushPromises(); await press("Save");
    expect(store.draft?.syslog).toEqual({ enabled: true, servers: [{ host: "logs.example", port: 514, transport: "udp" }] });
    expect(wrapper.find(".service-table tbody").text()).toContain("UDP"); expect(wrapper.text()).not.toContain("Operator prerequisites");
    wrapper.unmount();
  });  it("adds, edits, toggles and removes a single vnStat collector inline while preserving shared changes", async () => {
    const store = useControllerStore(), submit = vi.spyOn(api, "submitPackage"), confirm = vi.spyOn(window, "confirm");
    store.draft = cloneConfig(store.state.data!.desired);
    store.draft.ntp.servers = ["clock.example"];
    store.draft.vnstat.metadata = { display_name: "Accounting", description: "Keep existing notes" };
    store.runtime.error = "Unavailable"; store.runtime.stale = true;
    store.runtime.data!.appliance_services = [{ name: "vnstat", scope: "host", state: "running", last_report_error: "Collector route unavailable" }];
    vi.mocked(api.getVnStatReporting).mockResolvedValue({ ...vnstatReporting(), last_report_error: "Collector route unavailable" });
    const wrapper = await render(VnStatView, "/services/vnstat");
    expect(wrapper.get('[role="status"]').text()).toBe("Collector route unavailable");
    const press = async (label: string) => { await wrapper.findAll("button").find(button => button.text() === label)!.trigger("click"); await flushPromises(); };
    const field = () => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("aria-label") === "Collector")!;
    await press("Add collector");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.find('[aria-label="Collector editor"]').exists()).toBe(true);
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Labels");
    field().vm.$emit("update:modelValue", "192.0.2.10:9999"); await flushPromises();
    expect(store.editorDirty).toBe(true);
    await press("Save");
    expect(store.draft!.vnstat).toMatchObject({ enabled: false, collector: "192.0.2.10:9999", metadata: { description: "Keep existing notes" } });
    expect(store.editorDirty).toBe(false);
    expect(wrapper.findAll("button").find(button => button.text() === "Add collector")!.attributes("disabled")).toBeDefined();
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(store.draft!.vnstat.enabled).toBe(true);
    await wrapper.get('button[aria-label="Edit collector"]').trigger("click");
    field().vm.$emit("update:modelValue", "[2001:db8::10]:9999"); await flushPromises(); await press("Save");
    expect(store.draft!.vnstat.collector).toBe("[2001:db8::10]:9999");
    await wrapper.get('input[type="checkbox"]').setValue(false);
    expect(store.draft!.vnstat).toMatchObject({ enabled: false, collector: "[2001:db8::10]:9999" });
    await wrapper.get('button[aria-label="Delete collector"]').trigger("click");
    expect(store.draft!.vnstat).toMatchObject({ enabled: false, collector: null, metadata: { description: "Keep existing notes" } });
    expect(store.draft!.ntp.servers).toEqual(["clock.example"]);
    expect(submit).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("keeps vnStat validation inline, preserves input on failure and cancels without losing shared changes", async () => {
    const store = useControllerStore();
    const wrapper = await render(VnStatView, "/services/vnstat");
    const press = async (label: string) => { await wrapper.findAll("button").find(button => button.text() === label)!.trigger("click"); await flushPromises(); };
    const field = () => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("aria-label") === "Collector")!;
    await press("Add collector");
    for (const destination of ["collector.example:9999", "192.0.2.10:0", "224.0.0.1:9999"]) {
      field().vm.$emit("update:modelValue", destination); await flushPromises(); await press("Save");
      expect(wrapper.get('[role="alert"]').text()).not.toBe("");
      expect(store.draft).toBeNull(); expect(store.editorDirty).toBe(true);
      expect(field().attributes("modelvalue")).toBe(destination);
    }
    await press("Cancel");
    expect(store.editorDirty).toBe(false); expect(store.draft).toBeNull();
    expect(wrapper.find('[aria-label="Collector editor"]').exists()).toBe(false);
    wrapper.unmount();
  });
  it("preserves accounting-only vnStat and permits adding or clearing its collector without changing enabled", async () => {
    const store = useControllerStore(); store.state.data!.desired.vnstat = { enabled: true, collector: null };
    const wrapper = await render(VnStatView, "/services/vnstat");
    const field = () => wrapper.findAllComponents({ name: "VTextField" }).find(item => item.attributes("aria-label") === "Collector")!;
    const save = async () => { await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click"); await flushPromises(); };
    expect(wrapper.text()).toContain("Accounting only");
    await wrapper.get('button[aria-label="Edit collector"]').trigger("click");
    field().vm.$emit("update:modelValue", "192.0.2.10:9999"); await flushPromises(); await save();
    expect(store.draft!.vnstat).toEqual({ enabled: true, collector: "192.0.2.10:9999" });
    await wrapper.get('button[aria-label="Edit collector"]').trigger("click");
    field().vm.$emit("update:modelValue", ""); await flushPromises(); await save();
    expect(store.draft!.vnstat).toEqual({ enabled: true, collector: null });
    expect(store.diff).toEqual([]);
    expect(store.state.data!.desired.vnstat).toEqual({ enabled: true, collector: null });
    wrapper.unmount();
  });
  it("uses one monitor table with expandable active statistics and a single empty state", async () => {
    const store = useControllerStore();
    const wrapper = await render(GatewayMonitorsView, "/gateway-monitors");
    expect(wrapper.findAll("table")).toHaveLength(1);
    expect(wrapper.text()).toContain("No configured resources.");
    expect(wrapper.text()).not.toContain("No gateway monitor records available.");
    const sample = gatewayStatistics(); sample.collected_at = new Date().toISOString();
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [sample] });
    store.stage({ ...config(), gateway_monitors: [monitor()] });
    await store.refreshGatewayStatistics(); await flushPromises();
    const toggle = wrapper.get('[aria-label="Live statistics for uplink"]');
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find('[aria-label="uplink live statistics"]').exists()).toBe(false);
    await toggle.trigger("click");
    expect(wrapper.findAll("table")).toHaveLength(1);
    expect(wrapper.get('[aria-label="uplink live statistics"]').text()).toContain("Mean RTT");
    expect(wrapper.get('[aria-label="uplink live statistics"]').text()).toContain("unknown");
    expect(toggle.attributes("aria-expanded")).toBe("true");
    await toggle.trigger("click");
    expect(wrapper.find('[aria-label="uplink live statistics"]').exists()).toBe(false);
    expect(store.gatewayMonitoring).toBe(true);
    wrapper.unmount(); expect(store.gatewayMonitoring).toBe(false);
  });
  it("keeps missing gateway samples unknown and old cached health stale", async () => {
    const store = useControllerStore(), sample = gatewayStatistics();
    sample.collected_at = new Date(Date.now() - 10000).toISOString();
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [sample] });
    store.state.data!.desired.gateway_monitors = [monitor(), { ...monitor(), name: "missing" }];
    const wrapper = mount(GatewayStatisticsPanel, { global: { stubs: { ...stubs, JsonPanel: false } } }); await flushPromises();
    expect(wrapper.text()).toContain("stale"); expect(wrapper.text()).toContain("unknown");
    expect(wrapper.text()).toContain("Unknown (no monitor sample)");
    expect(wrapper.text()).toContain("0 ms"); expect(wrapper.text()).toContain("1.25 ms");
    expect(store.gatewayMonitoring).toBe(true);
    wrapper.unmount(); expect(store.gatewayMonitoring).toBe(false);
  });
  it("retains monitoring errors without modifying the shared configuration", async () => {
    const store = useControllerStore(); store.draft = config();
    vi.mocked(api.getGatewayStatistics).mockRejectedValue(new Error("Gateway cache unavailable"));
    const wrapper = mount(GatewayStatisticsPanel, { global: { stubs } }); await flushPromises();
    expect(store.gatewayStatistics.error).toBe("Gateway cache unavailable");
    expect(store.gatewayStatistics.stale).toBe(true); expect(store.draft).toEqual(config());
    wrapper.unmount();
  });
  it("keeps measured gateway health tied to active settings rather than unsaved edits", async () => {
    const store = useControllerStore(), sample = gatewayStatistics();
    sample.collected_at = new Date().toISOString();
    store.state.data!.desired.gateway_monitors = [monitor()];
    store.draft = config(); store.draft.gateway_monitors = [{ ...monitor(), enabled: false }];
    vi.mocked(api.getGatewayStatistics).mockResolvedValue({ sample: statistics().sample, monitors: [sample] });
    const wrapper = mount(GatewayStatisticsPanel, { global: { stubs } }); await flushPromises();
    expect(wrapper.findAll("td").map(cell => cell.text())).toContain("up");
    expect(store.draft.gateway_monitors[0]!.enabled).toBe(false);
  });
  it("shows appliance risks in full-package diffs and all-service permissions during repair", async () => {
    const before = config(), after = config();
    after.ntp.enabled = true; after.syslog.enabled = true; after.vnstat.enabled = true; after.gateway_monitors = [monitor()];
    const diff = mount(ConfigDiff, { props: { before, after }, global: { stubs } });
    expect(diff.text()).toContain("past clock state"); expect(diff.text()).toContain("stop local system logging");
    const store = useControllerStore(), pending = transaction(); pending.candidate = after;
    store.transactions.data = { [pending.id]: pending };
    const wrapper = mount(ServiceRepair, { props: { service: "softflowd" }, global: { stubs } });
    await wrapper.findAll("button").find(button => button.text() === "Reconcile all managed services")!.trigger("click");
    for (const permission of ["gateway_monitors.write", "ntp.write", "syslog.write", "vnstat.write"]) expect(wrapper.text()).toContain(permission);
  });
  it.each([false, true])("stages the global firewall default from General settings with host policies %s", async policyMode => {
    const store = useControllerStore();
    if (policyMode) {
      store.state.data!.desired.firewall.rules = [];
      store.state.data!.desired.firewall.policies = {
        hosts: [{ id: "server", name: "Server", addresses: ["192.0.2.20"], policy: "accept", rules: [] }],
        interfaces: [{ interface: "lab0", rules: [{ action: "accept" }] }],
      };
    }
    const desired = structuredClone(store.state.data!.desired);
    const draft = cloneConfig(desired); draft.routes[0]!.metric = 42; draft.firewall.policy = "accept"; store.stage(draft);
    const apply = vi.spyOn(store, "apply");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      expect(wrapper.findAll(".setting-name").map(row => row.text()).slice(2, 5)).toEqual([
        "Time zone", "Default firewall policy", "Enable IPv6",
      ]);
      const selector = wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-firewall-policy")!;
      expect(selector.props("modelValue")).toBe("accept");
      selector.vm.$emit("update:modelValue", "drop"); await flushPromises();
      expect(store.draft!.firewall.policy).toBe("accept");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall).toEqual({ ...desired.firewall, policy: "drop" });
      expect(store.draft!.routes[0]!.metric).toBe(42);
      expect(store.state.data!.desired).toEqual(desired);
      expect(requiredPermissions(store.diff)).toContain("firewall.write");
      expect(apply).not.toHaveBeenCalled();
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
      wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-icmp")!.vm.$emit("update:modelValue", false);
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.policy).toBe("drop");
      selector.vm.$emit("update:modelValue", "accept");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.policy).toBe("accept");
      store.busy = true; await flushPromises();
      expect(selector.props("disabled")).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it("keeps global drop logging before RPF and stages explicit false through the shared SAVE flow", async () => {
    const store = useControllerStore(), desired = structuredClone(store.state.data!.desired);
    const draft = structuredClone(desired); draft.routes[0]!.metric = 42; store.stage(draft);
    const apply = vi.spyOn(store, "apply");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      expect(wrapper.findAll(".setting-row").slice(-5).map(row => row.get(".setting-name").text())).toEqual([
        "Log firewall drops", "Drop export URL", "Drop export token", "Drop export source interface", "IPv4 reverse-path filtering",
      ]);
      const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-drop-logging")!;
      expect(toggle.props("modelValue")).toBe(true);
      toggle.vm.$emit("update:modelValue", false); await flushPromises();
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_logging_enabled).toBe(false);
      expect(store.draft!.routes[0]!.metric).toBe(42);
      expect(store.state.data!.desired).toEqual(desired);
      expect(requiredPermissions(store.diff)).toContain("firewall.write");
      expect(apply).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("uploads a drop export token before staging only its reference with other General settings", async () => {
    const store = useControllerStore(), desired = structuredClone(store.state.data!.desired);
    const draft = cloneConfig(desired); draft.routes[0]!.metric = 42; store.stage(draft);
    let finish!: (value: { token_ref: string }) => void;
    const upload = vi.spyOn(api, "uploadDropExportToken").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(SettingsView, "/settings/general");
    const fields = wrapper.findAllComponents({ name: "VTextField" });
    const url = fields.find(field => field.attributes("id") === "general-drop-export-url")!;
    const token = fields.find(field => field.attributes("id") === "general-drop-export-token")!;
    try {
      expect(token.attributes("type")).toBe("password");
      url.vm.$emit("update:modelValue", "https://collector.example/v1/firewall/drops");
      token.vm.$emit("update:modelValue", "synthetic-private-token");
      await wrapper.get("form").trigger("submit"); await flushPromises();
      expect(upload).toHaveBeenCalledWith("synthetic-private-token", expect.any(AbortSignal));
      expect(store.draft!.firewall.drop_export).toBeUndefined();
      expect(wrapper.findAllComponents(stubs.VSwitch).every(toggle => toggle.props("disabled"))).toBe(true);
      finish({ token_ref: "a".repeat(32) }); await flushPromises();
      expect(store.draft!.firewall.drop_export).toEqual({ url: "https://collector.example/v1/firewall/drops", token_ref: "a".repeat(32) });
      expect(store.draft!.routes[0]!.metric).toBe(42);
      expect(JSON.stringify(store.draft)).not.toContain("synthetic-private-token");
      expect(token.attributes("modelvalue")).toBe("");
      expect(store.state.data!.desired).toEqual(desired);
      expect(submit).not.toHaveBeenCalled();
      expect(wrapper.findAllComponents(stubs.VSwitch).every(toggle => !toggle.props("disabled"))).toBe(true);
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it("preserves a saved drop export token on unrelated edits and clears the destination without disabling capture", async () => {
    const store = useControllerStore();
    const destination = { url: "https://collector.example/v1/firewall/drops", token_ref: "a".repeat(32) };
    store.state.data!.desired.firewall.drop_export = destination;
    const upload = vi.spyOn(api, "uploadDropExportToken");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-icmp")!.vm.$emit("update:modelValue", false);
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export).toEqual(destination);
      expect(upload).not.toHaveBeenCalled();
      wrapper.findAllComponents({ name: "VTextField" }).find(field => field.attributes("id") === "general-drop-export-url")!.vm.$emit("update:modelValue", "");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export).toBeUndefined();
      expect(store.draft!.firewall.drop_logging_enabled).toBe(true);
      expect(store.state.data!.desired.firewall.drop_export).toEqual(destination);
      expect(requiredPermissions(store.diff)).toContain("firewall.write");
    } finally { wrapper.unmount(); }
  });
  it("loads and stages a drop export source interface without losing it on unrelated saves", async () => {
    const store = useControllerStore(), desired = store.state.data!.desired;
    desired.interfaces.push(
      { ...desired.interfaces[0]!, name: "wan0", role: "wan" },
      { ...desired.interfaces[0]!, name: "vlan2", kind: "vlan", role: "unassigned", vlan: { parent: "lab0", id: 2 } },
      { ...desired.interfaces[0]!, name: "spare0", up: false },
    );
    const destination = { url: "https://collector.example/v1/firewall/drops", token_ref: "a".repeat(32), source_interface: "lab0" };
    desired.firewall.drop_export = destination;
    const submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      const selector = wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-drop-export-source")!;
      expect(selector.props("modelValue")).toBe("lab0");
      expect(selector.props("items").map((item: { value: string }) => item.value)).toEqual(["", "lab0", "vlan2", "wan0"]);
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export).toEqual(destination);
      selector.vm.$emit("update:modelValue", "wan0");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export).toEqual({ ...destination, source_interface: "wan0" });
      wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-icmp")!.vm.$emit("update:modelValue", false);
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export?.source_interface).toBe("wan0");
      selector.vm.$emit("update:modelValue", "");
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.drop_export).toEqual({ url: destination.url, token_ref: destination.token_ref });
      expect(desired.firewall.drop_export).toEqual(destination);
      expect(submit).not.toHaveBeenCalled();
      expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it.each(["down", "deleted"] as const)("rejects a %s drop export source inline without staging or silently selecting automatic routing", async change => {
    const store = useControllerStore();
    store.state.data!.desired.firewall.drop_export = {
      url: "https://collector.example/v1/firewall/drops", token_ref: "a".repeat(32), source_interface: "lab0",
    };
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      const desired = cloneConfig(store.state.data!.desired);
      if (change === "down") desired.interfaces[0]!.up = false;
      else desired.interfaces = [];
      store.state.data = { ...store.state.data!, desired };
      await flushPromises();
      const selector = wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-drop-export-source")!;
      expect(selector.props("modelValue")).toBe("lab0");
      expect(selector.props("items")).toContainEqual({ title: "lab0 (unavailable)", value: "lab0" });
      await wrapper.get("form").trigger("submit");
      expect(wrapper.get("#general-drop-export-error").text()).toContain("Choose an up managed source interface");
      expect(store.draft).toBeNull();
      expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it.each([
    { url: "https://collector.example/wrong", token: "synthetic-token", logging: true, message: "canonical HTTP(S) URL" },
    { url: "https://collector.example/v1/firewall/drops", token: "", logging: true, message: "Enter a drop export token" },
    { url: "https://collector.example/v1/firewall/drops", token: "synthetic-token", logging: false, message: "Keep Log firewall drops enabled" },
    { url: "", token: "synthetic-token", logging: true, message: "Enter a drop export URL" },
    { url: "https://collector.example/v1/firewall/drops", token: "invalid token", logging: true, message: "ASCII letters" },
  ])("keeps drop export validation inline without uploading or staging ($message)", async sample => {
    const store = useControllerStore(), upload = vi.spyOn(api, "uploadDropExportToken");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      const fields = wrapper.findAllComponents({ name: "VTextField" });
      fields.find(field => field.attributes("id") === "general-drop-export-url")!.vm.$emit("update:modelValue", sample.url);
      fields.find(field => field.attributes("id") === "general-drop-export-token")!.vm.$emit("update:modelValue", sample.token);
      wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-drop-logging")!.vm.$emit("update:modelValue", sample.logging);
      await wrapper.get("form").trigger("submit"); await flushPromises();
      expect(wrapper.get("#general-drop-export-error").text()).toContain(sample.message);
      expect(upload).not.toHaveBeenCalled();
      expect(store.draft).toBeNull();
      expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    } finally { wrapper.unmount(); }
  });
  it("shows failed drop export token uploads inline and clears the token without staging", async () => {
    const store = useControllerStore();
    let fail!: (reason: Error) => void;
    vi.spyOn(api, "uploadDropExportToken").mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
    const wrapper = await render(SettingsView, "/settings/general");
    const fields = wrapper.findAllComponents({ name: "VTextField" });
    const token = fields.find(field => field.attributes("id") === "general-drop-export-token")!;
    try {
      fields.find(field => field.attributes("id") === "general-drop-export-url")!.vm.$emit("update:modelValue", "https://collector.example/v1/firewall/drops");
      token.vm.$emit("update:modelValue", "synthetic-token");
      await wrapper.get("form").trigger("submit");
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);
      fail(new ApiFailure("Drop export token upload failed (HTTP 503).", 503)); await flushPromises();
      expect(wrapper.get("#general-drop-export-error").text()).toContain("HTTP 503");
      expect(token.attributes("modelvalue")).toBe("");
      expect(store.draft).toBeNull();
      expect(wrapper.findAllComponents(stubs.VSwitch).every(toggle => !toggle.props("disabled"))).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it.each(["draft", "session", "unmount"] as const)("does not stage stale drop export uploads after a %s change", async change => {
    const store = useControllerStore();
    let finish!: (value: { token_ref: string }) => void;
    let signal: AbortSignal | undefined;
    vi.spyOn(api, "uploadDropExportToken").mockImplementation((_token, requestSignal) => {
      signal = requestSignal;
      return new Promise(resolve => { finish = resolve; });
    });
    const wrapper = await render(SettingsView, "/settings/general");
    const fields = wrapper.findAllComponents({ name: "VTextField" });
    fields.find(field => field.attributes("id") === "general-drop-export-url")!.vm.$emit("update:modelValue", "https://collector.example/v1/firewall/drops");
    fields.find(field => field.attributes("id") === "general-drop-export-token")!.vm.$emit("update:modelValue", "synthetic-token");
    await wrapper.get("form").trigger("submit");
    if (change === "draft") {
      const draft = cloneConfig(store.state.data!.desired); draft.routes[0]!.metric = 99; store.stage(draft);
    } else if (change === "session") store.sessionVersion++;
    else wrapper.unmount();
    await flushPromises();
    finish({ token_ref: "a".repeat(32) }); await flushPromises();
    expect(store.draft?.firewall.drop_export).toBeUndefined();
    if (change === "draft") {
      expect(store.draft!.routes[0]!.metric).toBe(99);
      expect(wrapper.get("#general-drop-export-error").text()).toContain("Configuration changed");
    } else expect(signal?.aborted).toBe(true);
    if (change !== "unmount") wrapper.unmount();
  });
  it.each(["disabled", "loose", "strict"] as const)("places RPF last and stages %s without applying or changing other drafts", async mode => {
    const store = useControllerStore();
    store.state.data!.desired.firewall.rpf_mode = mode === "disabled" ? "strict" : "disabled";
    const desired = structuredClone(store.state.data!.desired);
    const draft = structuredClone(desired); draft.routes[0]!.metric = 42; store.stage(draft);
    const apply = vi.spyOn(store, "apply");
    const wrapper = await render(SettingsView, "/settings/general");
    try {
      expect(wrapper.findAll(".setting-row").at(-1)!.get(".setting-name").text()).toBe("IPv4 reverse-path filtering");
      const selector = wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-rpf-mode")!;
      expect(selector.props("modelValue")).toBe(desired.firewall.rpf_mode);
      expect(selector.props("items")).toEqual([
        { title: "Disabled", value: "disabled" }, { title: "Loose", value: "loose" }, { title: "Strict", value: "strict" },
      ]);
      selector.vm.$emit("update:modelValue", mode); await flushPromises();
      expect(store.draft!.firewall.rpf_mode).toBe(desired.firewall.rpf_mode);
      await wrapper.get("form").trigger("submit");
      expect(store.draft!.firewall.rpf_mode).toBe(mode);
      expect(store.draft!.firewall).not.toHaveProperty("spoof_block");
      expect(store.draft!.firewall).not.toHaveProperty("system_policies");
      expect(store.draft!.routes[0]!.metric).toBe(42);
      expect(store.state.data!.desired).toEqual(desired);
      expect(requiredPermissions(store.diff)).toContain("firewall.write");
      const review = mount(ConfigDiff, { props: { before: desired, after: store.draft! }, global: { stubs } });
      expect(review.text()).toContain("IPv4 reverse-path filtering");
      expect(review.text()).toContain('"rpf_mode"');
      expect(review.text().includes("Strict IPv4 RPF can interrupt asymmetric")).toBe(mode === "strict");
      expect(wrapper.text()).not.toContain("rp_filter");
      expect(wrapper.text()).not.toContain("measured");
      review.unmount();
      expect(apply).not.toHaveBeenCalled();
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      store.busy = true; await flushPromises();
      expect(store.readOnlyReason).toContain("frozen");
      expect(wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-rpf-mode")!.props("disabled")).toBe(true);
      store.busy = false; store.draft = null; store.state.data = null; await flushPromises();
      expect(wrapper.findAllComponents(stubs.VSelect).find(item => item.attributes("id") === "general-rpf-mode")!.props("disabled")).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it("stages global ICMP from General settings in both firewall modes without adding implicit rows", async () => {
    const store = useControllerStore();
    for (const policyMode of [false, true]) {
      store.draft = null; store.baseline = null;
      store.state.data = state();
      if (policyMode) { store.state.data.desired.firewall.rules = []; store.state.data.desired.firewall.policies = { hosts: [], interfaces: [] }; }
      const firewall = await render(FirewallView, "/firewall");
      expect(firewall.text()).not.toContain("Allow all IPv4 ICMP");
      firewall.unmount();
      const wrapper = await render(SettingsView, "/settings/general");
      expect(wrapper.text()).not.toContain("Displayed committed ICMP exception");
      const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-icmp");
      expect(toggle).toBeDefined();
      toggle!.vm.$emit("update:modelValue", false);
      await wrapper.get("button").trigger("blur");
      await wrapper.get("form").trigger("submit");
      const staged = configSchema.parse(store.draft);
      expect(staged.firewall.allow_all_icmp).toBe(false);
      expect(staged.firewall.policies).toEqual(store.state.data.desired.firewall.policies);
      expect(staged.firewall.rules).toEqual(store.state.data.desired.firewall.rules);
      wrapper.unmount();
    }
  });
  it("preserves an existing shared draft when staging general settings", async () => {
    const store = useControllerStore(), draft = config();
    draft.routes[0]!.metric = 42;
    store.stage(draft);
    const submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(SettingsView, "/settings/general");
    await wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-icmp")!.vm.$emit("update:modelValue", false);
    await wrapper.get("form").trigger("submit");
    expect(store.draft?.routes[0]?.metric).toBe(42);
    expect(store.draft?.firewall.allow_all_icmp).toBe(false);
    expect(store.state.data!.desired.firewall.allow_all_icmp).toBe(true);
    expect(submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("disables general settings without configuration or while writes are frozen and surfaces staging errors", async () => {
    const store = useControllerStore();
    const wrapper = await render(SettingsView, "/settings/general");
    store.busy = true; await flushPromises();
    expect(wrapper.findComponent(stubs.VSwitch).props("disabled")).toBe(true);
    expect(wrapper.text()).toContain("frozen");
    store.busy = false;
    vi.spyOn(store, "stage").mockImplementation(() => { throw new Error("Unable to stage test setting"); });
    await flushPromises();
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("Unable to stage test setting");
    store.state.data = null; await flushPromises();
    expect(wrapper.findComponent(stubs.VSwitch).props("disabled")).toBe(true);
    expect(wrapper.text()).not.toContain(store.readOnlyReason);
    wrapper.unmount();
  });
  it("defaults omitted IPv6 off and stages an explicit enable without deleting imported configuration", async () => {
    const store = useControllerStore(), initial = config();
    delete initial.ipv6_enabled;
    initial.interfaces[0]!.addresses = ["192.0.2.10/24"];
    initial.routes[0]!.metric = 0;
    initial.firewall.input = { policy: "drop", interfaces: [{ interface: "lab0", rules: [{ action: "drop" }] }] };
    initial.interfaces[0]!.metadata = { display_name: "Imported LAN", description: "Preserved" };
    store.state.data = { ...state(), desired: initial };
    const wrapper = await render(SettingsView, "/settings/general");
    const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-ipv6")!;
    expect(toggle.props("modelValue")).toBe(false);
    expect(store.ipv6Enabled).toBe(false);
    toggle.vm.$emit("update:modelValue", true);
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(store.draft!.ipv6_enabled).toBe(true);
    expect(store.draft!.interfaces).toEqual(initial.interfaces);
    expect(store.draft!.routes).toEqual(initial.routes);
    expect(store.draft!.firewall).toEqual(initial.firewall);
    expect(store.state.data.desired.ipv6_enabled).toBeUndefined();
    wrapper.unmount();
  });
  it("saves the global IPv6 setting above ICMP and preserves other draft settings", async () => {
    const store = useControllerStore(), initial = config();
    initial.interfaces.forEach(link => { link.addresses = link.addresses.filter(address => !address.includes(":")); });
    store.state.data!.desired = initial;
    const draft = structuredClone(initial); draft.routes[0]!.metric = 42; store.stage(draft);
    const submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(SettingsView, "/settings/general");
    const toggles = wrapper.findAllComponents(stubs.VSwitch);
    expect(toggles.map(toggle => toggle.attributes("id"))).toEqual(["general-ipv6", "general-icmp", "general-dhcp-dns", "general-drop-logging"]);
    expect(wrapper.get('label[for="general-ipv6"]').text()).toBe("Enable IPv6");
    expect(wrapper.get('label[for="general-icmp"]').text()).toBe("Allow all IPv4 ICMP");
    expect(store.ipv6Enabled).toBe(true);
    toggles[0]!.vm.$emit("update:modelValue", false);
    await wrapper.get("form").trigger("submit");
    expect(store.draft?.ipv6_enabled).toBe(false); expect(store.ipv6Enabled).toBe(false);
    expect(store.draft?.routes[0]?.metric).toBe(42);
    expect(store.state.data!.desired.ipv6_enabled).toBe(true);
    expect(submit).not.toHaveBeenCalled();
    toggles[0]!.vm.$emit("update:modelValue", true);
    await wrapper.get("form").trigger("submit");
    expect(store.ipv6Enabled).toBe(true);
    wrapper.unmount();
  });
  it("places host name and time zone first in General settings and stages them with system.write", async () => {
    const store = useControllerStore();
    vi.spyOn(api, "getTimezones").mockResolvedValue({ timezones: ["America/New_York", "UTC"] });
    const wrapper = await render(SettingsView, "/settings/general");
    await flushPromises();
    const labels = wrapper.findAll("label.setting-name").map(label => label.text());
    expect(labels.slice(0, 5)).toEqual(["Host name", "Domain name", "Time zone", "Default firewall policy", "Enable IPv6"]);
    expect(wrapper.get("#general-hostname-description").text()).toContain("applied at startup and after confirmed changes, not continuously enforced");
    expect(wrapper.get("#general-hostname-description").text()).toContain("Later external changes are not undone automatically");
    expect(wrapper.get("#general-hostname-description").text()).toContain("the current name is kept");
    expect(wrapper.get("#general-timezone-description").text()).toContain("the current zone is kept");
    const hostname = wrapper.findAllComponents({ name: "VTextField" }).find(input => input.attributes("id") === "general-hostname")!;
    const domain = wrapper.findAllComponents({ name: "VTextField" }).find(input => input.attributes("id") === "general-domain")!;
    hostname.vm.$emit("update:modelValue", "fw-1");
    domain.vm.$emit("update:modelValue", " home.example.test ");
    wrapper.getComponent({ name: "VAutocomplete" }).vm.$emit("update:modelValue", "America/New_York");
    await wrapper.get("form").trigger("submit");
    expect(store.draft?.system).toEqual({ hostname: "fw-1", domain: "home.example.test", timezone: "America/New_York" });
    expect(store.state.data!.desired.system).toBeUndefined();
    expect(requiredPermissions(differences(store.state.data!.desired, store.draft!))).toContain("system.write");
    hostname.vm.$emit("update:modelValue", "Bad_Name");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("Host name must be");
    expect(store.draft?.system?.hostname).toBe("fw-1");
    hostname.vm.$emit("update:modelValue", "fw-1");
    domain.vm.$emit("update:modelValue", "Invalid.Domain");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("Domain name must be");
    expect(store.draft?.system?.domain).toBe("home.example.test");
    domain.vm.$emit("update:modelValue", "");
    await wrapper.get("form").trigger("submit");
    expect(store.draft?.system?.domain).toBe("");
    expect(store.draft?.system?.timezone).toBe("America/New_York");
    wrapper.unmount();
  });
  it("keeps IPv6 runtime diagnostics out of general settings", async () => {
    const store = useControllerStore();
    const wrapper = await render(SettingsView, "/settings/general");
    expect(store.runtime.data).not.toBeNull();
    store.runtime.data!.ipv6 = {
      enabled: false, status: "measured", disable_ipv6: { all: "1", default: "1" }, drift: false,
    };
    await flushPromises();
    expect(wrapper.text()).not.toContain("Measured:");
    expect(wrapper.text()).not.toContain("Observed IPv6 controls");
    expect(wrapper.find('[aria-label="Refresh IPv6 runtime"]').exists()).toBe(false);
    expect(wrapper.find("details").exists()).toBe(false);
    expect(wrapper.findAllComponents(stubs.VSwitch)).toHaveLength(4);
    wrapper.unmount();
  });
  it("keeps IPv6 enabled when disabling would invalidate saved IPv6 settings", async () => {
    const store = useControllerStore(), before = cloneConfig(store.state.data!.desired);
    const wrapper = await render(SettingsView, "/settings/general");
    wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("id") === "general-ipv6")!.vm.$emit("update:modelValue", false);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("Remove IPv6 settings before disabling IPv6");
    expect(store.draft).toBeNull(); expect(store.ipv6Enabled).toBe(true);
    expect(cloneConfig(store.state.data!.desired)).toEqual(before);
    wrapper.unmount();
  });
  it("hides IPv6 columns and discovered addresses globally and restores them when enabled", async () => {
    const store = useControllerStore(), initial = config(), original = initial.interfaces[0]!;
    initial.ipv6_enabled = false;
    initial.interfaces = [{ ...original, kind: "ethernet", addresses: original.addresses.filter(address => !address.includes(":")) }];
    store.state.data!.desired = initial;
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([
      { name: original.name, kind: "ethernet", index: 2, mac: null, mtu: 1500, up: true, ownership: "managed", role: null, addressing_type: null, addresses: ["192.0.2.99/24", "fe80::1/64"] },
      { name: "lo", kind: "loopback", index: 1, mac: null, mtu: 65536, up: true, ownership: "loopback", role: "loopback", addressing_type: "static", addresses: ["127.0.0.1/8", "::1/128"] },
    ]);
    const physical = await render(InterfacesView, "/interfaces");
    expect(physical.findAll("th").map(header => header.text())).not.toContain("IPv6");
    await physical.get('[aria-label="Edit / stage"]').trigger("click");
    expect(physical.getComponent(PhysicalInterfaceEditor).findAllComponents(FieldInput).map(field => field.props("field").key)).not.toContain("ipv6_addresses");
    store.stage({ ...initial, ipv6_enabled: true }); await flushPromises();
    expect(physical.findAll("th").map(header => header.text())).toContain("IPv6");
    expect(physical.getComponent(PhysicalInterfaceEditor).findAllComponents(FieldInput).map(field => field.props("field").key)).toContain("ipv6_addresses");
    physical.unmount();
    store.draft = null;
    const loopbacks = await render(LoopbacksView, "/loopbacks");
    expect(loopbacks.text()).toContain("127.0.0.1/8"); expect(loopbacks.text()).not.toContain("::1/128");
    loopbacks.unmount();
  });
  it("shows physical interface roles without filters or an Add interface action", async () => {
    const store = useControllerStore(), initial = { ...config().interfaces[0]!, kind: "ethernet" as const };
    store.state.data!.desired.interfaces = [initial, { ...initial, name: "edge0", role: "wan" }];
    const wrapper = await render(InterfacesView, "/interfaces");
    expect(wrapper.text()).toContain("LAN"); expect(wrapper.text()).toContain("WAN");
    expect(wrapper.findAllComponents(stubs.VSelect).some(item => item.props("label") === "Role")).toBe(false);
    expect(wrapper.find("tbody").text()).toContain("EDGE0");
    expect(wrapper.find("tbody").text()).toContain("LAB0");
    expect(wrapper.findAll("button").some(button => button.text() === "Add interface")).toBe(false);
  });
  it("keeps VLAN validation inline without requiring additional settings", async () => {
    const store = useControllerStore(), wrapper = await render(VLANsView, "/vlans");
    await wrapper.findAll("button").find(button => button.text() === "Add VLAN")!.trigger("click");
    expect(wrapper.findAllComponents(FieldInput).some(item => item.props("field").key === "role")).toBe(false);
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft).toBeNull();
    expect(wrapper.find('tbody [role="alert"]').exists()).toBe(true);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.findAllComponents(FieldInput).find(item => item.props("field").key === "name")!.props("errors")?.["editor.name"]).toBeDefined();
  });
  it("shows unsaved interfaces automatically without duplicate discovery, headers, or JSON", async () => {
    const store = useControllerStore(), draft = config();
    store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    draft.interfaces[0]!.kind = "ethernet";
    draft.interfaces[0]!.addresses = ["10.10.0.1/24"];
    store.stage(draft);
    vi.mocked(api.getDiscoveredInterfaces).mockResolvedValue([{ name: "lab0", kind: "ethernet", index: 2, mac: null, mtu: 1500, up: true, addresses: ["192.0.2.10/24"], ownership: "managed", role: null, addressing_type: null }]);
    const wrapper = await render(InterfacesView, "/interfaces"); await flushPromises();
    expect(wrapper.findAll("table")).toHaveLength(1);
    expect(wrapper.findAll("h1")).toHaveLength(0);
    const cells = wrapper.find("tbody tr").findAll("td"), headers = wrapper.findAll("th").map(header => header.text());
    expect(cells[headers.indexOf("IPv4")]!.text()).toContain("10.10.0.1/24");
    expect(headers).not.toContain("Active Addresses");
    expect(wrapper.text()).not.toContain("192.0.2.10/24");
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.text()).not.toMatch(/Show staged draft|Start \/ show|Discovered interfaces|DHCPv4 leases|Full configured|Staged state/);
    expect(wrapper.find("tbody").text()).not.toContain("[");
    expect(wrapper.find("tbody").text()).not.toContain("{");
    await wrapper.get("tbody tr").trigger("click");
    expect(wrapper.getComponent(PhysicalInterfaceEditor).props("form").addresses).toEqual(["10.10.0.1/24"]);
  });
  it("uses the shared unsaved configuration automatically on other resource pages", async () => {
    const store = useControllerStore(), draft = config(); draft.routes[0]!.metric = 42;
    store.stage(draft);
    const wrapper = await render(RoutesView, "/routes");
    expect(wrapper.find("tbody").text()).toContain("42");
    expect(wrapper.text()).not.toMatch(/Show staged draft|Start \/ show|Full configured/);
  });
  it("formats collections as readable text rather than serialized JSON", () => {
    expect(displayResourceValue(["172.16.10.2/24"], "addresses")).toBe("172.16.10.2/24");
    expect(displayResourceValue([], "addresses")).toBe("None");
    expect(displayResourceValue({ enabled: false, servers: [] }, "dhcp_relay")).toBe("enabled: No; servers: None");
    expect(displayResourceValue("unassigned", "role")).toBe("Unassigned");
  });
  it("does not duplicate relay settings in the physical interface editor", async () => {
    useControllerStore().state.data!.desired.interfaces[0]!.kind = "ethernet";
    const wrapper = await render(InterfacesView, "/interfaces");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    expect(wrapper.text()).not.toContain("Selected DHCP relay address/subnet");
    expect(wrapper.findAllComponents(FieldInput).some(item => item.props("field").key === "dhcp_relay")).toBe(false);
  });
  it("highlights metadata-only role changes without needing expansion", () => {
    const before = config(), after = config(); after.interfaces[0]!.role = "wan";
    const wrapper = mount(ConfigDiff, { props: { before, after }, global: { stubs } });
    expect(wrapper.text()).toContain("Role LAN to WAN (metadata only)");
  });
  it.each([
    ["simulated", "Simulated"], ["running", "Running"],
    ["unavailable", "Unavailable"], ["disabled", "Disabled"], ["not_running", "Not running"],
    ["unhealthy", "Unhealthy"], ["exited", "Exited"], ["future", "Unknown (future)"],
  ])("labels %s relay state truthfully", (state, label) => {
    const wrapper = mount(RelayStatus, { props: { status: { interface: "lab0", state, pid: 123, error: "explicit error" } } });
    expect(wrapper.text()).toContain(label); expect(wrapper.attributes("title")).toContain("PID 123");
    expect(wrapper.text()).not.toContain("explicit error"); expect(wrapper.find('[title*="Current error: explicit error"]').exists()).toBe(true);
  });
  it("does not synthesize a runtime state when status is missing", () => {
    expect(mount(RelayStatus).text()).toBe("Unknown");
  });
  it("keeps desired relay enabled distinct from failed observation/runtime errors", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.dhcp_relay = { enabled: true, servers: ["198.51.100.1", "198.51.100.2"] };
    store.runtime.data!.error = "Observation failed";
    store.runtime.data!.dhcp_relay = [{ interface: "lab0", state: "exited", error: "child exited" }];
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    expect(wrapper.text()).not.toContain("Observation failed"); expect(wrapper.text()).not.toContain("child exited");
    expect(wrapper.find('[title*="Current error: child exited"]').exists()).toBe(true);
    const toggle = wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("aria-label") === "Relay enabled for lab0")!;
    expect(toggle.props("modelValue")).toBe(true);
    expect(wrapper.findAll("thead th").map(header => header.text())).toEqual(["Interface", "Servers", "Status", "Enabled", "Requests forwarded", "Replies received", "Actions"]);
    const cells = wrapper.findAll("tbody tr")[0]!.findAll("td");
    expect(cells[1]!.text()).toBe("198.51.100.1, 198.51.100.2");
    expect(cells[2]!.get(".status-chip").text()).toBe("Exited");
    expect(cells[2]!.get(".status-chip").attributes("data-color")).toBe("error");
    expect(cells[3]!.findComponent(stubs.VSwitch).exists()).toBe(true);
    expect(wrapper.text()).toContain("198.51.100.1, 198.51.100.2");
    expect(wrapper.text()).not.toContain("Relay address");
    expect(store.state.data!.desired.interfaces[0]!.dhcp_relay.enabled).toBe(true);
  });
  it.each([
    ["running", false, "Running", "success"],
    ["disabled", false, "-", "default"],
    ["simulated", false, "Simulated", "info"],
    ["error", true, "Recovering", "warning"],
    [undefined, false, "-", "default"],
  ] as const)("shows DHCP relay runtime %s in its status column while editing", async (state, retrying, label, color) => {
    const store = useControllerStore();
    store.runtime.data!.dhcp_relay = state ? [{ interface: "lab0", state, retrying }] : [];
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    await wrapper.get('button[aria-label="Edit DHCP relay lab0"]').trigger("click");
    const cells = wrapper.findAll("tbody tr")[0]!.findAll("td");
    expect(cells).toHaveLength(7);
    expect(cells[1]!.findComponent({ name: "VTextField" }).exists()).toBe(true);
    expect(cells[2]!.text()).toBe(label);
    if (label === "-") expect(cells[2]!.find(".status-chip").exists()).toBe(false);
    else expect(cells[2]!.get(".status-chip").attributes("data-color")).toBe(color);
    expect(cells[3]!.findComponent(stubs.VSwitch).exists()).toBe(true);
  });
  it("spans all DHCP relay columns when no interfaces are available", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces = [];
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    expect(wrapper.get("tbody td").attributes("colspan")).toBe("7");
    expect(wrapper.get("tbody td").text()).toBe("No interface records available.");
  });
  it("edits DHCP relay servers inline and toggles it without a dialog, preserving the interface", async () => {
    const store = useControllerStore(), original = structuredClone(config()), submit = vi.spyOn(api, "submitPackage");
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    await wrapper.get('button[aria-label="Edit DHCP relay lab0"]').trigger("click");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    wrapper.findAllComponents({ name: "VTextField" }).find(field => field.attributes("aria-label") === "DHCPv4 relay servers")!.vm.$emit("update:modelValue", "198.51.100.10, 198.51.100.20");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    expect(store.draft?.interfaces[0]?.dhcp_relay).toEqual({ enabled: false, servers: ["198.51.100.10", "198.51.100.20"] });
    wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("aria-label") === "Relay enabled for lab0")!.vm.$emit("update:modelValue", true);
    await flushPromises();
    expect(store.draft?.interfaces[0]).toEqual({ ...original.interfaces[0], dhcp_relay: { enabled: true, servers: ["198.51.100.10", "198.51.100.20"] } });
    expect(store.draft?.routes).toEqual(original.routes);
    expect(store.draft?.firewall).toEqual(original.firewall);
    expect(store.state.data!.desired.interfaces[0]!.dhcp_relay).toEqual(original.interfaces[0]!.dhcp_relay);
    wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("aria-label") === "Relay enabled for lab0")!.vm.$emit("update:modelValue", false);
    await flushPromises();
    expect(store.draft?.interfaces[0]!.dhcp_relay).toEqual({ enabled: false, servers: ["198.51.100.10", "198.51.100.20"] });
    expect(store.draft?.firewall).toEqual(original.firewall);
    expect(submit).not.toHaveBeenCalled();
  });
  it("preserves relay settings when editing interface properties", async () => {
    const store = useControllerStore();
    store.state.data!.desired.interfaces[0]!.kind = "ethernet";
    store.state.data!.desired.interfaces[0]!.dhcp_relay = { enabled: true, servers: ["198.51.100.10"] };
    const wrapper = await render(InterfacesView, "/interfaces");
    await wrapper.get('button[aria-label="Edit / stage"]').trigger("click");
    wrapper.findAllComponents(FieldInput).find(field => field.props("field").key === "mtu")!.vm.$emit("update:modelValue", 1450);
    await flushPromises();
    await wrapper.getComponent(PhysicalInterfaceEditor).get("form").trigger("submit");
    expect(store.draft?.interfaces[0]!.dhcp_relay).toEqual({ enabled: true, servers: ["198.51.100.10"] });
  });
  it.each(["invalid-server", "missing-ipv4", "dhcp-client"])("rejects %s in the inline relay controls without staging", async scenario => {
    const store = useControllerStore();
    if (scenario !== "invalid-server") {
      store.state.data!.desired.interfaces[0]!.addresses = [];
      store.state.data!.desired.interfaces[0]!.dhcp_relay = { enabled: false, servers: ["198.51.100.10"] };
    }
    if (scenario === "dhcp-client") store.state.data!.desired.dhcp_clients = { lab0: { client_id: "", hostname: "", route_metric: 0, use_mtu: false, use_domains: "no" } };
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    if (scenario === "invalid-server") {
      await wrapper.get('button[aria-label="Edit DHCP relay lab0"]').trigger("click");
      wrapper.findAllComponents({ name: "VTextField" }).find(field => field.attributes("aria-label") === "DHCPv4 relay servers")!.vm.$emit("update:modelValue", "127.0.0.1");
      await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Save")!.trigger("click");
    } else {
      wrapper.findAllComponents(stubs.VSwitch).find(item => item.attributes("aria-label") === "Relay enabled for lab0")!.vm.$emit("update:modelValue", true);
      await flushPromises();
    }
    expect(store.draft).toBeNull();
    expect(wrapper.get('[role="alert"]').text()).not.toBe("");
  });
  it("discards inline relay input on cancel without staging", async () => {
    const store = useControllerStore();
    const wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    await wrapper.get('button[aria-label="Edit DHCP relay lab0"]').trigger("click");
    wrapper.findAllComponents({ name: "VTextField" }).find(field => field.attributes("aria-label") === "DHCPv4 relay servers")!.vm.$emit("update:modelValue", "198.51.100.10");
    await flushPromises();
    await wrapper.findAll("button").find(button => button.text() === "Cancel")!.trigger("click");
    expect(wrapper.findAll("button").some(button => button.text() === "Save")).toBe(false);
    expect(store.draft).toBeNull();
  });
  it("blocks relay edits when the controller becomes read-only", async () => {
    const store = useControllerStore(), wrapper = await render(DHCPRelayView, "/services/dhcp-relay");
    store.connected = false; await flushPromises();
    expect(wrapper.get('button[aria-label="Edit DHCP relay lab0"]').attributes("disabled")).toBeDefined();
    expect(wrapper.findAllComponents(stubs.VSwitch).every(item => item.props("disabled") === true)).toBe(true);
    expect(store.draft).toBeNull();
  });
  it("requires explicit repair and shows permissions from pending settings, not draft", async () => {
    const store = useControllerStore(), pending = transaction();
    pending.candidate.softflowd[0]!.enabled = true; pending.candidate.interfaces[0]!.dhcp_relay.enabled = true;
    store.transactions.data = { [pending.id]: pending };
    store.draft = config();
    const repair = vi.spyOn(store, "reconcile").mockRejectedValue(new Error("HTTP 403: interfaces.write required"));
    const wrapper = mount(ServiceRepair, { props: { service: "dhcp-relay" }, global: { stubs } });
    expect(repair).not.toHaveBeenCalled();
    await wrapper.findAll("button").find(button => button.text() === "Reconcile all managed services")!.trigger("click");
    expect(wrapper.text()).toContain("softflowd.write");
    await wrapper.findAll("button").find(button => button.text() === "Reconcile all services")!.trigger("click"); await flushPromises();
    expect(repair).toHaveBeenCalledWith("dhcp-relay");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true); expect(wrapper.text()).toContain("HTTP 403");
  });
});
