import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConnectionStatus from "@/components/layout/ConnectionStatus.vue";
import ConnectionBubble from "@/components/layout/ConnectionBubble.vue";
import ApplyConfigurationDialog from "@/components/feature/ApplyConfigurationDialog.vue";
import SafetyBanner from "@/components/layout/SafetyBanner.vue";
import TransactionActions from "@/components/feature/TransactionActions.vue";
import { useControllerStore } from "@/stores/controller";
import { config, state, transaction, monitor, runtime, processHealthSnapshot, software } from "../fixtures";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
const box = { template: "<div><slot /></div>" };
const stubs = {
  VIcon: { template: "<span />" },
  VBtn: { props: ["disabled", "to"], template: '<button :disabled="disabled" :data-to="to"><slot name="prepend" /><slot /></button>' },
  VDialog: { props: ["modelValue"], template: '<div v-if="modelValue" role="dialog"><slot /></div>' },
  VCard: box, VCardText: box, VCardActions: box, VAlert: box,
  VMenu: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' },
  VList: box, VListItem: { props: ["title", "disabled"], template: '<button :disabled="disabled">{{ title }}</button>' },
  VCheckbox: {
    props: ["modelValue", "label"], emits: ["update:modelValue"],
    template: '<label>{{ label }}<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" /></label>',
  },
  VTextField: true, ConfigDiff: true,
};
beforeEach(() => {
  setActivePinia(createPinia()); push.mockReset();
  const store = useControllerStore();
  store.connected = true; store.state.data = state(); store.state.stale = false; store.state.lastSuccess = Date.now();
  store.transactions.data = {}; store.transactions.stale = false;
});
function stageDraft(drop = false, inputDrop = false): void {
  const draft = config(); draft.routes[0]!.metric = 42;
  if (drop) draft.firewall.policy = "drop";
  if (inputDrop) draft.firewall.input = { policy: "drop", interfaces: [] };
  useControllerStore().stage(draft);
}
function status() {
  return mount(ConnectionStatus, { global: { stubs: { ...stubs, ApplyConfigurationDialog: true }, directives: { tooltip: () => {} } } });
}
function saveDialog() {
  return mount(ApplyConfigurationDialog, { props: { modelValue: true }, global: { stubs } });
}
describe("navbar firewall status", () => {
  it("labels degraded health without hiding failures or blocking the configuration control", async () => {
    const store = useControllerStore(), snapshot = processHealthSnapshot();
    snapshot.process_health.status = "degraded"; snapshot.process_health.healthy = null;
    store.platform.data = snapshot; store.platform.stale = false; store.platform.lastSuccess = Date.now();
    stageDraft();
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    const configuration = status();
    try {
      expect(wrapper.text()).toContain("Process health: Degraded");
      expect(wrapper.text()).not.toContain("Unknown (degraded)");
      expect(wrapper.get(".connection-bubble").attributes("aria-label")).toBe("Issues");
      expect(wrapper.get('[aria-label="Active alerts"]').text()).toContain("NTP worker is unavailable");
      expect(wrapper.text()).toContain("Recovering");
      expect(configuration.get('[aria-label="Save configuration"]').attributes("disabled")).toBeUndefined();
      expect(store.readOnlyReason).toBe("");
      expect(store.canApply).toBe(true);
      store.platform.stale = true; await flushPromises();
      expect(wrapper.text()).toContain("Process health: Unknown");
      expect(wrapper.get('[aria-label="Active alerts"]').text()).toContain("NTP worker is unavailable");
      expect(store.canApply).toBe(true);
    } finally { wrapper.unmount(); configuration.unmount(); }
  });
  it("consolidates backend health alerts in the fixed-size issue panel without health write locks", async () => {
    const store = useControllerStore();
    const alert = { id: "ntp:warning", component: "appliance_services", resource: "ntp", severity: "warning", code: "future_code", message: "Upstream unavailable", retrying: true, first_seen_at: "2026-10-27T01:02:03.987Z", last_seen_at: null };
    store.platform.data = { process_health: { status: "healthy", healthy: true, stale: false, collected_at: "2026-10-27T01:02:03.987Z", components: [] }, active_alerts: [alert, alert] };
    store.platform.stale = false;
    store.platform.lastSuccess = Date.now();
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    expect(wrapper.get(".connection-bubble").text()).toBe("");
    expect(wrapper.get(".connection-bubble").attributes("size")).toBe("40");
    expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    expect(wrapper.get('[aria-label="Active alerts"]').findAll("li")).toHaveLength(1);
    expect(wrapper.text()).toContain("First seen (UTC): 2026-10-27 01:02:03");
    expect(wrapper.text()).toContain("Last seen (UTC): Unavailable");
    expect(store.readOnlyReason).toBe("");
    store.platform.data = { ...store.platform.data, active_alerts: [] }; await flushPromises();
    expect(wrapper.find('[aria-label="Active alerts"]').exists()).toBe(false);
    wrapper.unmount();
  });
  it("shows current service failures alongside retained alerts when aggregate health expires", async () => {
    const store = useControllerStore();
    vi.useFakeTimers();
    store.platform.data = {
      process_health: { status: "healthy", healthy: true, stale: false, collected_at: "2026-10-27T01:02:03.987Z", components: [] },
      active_alerts: [{ id: "ntp:warning", component: "appliance_services", resource: "ntp", severity: "warning", code: "sample_unavailable", message: "NTP sample unavailable", retrying: false, first_seen_at: null, last_seen_at: null }],
    };
    store.platform.stale = false; store.platform.lastSuccess = Date.now();
    store.runtime.data = { ...runtime(), appliance_services: [{ name: "syslog", scope: "host", state: "running", destination_errors: ["Collector unavailable"] }] };
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    try {
      expect(wrapper.text()).toContain("Process health: Healthy");
      expect(wrapper.find('[aria-label="Service issues"]').exists()).toBe(false);
      expect(wrapper.text()).not.toContain("No active alerts.");
      await vi.advanceTimersByTimeAsync(15000); await flushPromises();
      expect(wrapper.text()).toContain("Process health: Unknown");
      expect(wrapper.text()).toContain("Stale last-known data");
      expect(wrapper.get('[aria-label="Active alerts"]').text()).toContain("NTP sample unavailable");
      expect(wrapper.get('[aria-label="Service issues"]').text()).toContain("Collector unavailable");
      expect(store.readOnlyReason).toBe("");
    } finally { wrapper.unmount(); store.$dispose(); vi.useRealTimers(); }
  });
  it("consolidates legacy service errors without adding page banners", () => {
    const store = useControllerStore();
    store.runtime.data = { ...runtime(), error: "Observation failed", appliance_services: [{
      name: "syslog", scope: "host", state: "running", destination_errors: ["Collector unavailable"], failed_deliveries: "3",
    }], dhcp_relay: [{ interface: "lab0", state: "exited", error: "Relay exited" }] };
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    expect(wrapper.get('[aria-label="Service issues"]').text()).toContain("Collector unavailable");
    expect(wrapper.get('[aria-label="Service issues"]').text()).toContain("3 missed destination deliveries");
    expect(wrapper.get('[aria-label="Service issues"]').text()).toContain("Relay exited");
    expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    expect(wrapper.get(".connection-bubble").text()).toBe("");
    wrapper.unmount();
  });
  it("keeps initial and slow discovery off the page", async () => {
    const store = useControllerStore();
    for (const query of [store.state, store.transactions]) {
      query.data = null; query.lastSuccess = null; query.stale = true; query.loading = true;
    }
    const wrapper = mount(SafetyBanner, { global: { stubs } });
    expect(wrapper.find('[aria-label="Global safety state"]').exists()).toBe(false);
    expect(store.canApply).toBe(false);
    store.state.delayed = true; await flushPromises();
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(wrapper.find('[aria-label="Global safety state"]').exists()).toBe(false);
    expect(wrapper.findComponent({ name: "VAlert" }).exists()).toBe(false);
    expect(wrapper.find("details").exists()).toBe(false);
    store.state.delayed = false; store.state.stale = false; store.transactions.stale = false;
    await flushPromises();
    expect(wrapper.find('[aria-label="Global safety state"]').exists()).toBe(false);
    wrapper.unmount();
  });
  it("moves failed discovery into the connection bubble without weakening write protection", async () => {
    const store = useControllerStore();
    store.state.error = "Observation read failed"; store.state.stale = true;
    store.transactions.error = "Commit discovery failed"; store.transactions.stale = true;
    const refresh = vi.spyOn(store, "refresh").mockResolvedValue();
    const wrapper = mount(SafetyBanner, { global: { stubs } });
    const bubble = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    expect(wrapper.find('[aria-label="Global safety state"]').exists()).toBe(false);
    expect(bubble.get(".connection-bubble").text()).toBe("");
    expect(bubble.get(".connection-bubble").attributes("aria-label")).toBe("Read failed");
    expect(bubble.get(".connection-bubble").attributes("size")).toBe("40");
    expect(bubble.text()).toContain("Observation read failed"); expect(bubble.text()).toContain("Commit discovery failed");
    expect(store.canApply).toBe(false);
    await bubble.findAll("button").find(button => button.text() === "Retry")!.trigger("click");
    expect(refresh).toHaveBeenCalledOnce();
    wrapper.unmount(); bubble.unmount();
  });
  it("keeps accessible labels without native titles duplicating the Vuetify tooltips", () => {
    stageDraft();
    const wrapper = status();
    expect(wrapper.get('[aria-label="Save configuration"]').attributes("title")).toBeUndefined();
  });
  it("keeps the revision unchanged while highlighting unsaved changes", async () => {
    const store = useControllerStore(), refresh = vi.spyOn(store, "refresh").mockResolvedValue();
    store.state.data = { ...state(), revision: "2026.10.29.75" };
    const wrapper = status();
    expect(wrapper.find('[aria-label="Connected"]').exists()).toBe(false);
    expect(wrapper.findAll("button")).toHaveLength(1);
    expect(wrapper.get('[aria-label="Save configuration"]').attributes("data-to")).toBe("/config/changes");
    const button = wrapper.get('[aria-label="Save configuration"]');
    expect(button.get(".config-revision").text()).toBe("R2026.10.29.75");
    expect(button.attributes("color")).toBeUndefined();
    expect(button.find(".config-pending").exists()).toBe(false);
    stageDraft();
    await flushPromises();
    expect(button.get(".config-revision").text()).toBe("R2026.10.29.75");
    expect(button.attributes("color")).toBe("warning");
    expect(button.find(".config-pending").exists()).toBe(true);
    store.draft = null;
    await flushPromises();
    expect(button.get(".config-revision").text()).toBe("R2026.10.29.75");
    expect(button.attributes("color")).toBeUndefined();
    expect(button.find(".config-pending").exists()).toBe(false);
    expect(wrapper.find('[aria-label="Refresh firewall state"]').exists()).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });
  it("shows the saved Netcontrol version below the revision with a larger save icon", async () => {
    const store = useControllerStore(), refresh = vi.spyOn(store, "refresh").mockResolvedValue();
    store.state.data!.desired.software = { ...software(), version: "2026.11.11.4" };
    const wrapper = status(), button = wrapper.get('[aria-label="Save configuration"]');
    expect(button.get(".config-revision").text()).toBe("R2026.10.29.1");
    expect(button.get(".netcontrol-version").text()).toBe("netcontrol 2026.11.11.4");
    expect(button.get(".save-icon").attributes("width")).toBe("24");
    expect(button.get(".save-icon").attributes("fill")).toBe("none");
    expect(button.get(".save-icon").attributes("stroke-width")).toBe("1.5");
    expect(button.get(".save-icon").attributes("aria-hidden")).toBe("true");
    store.draft = { ...config(), software: { ...software(), version: "2026.12.01.1" } };
    await flushPromises();
    expect(button.get(".netcontrol-version").text()).toBe("netcontrol 2026.11.11.4");
    store.state.data = {
      ...store.state.data!,
      desired: { ...store.state.data!.desired, software: { ...software(), version: "2026.11.11.5" } },
    };
    await flushPromises();
    expect(button.get(".netcontrol-version").text()).toBe("netcontrol 2026.11.11.5");
    store.state.data = { ...store.state.data!, desired: config() };
    await flushPromises();
    expect(button.find(".netcontrol-version").exists()).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it("reports unavailable observation separately from a healthy connection", () => {
    useControllerStore().state.error = "Read failed";
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip: () => {} } } });
    expect(wrapper.get('[aria-label="Read failed"]').attributes("color")).toBe("warning");
  });
  it("keeps connection state and disconnect outside the navbar", async () => {
    const tooltip = vi.fn<(element: Element, binding: { value: string }) => void>();
    const wrapper = mount(ConnectionBubble, { global: { stubs, directives: { tooltip } } });
    expect(wrapper.get(".connection-bubble").attributes("aria-label")).toBe("Connected");
    expect(wrapper.get(".connection-bubble").attributes("color")).toBe("success");
    expect(wrapper.get(".connection-bubble").text()).toBe("");
    expect(wrapper.get(".connection-bubble").attributes("icon")).toBe("mdi-lan-connect");
    expect(wrapper.get('.connection-bubble [aria-hidden="true"]').attributes("icon")).toBe("mdi-lan-connect");
    expect(tooltip.mock.calls[0]![1].value).toBe("Connected");
    await wrapper.findAll("button").find(button => button.text() === "Disconnect")!.trigger("click");
    expect(wrapper.emitted("disconnect")).toHaveLength(1);
    const store = useControllerStore();
    store.state.stale = true; await flushPromises();
    expect(wrapper.get(".connection-bubble").attributes("color")).toBe("warning");
    expect(wrapper.get(".connection-bubble").attributes("aria-label")).toBe("Stale");
    store.connected = false; await flushPromises();
    expect(wrapper.get(".connection-bubble").attributes("aria-label")).toBe("Offline");
    expect(wrapper.get(".connection-bubble").attributes("color")).toBe("error");
    expect(wrapper.get(".connection-bubble").attributes("icon")).toBe("mdi-lan-disconnect");
    expect(wrapper.get(".connection-bubble").text()).toBe("");
    expect(tooltip.mock.calls.at(-1)![1].value).toBe("Offline");
    expect(wrapper.findAll("button").some(button => button.text() === "Disconnect")).toBe(false);
  });
  it("does not trigger monitoring reads from the navbar", () => {
    const store = useControllerStore(); store.monitoring = true; store.gatewayMonitoring = true;
    const refresh = vi.spyOn(store, "refresh").mockResolvedValue();
    const statistics = vi.spyOn(store, "refreshStatistics").mockResolvedValue();
    const gateways = vi.spyOn(store, "refreshGatewayStatistics").mockResolvedValue();
    const wrapper = status();
    expect(wrapper.find('[aria-label="Refresh firewall state"]').exists()).toBe(false);
    expect(refresh).not.toHaveBeenCalled(); expect(statistics).not.toHaveBeenCalled(); expect(gateways).not.toHaveBeenCalled();
  });
  it("routes saving to the single review page without mounting another configuration dialog", async () => {
    stageDraft();
    const apply = vi.spyOn(useControllerStore(), "apply"), wrapper = status();
    expect(wrapper.findAll("button")).toHaveLength(1);
    expect(wrapper.get(".config-revision").text()).toBe("R2026.10.29.1");
    expect(wrapper.get('[aria-label="Save configuration"]').attributes("color")).toBe("warning");
    expect(wrapper.get(".save-icon").element.tagName).toBe("svg");
    await wrapper.get('[aria-label="Save configuration"]').trigger("click");
    expect(wrapper.get('[aria-label="Save configuration"]').attributes("data-to")).toBe("/config/changes");
    expect(wrapper.findComponent(ApplyConfigurationDialog).exists()).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });
  it("does not navigate away from unstaged form input through Save", () => {
    stageDraft(); useControllerStore().editorDirty = true;
    expect(status().get('[aria-label="Save configuration"]').attributes("disabled")).toBeDefined();
  });
  it("highlights unstaged input without changing the revision label or enabling navigation", async () => {
    const store = useControllerStore(), wrapper = status();
    store.editorDirty = true;
    await flushPromises();
    const button = wrapper.get('[aria-label="Save configuration"]');
    expect(button.get(".config-revision").text()).toBe("R2026.10.29.1");
    expect(button.attributes("color")).toBe("warning");
    expect(button.find(".config-pending").exists()).toBe(true);
    expect(button.attributes("disabled")).toBeDefined();
    store.editorDirty = false;
    await flushPromises();
    expect(button.find(".config-pending").exists()).toBe(false);
    wrapper.unmount();
  });
});
describe("shared save safety", () => {
  it.each(["rolled_back", "recovery_failed"])("shows complete monitor errors and operator prerequisites for %s without altering the retained draft", async outcome => {
    const store = useControllerStore(), candidate = config(); candidate.gateway_monitors = [monitor()]; store.stage(candidate);
    const before = JSON.stringify(store.draft), base = store.baseRevision;
    const cause = `apply failed: ${"nested cause: ".repeat(400)}gateway probes require explicit allow_gateway_monitoring opt-in; recovery cause retained`;
    const failed = { ...transaction(outcome), candidate, error: cause };
    const apply = vi.spyOn(store, "apply").mockResolvedValue(failed);
    const wrapper = saveDialog();
    try {
      expect(wrapper.find(".monitor-prerequisites").exists()).toBe(false);
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      expect(wrapper.text()).toContain(cause);
      if (outcome === "rolled_back") expect(wrapper.text()).toContain("Changes rolled back.");
      else expect(wrapper.text()).toContain("recovery failed");
      const help = wrapper.get(".monitor-prerequisites");
      expect(help.text()).toContain("--allow-host-services"); expect(help.text()).toContain("--gateway-monitoring");
      expect(help.text()).toContain("no active transaction or upgrade"); expect(help.text()).toContain("refresh committed state and revision");
      expect(JSON.stringify(store.draft)).toBe(before); expect(store.baseRevision).toBe(base);
      expect(apply).toHaveBeenCalledOnce();
    } finally { wrapper.unmount(); }
  });
  it("offers monitor prerequisites for a rejected push but not for an unrelated configuration failure", async () => {
    const store = useControllerStore(), candidate = config(); candidate.gateway_monitors = [monitor()]; store.stage(candidate);
    const apply = vi.spyOn(store, "apply").mockImplementation(async () => { store.actionError = "HTTP 500: native apply failed; previous configuration restored"; return null; });
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      expect(wrapper.find(".monitor-prerequisites").exists()).toBe(true); expect(store.draft).toEqual(candidate);
      store.stage(config()); await flushPromises();
      expect(wrapper.find(".monitor-prerequisites").exists()).toBe(false); expect(apply).toHaveBeenCalledOnce();
    } finally { wrapper.unmount(); }
  });
  it("does not display a separate pending-confirmation banner but retains recovery failures", async () => {
    const store = useControllerStore(), pending = transaction(); store.transactions.data = { [pending.id]: pending };
    store.notice = "Server reports pending_confirmation; only committed is a durable revision.";
    const wrapper = mount(SafetyBanner, { global: { stubs: { ...stubs, JsonPanel: true } } });
    expect(wrapper.findComponent(TransactionActions).exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Server reports pending_confirmation");
    store.transactions.data = { [pending.id]: { ...pending, status: "recovery_failed" } }; await flushPromises();
    expect(wrapper.text()).toContain("Critical: recovery failed"); expect(wrapper.findComponent(TransactionActions).exists()).toBe(true);
    wrapper.unmount();
  });
  it("reads delayed push progress in the open dialog and stops on close", async () => {
    vi.useFakeTimers();
    const store = useControllerStore(), pending = transaction(); stageDraft();
    vi.spyOn(store, "apply").mockResolvedValue({ ...pending, status: "applying" });
    const read = vi.spyOn(store, "readTransactionStatus").mockResolvedValue(pending);
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      expect(wrapper.text()).toContain("applying");
      await vi.advanceTimersByTimeAsync(2000); await flushPromises();
      expect(read).toHaveBeenCalledWith(pending.id);
      expect(wrapper.findAll("button").some(button => button.text() === "Confirm changes")).toBe(true);
      await wrapper.findAll("button").find(button => button.text() === "Close")!.trigger("click"); await flushPromises();
      const count = read.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10000); expect(read).toHaveBeenCalledTimes(count);
    } finally { wrapper.unmount(); vi.useRealTimers(); }
  });
  it("does not turn modeled drift into a push blocker", () => {
    stageDraft(); useControllerStore().state.data!.drift = true;
    const wrapper = saveDialog();
    expect(useControllerStore().applyBlockedReason).toBe("");
    expect(wrapper.text()).not.toContain("Push blocked:");
    expect(wrapper.findAll("button").find(button => button.text() === "Push changes")!.attributes("disabled")).toBeUndefined();
  });
  it("keeps superseded push status reads neutral and continues polling", async () => {
    vi.useFakeTimers(); stageDraft();
    const store = useControllerStore(), pending = transaction();
    vi.spyOn(store, "apply").mockResolvedValue({ ...pending, status: "applying" });
    let finish!: (result: null) => void;
    const read = vi.spyOn(store, "readTransactionStatus")
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue(pending);
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      await vi.advanceTimersByTimeAsync(2000);
      expect(wrapper.find(".push-diagnostic").exists()).toBe(false);
      store.actionError = "Previous action failed";
      finish(null); await flushPromises();
      expect(wrapper.find(".push-diagnostic").exists()).toBe(false);
      await vi.advanceTimersByTimeAsync(2000); await flushPromises();
      expect(read).toHaveBeenCalledTimes(2);
      expect(wrapper.text()).toContain("Changes applied.");
      expect(wrapper.find(".push-diagnostic").exists()).toBe(false);
    } finally { wrapper.unmount(); vi.useRealTimers(); }
  });
  it("shows real push status failures only after the read fails and clears them on recovery", async () => {
    vi.useFakeTimers(); stageDraft();
    const store = useControllerStore(), pending = transaction();
    vi.spyOn(store, "apply").mockResolvedValue({ ...pending, status: "applying" });
    let fail!: (error: Error) => void;
    vi.spyOn(store, "readTransactionStatus")
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
      .mockResolvedValue(pending);
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      await vi.advanceTimersByTimeAsync(2000);
      expect(wrapper.find(".push-diagnostic").exists()).toBe(false);
      fail(new Error("Status unavailable")); await flushPromises();
      expect(wrapper.get(".push-diagnostic").text()).toContain("Status unavailable");
      await vi.advanceTimersByTimeAsync(4000); await flushPromises();
      expect(wrapper.find(".push-diagnostic").exists()).toBe(false);
      expect(wrapper.text()).toContain("Changes applied.");
    } finally { wrapper.unmount(); vi.useRealTimers(); }
  });
  it("pushes and confirms in the same dialog then opens results without a Done step", async () => {
    stageDraft();
    const pending = transaction(), store = useControllerStore();
    const apply = vi.spyOn(store, "apply").mockResolvedValue(pending);
    const confirm = vi.spyOn(store, "lifecycle").mockResolvedValue({ ...pending, status: "committed" });
    const wrapper = saveDialog();
    const action = wrapper.findAll("button").find(button => button.text() === "Push changes")!;
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(action.attributes("disabled")).toBeUndefined();
    await action.trigger("click"); await flushPromises();
    expect(apply).toHaveBeenCalledWith(120, "");
    expect(push).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
    expect(wrapper.findAll('[role="dialog"]')).toHaveLength(1);
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
    const confirmation = wrapper.findAll("button").find(button => button.text() === "Confirm changes")!;
    await confirmation.trigger("click"); await flushPromises();
    expect(confirm).toHaveBeenCalledWith(pending.id, "confirm");
    expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
    expect(push).toHaveBeenCalledWith(`/config/commits/${pending.id}`);
    expect(push).toHaveBeenCalledOnce();
    await wrapper.setProps({ modelValue: false });
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    wrapper.unmount();
  });
  it("shows progress rather than a push blocker while the submitted draft is being settled", async () => {
    stageDraft();
    const store = useControllerStore(), committed = { ...transaction(), status: "committed" };
    let finish!: (result: typeof committed) => void;
    const apply = vi.spyOn(store, "apply").mockImplementation(() => new Promise(resolve => {
      finish = resolve;
      store.busy = true;
      store.state.stale = true;
    }));
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click");
      expect(wrapper.get('[role="status"]').text()).toBe("Pushing changes...");
      expect(wrapper.text()).not.toContain("Push blocked:");
      expect(wrapper.findAll("button")).toHaveLength(0);
      store.draft = null; store.baseline = null; store.baseRevision = null;
      store.state.stale = false; store.busy = false;
      await flushPromises();
      expect(wrapper.text()).not.toContain("Push blocked:");
      expect(wrapper.text()).not.toContain("No changes to apply.");
      finish(committed);
      await flushPromises();
      expect(apply).toHaveBeenCalledOnce();
      expect(wrapper.text()).not.toContain("Push blocked:");
      expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
      expect(push).toHaveBeenCalledWith(`/config/commits/${committed.id}`);
    } finally { wrapper.unmount(); }
  });
  it("treats an empty draft as a neutral state rather than a blocked push", () => {
    const wrapper = saveDialog();
    try {
      expect(wrapper.get('[role="status"]').text()).toBe("No changes to apply.");
      expect(wrapper.text()).not.toContain("Push blocked:");
      expect(wrapper.findAll("button").find(button => button.text() === "Push changes")!.attributes("disabled")).toBeDefined();
    } finally { wrapper.unmount(); }
  });
  it("retains actionable push blockers before submission", () => {
    stageDraft();
    useControllerStore().state.error = "Backend unavailable";
    const wrapper = saveDialog();
    try {
      expect(wrapper.text()).toContain("Push blocked: Unable to check the current firewall configuration: Backend unavailable");
    } finally { wrapper.unmount(); }
  });
  it("links a frozen accepted push to its transaction without retrying or confirming", async () => {
    stageDraft();
    const store = useControllerStore();
    const apply = vi.spyOn(store, "apply").mockImplementation(async () => {
      store.submitted = { config: store.draft!, id: "tx-test" };
      store.uncertain = { operation: "Apply package", id: "tx-test", priorIDs: [], base: state().revision, startedAt: "2026-10-30T16:00:00Z" };
      store.actionError = "The backend did not preserve the requested rule ownership labels.";
      return null;
    });
    const lifecycle = vi.spyOn(store, "lifecycle"), wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      const review = wrapper.findAll("button").find(button => button.text() === "Review transaction")!;
      expect(review.attributes("data-to")).toBe("/config/commits/tx-test");
      expect(wrapper.findAll("button").find(button => button.text() === "Push changes")!.attributes("disabled")).toBeDefined();
      await review.trigger("click");
      expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
      expect(store.uncertain?.id).toBe("tx-test");
      expect(apply).toHaveBeenCalledOnce(); expect(lifecycle).not.toHaveBeenCalled();
    } finally { wrapper.unmount(); }
  });
  it("opens results when a delayed status read verifies that the push committed", async () => {
    vi.useFakeTimers(); stageDraft();
    const pending = transaction(), store = useControllerStore();
    vi.spyOn(store, "apply").mockResolvedValue({ ...pending, status: "applying" });
    const read = vi.spyOn(store, "readTransactionStatus").mockResolvedValue({ ...pending, status: "committed" });
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      expect(push).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2000); await flushPromises();
      expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
      expect(push).toHaveBeenCalledExactlyOnceWith(`/config/commits/${pending.id}`);
      await vi.advanceTimersByTimeAsync(10000); expect(read).toHaveBeenCalledOnce();
    } finally { wrapper.unmount(); vi.useRealTimers(); }
  });
  it("finishes results navigation before closing and does not start duplicate navigation", async () => {
    stageDraft();
    const store = useControllerStore(), committed = transaction("committed");
    let finish!: () => void;
    push.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    vi.spyOn(store, "apply").mockResolvedValue(committed);
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      expect(push).toHaveBeenCalledExactlyOnceWith(`/config/commits/${committed.id}`);
      expect(wrapper.emitted("update:modelValue")).toBeUndefined();
      store.busy = true; await flushPromises();
      store.busy = false; await flushPromises();
      expect(push).toHaveBeenCalledTimes(1);
      finish(); await flushPromises();
      expect(wrapper.emitted("update:modelValue")).toContainEqual([false]);
    } finally { wrapper.unmount(); }
  });
  it("keeps an unsuccessful confirmation in the dialog without navigating to results", async () => {
    stageDraft();
    const pending = transaction(), store = useControllerStore();
    vi.spyOn(store, "apply").mockResolvedValue(pending);
    vi.spyOn(store, "lifecycle").mockImplementation(async () => { store.actionError = "Confirmation outcome is uncertain"; return null; });
    const wrapper = saveDialog();
    try {
      await wrapper.findAll("button").find(button => button.text() === "Push changes")!.trigger("click"); await flushPromises();
      await wrapper.findAll("button").find(button => button.text() === "Confirm changes")!.trigger("click"); await flushPromises();
      expect(wrapper.text()).toContain("Confirmation outcome is uncertain");
      expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
      expect(push).not.toHaveBeenCalled();
      expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    } finally { wrapper.unmount(); }
  });
  it("does not save over unstaged form input", async () => {
    stageDraft();
    useControllerStore().editorDirty = true;
    const apply = vi.spyOn(useControllerStore(), "apply"), wrapper = saveDialog();
    expect(wrapper.text()).toContain("unstaged form input");
    const action = wrapper.findAll("button").find(button => button.text() === "Push changes")!;
    expect(action.attributes("disabled")).toBeDefined();
    await action.trigger("click");
    expect(apply).not.toHaveBeenCalled();
  });
  it.each(["forwarding", "input"])("does not show a generic warning for %s default-drop settings", async scope => {
    stageDraft(scope === "forwarding", scope === "input");
    const apply = vi.spyOn(useControllerStore(), "apply").mockResolvedValue(transaction());
    const wrapper = saveDialog();
    const action = wrapper.findAll("button").find(button => button.text() === "Push changes")!;
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("These drop rules may block access to the firewall.");
    expect(action.attributes("disabled")).toBeUndefined();
    expect(apply).not.toHaveBeenCalled();
    await action.trigger("click"); await flushPromises();
    expect(apply).toHaveBeenCalledWith(120, "");
  });
});