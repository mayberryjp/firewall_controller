import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/services/netcontrol";
import { useControllerStore } from "@/stores/controller";
import { activeTransactionPage, config, state, transaction, transactionSummary } from "../fixtures";

beforeEach(() => {
  setActivePinia(createPinia());
  const store = useControllerStore();
  store.connected = true; store.state.data = state(); store.state.stale = false; store.state.lastSuccess = Date.now();
  store.transactions.data = {}; store.transactions.stale = false;
  vi.spyOn(api, "getActiveTransactions").mockResolvedValue(activeTransactionPage());
  vi.spyOn(api, "getTransaction");
  vi.spyOn(api, "getTransactionStatus");
  vi.spyOn(api, "getTransactionPage").mockResolvedValue({ transactions: [], next_cursor: null });
  vi.spyOn(api, "getState").mockResolvedValue(state());
  vi.spyOn(api, "getRevisions").mockResolvedValue({ revisions: [] });
});
afterEach(() => { useControllerStore().$dispose(); vi.restoreAllMocks(); });

describe("compact transaction discovery", () => {
  it("reuses configuration snapshots while polling active metadata", async () => {
    const store = useControllerStore(), pending = transaction();
    vi.mocked(api.getActiveTransactions).mockResolvedValue(activeTransactionPage({ [pending.id]: pending }));
    vi.mocked(api.getTransaction).mockResolvedValue(pending);
    await store.refreshTransactions();
    await store.refreshTransactions();
    expect(api.getTransaction).toHaveBeenCalledExactlyOnceWith(pending.id, expect.any(AbortSignal));
    expect(api.getTransactionPage).not.toHaveBeenCalled();
    expect(store.activeTransactions).toHaveLength(1);
    expect(store.transactions.data?.[pending.id]?.candidate).toEqual(pending.candidate);
  });
  it("checks a known transaction through terminal status instead of treating an empty active list as success", async () => {
    const store = useControllerStore(), pending = transaction();
    const candidate = config(); candidate.routes[0]!.metric = 42;
    store.stage(candidate); store.submitted = { id: pending.id, config: candidate };
    store.transactions.data = { [pending.id]: { ...pending, candidate } };
    vi.mocked(api.getTransactionStatus).mockRejectedValueOnce(new Error("Status unavailable"));
    await store.refreshTransactions();
    expect(store.submitted?.id).toBe(pending.id); expect(store.draft).toEqual(candidate);
    expect(store.transactions.error).toContain("Status unavailable");
    const committed = transactionSummary({ ...pending, status: "committed" });
    vi.mocked(api.getTransactionStatus).mockResolvedValue(committed);
    vi.mocked(api.getState).mockResolvedValue({ ...state(), desired: candidate, revision: "2026.10.29.2" });
    await store.refreshTransactions();
    expect(store.transactions.data?.[pending.id]?.status).toBe("committed");
    expect(store.submitted).toBeNull(); expect(store.draft).toBeNull();
    expect(api.getTransaction).not.toHaveBeenCalled();
  });
  it("loads a recovery error once and retains it across metadata refreshes", async () => {
    const store = useControllerStore(), pending = transaction();
    store.transactions.data = { [pending.id]: pending };
    const failed = { ...pending, status: "recovery_failed", error: "Rollback failed" };
    vi.mocked(api.getActiveTransactions).mockResolvedValue(activeTransactionPage({ [failed.id]: failed }));
    vi.mocked(api.getTransaction).mockResolvedValue(failed);
    await store.refreshTransactions(); await store.refreshTransactions();
    expect(api.getTransaction).toHaveBeenCalledTimes(1);
    expect(store.activeTransactions[0]?.error).toBe("Rollback failed");
  });
  it("pages possible unknown outcomes beyond the first history page without claiming ownership", async () => {
    const store = useControllerStore(), candidate = config();
    const matched = { ...transaction("committed"), id: "possible-outcome" };
    store.uncertain = { operation: "Apply package", priorIDs: [], base: matched.base_revision, startedAt: new Date().toISOString() };
    store.submitted = { config: candidate };
    vi.mocked(api.getTransactionPage)
      .mockResolvedValueOnce({ transactions: [], next_cursor: "older-records" })
      .mockResolvedValueOnce({ transactions: [transactionSummary(matched)], next_cursor: null });
    vi.mocked(api.getTransaction).mockResolvedValue(matched);
    await store.refreshTransactions();
    expect(api.getTransactionPage).toHaveBeenNthCalledWith(2, { limit: 100, q: matched.base_revision, cursor: "older-records" }, expect.any(AbortSignal));
    expect(store.sortedTransactions.map(item => item.id)).toContain(matched.id);
    expect(store.uncertain?.id).toBeUndefined();
    expect(store.submitted).not.toBeNull();
  });
  it("does not fetch snapshots on repeated known-ID status reads", async () => {
    const store = useControllerStore(), pending = transaction();
    store.transactions.data = { [pending.id]: pending };
    vi.mocked(api.getTransactionStatus).mockResolvedValue(transactionSummary(pending));
    expect((await store.readTransactionStatus(pending.id))?.candidate).toEqual(pending.candidate);
    expect(api.getTransaction).not.toHaveBeenCalled();
  });
  it.each([false, true])("discards a superseded status read without reporting a failure (reject: %s)", async reject => {
    const store = useControllerStore(), pending = transaction();
    let finish!: () => void;
    vi.mocked(api.getTransactionStatus).mockImplementationOnce(() => new Promise((resolve, fail) => {
      finish = () => reject ? fail(new Error("Old connection failed")) : resolve(transactionSummary(pending));
    }));
    const reading = store.readTransactionStatus(pending.id);
    store.disconnect(); store.connected = true;
    finish();
    expect(await reading).toBeNull();
    expect(store.actionError).toBeNull();
    expect(store.transactions.data?.[pending.id]).toBeUndefined();
  });
  it("reports an actual status read failure separately from action errors", async () => {
    const store = useControllerStore();
    store.actionError = "Previous action failed";
    vi.mocked(api.getTransactionStatus).mockRejectedValueOnce(new Error("Status unavailable"));
    await expect(store.readTransactionStatus("tx-test")).rejects.toThrow("Status unavailable");
    expect(store.actionError).toBe("Previous action failed");
  });
});
