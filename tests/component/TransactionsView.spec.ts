import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TransactionsView from "@/views/TransactionsView.vue";
import { useControllerStore } from "@/stores/controller";
import * as api from "@/services/netcontrol";
import type { TransactionPage } from "@/types/domain";
import { transaction, transactionSummary } from "../fixtures";

const stubs = {
  VTable: { template: "<table><slot /></table>" },
  VBtn: { props: ["disabled"], template: '<button :disabled="disabled"><slot /></button>' },
  VTextField: { props: ["modelValue"], emits: ["update:modelValue"], template: '<input aria-label="Filter commit text" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">' },
  VSelect: true, RouterLink: { template: "<a><slot /></a>" }, VProgressLinear: true,
};
let wrapper: ReturnType<typeof mount>;
beforeEach(() => { setActivePinia(createPinia()); vi.spyOn(api, "getTransactionPage"); });
afterEach(() => { wrapper?.unmount(); useControllerStore().$dispose(); vi.restoreAllMocks(); });
const row = (id: string) => transactionSummary({ ...transaction("committed"), id });
describe("compact commit history", () => {
  it("uses server cursors, resets them when filtering and never fetches snapshots", async () => {
    const details = vi.spyOn(api, "getTransaction");
    vi.mocked(api.getTransactionPage)
      .mockResolvedValueOnce({ transactions: [row("new")], next_cursor: "opaque-next" })
      .mockResolvedValueOnce({ transactions: [row("old")], next_cursor: null })
      .mockResolvedValueOnce({ transactions: [row("new")], next_cursor: "opaque-next" })
      .mockResolvedValueOnce({ transactions: [row("match")], next_cursor: null });
    wrapper = mount(TransactionsView, { global: { stubs } }); await flushPromises();
    expect(wrapper.get("tbody").text()).toContain("new");
    await wrapper.findAll("button").find(button => button.text() === "Next")!.trigger("click"); await flushPromises();
    expect(api.getTransactionPage).toHaveBeenNthCalledWith(2, { limit: 20, cursor: "opaque-next" }, expect.any(AbortSignal));
    expect(wrapper.get("tbody").text()).toContain("old");
    await wrapper.findAll("button").find(button => button.text() === "Previous")!.trigger("click"); await flushPromises();
    await wrapper.get("input").setValue("match"); await flushPromises();
    expect(api.getTransactionPage).toHaveBeenLastCalledWith({ limit: 20, q: "match" }, expect.any(AbortSignal));
    expect(wrapper.get("tbody").text()).toContain("match");
    expect(details).not.toHaveBeenCalled();
  });
  it.each(["success", "failure"])("keeps the initial pending read neutral until %s", async outcome => {
    let resolve!: (value: TransactionPage) => void, reject!: (error: Error) => void;
    vi.mocked(api.getTransactionPage).mockImplementation(() => new Promise((yes, no) => { resolve = yes; reject = no; }));
    wrapper = mount(TransactionsView, { global: { stubs } }); await flushPromises();
    expect(wrapper.text()).not.toContain("No matching"); expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    if (outcome === "success") resolve({ transactions: [], next_cursor: null });
    else reject(new Error("History unavailable"));
    await flushPromises();
    if (outcome === "success") expect(wrapper.text()).toContain("No matching commit records.");
    else { expect(wrapper.text()).toContain("History unavailable"); expect(wrapper.text()).not.toContain("No matching"); }
  });
  it("ignores an older filter response arriving after the current response", async () => {
    let finish!: (value: TransactionPage) => void;
    vi.mocked(api.getTransactionPage)
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ transactions: [row("current")], next_cursor: null });
    wrapper = mount(TransactionsView, { global: { stubs } });
    await useControllerStore().refreshTransactionHistory({ q: "current" }); await flushPromises();
    finish({ transactions: [row("outdated")], next_cursor: null }); await flushPromises();
    expect(wrapper.get("tbody").text()).toContain("current");
    expect(wrapper.get("tbody").text()).not.toContain("outdated");
  });
});
