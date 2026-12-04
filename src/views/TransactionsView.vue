<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useTimestamps } from "@/composables/useTimestamps";
import { useControllerStore } from "@/stores/controller";
import DatasetStatus from "@/components/base/DatasetStatus.vue";
import { knownStatuses } from "@/types/domain";
const { formatTimestamp, timeZone } = useTimestamps();
const store = useControllerStore();
const search = ref(""), status = ref("All"), page = ref(1);
const cursors = ref<Array<string | undefined>>([undefined]);
const records = computed(() => store.transactionHistory.data?.transactions ?? []);
const nextCursor = computed(() => store.transactionHistory.data?.next_cursor);
const hasMultiplePages = computed(() => page.value > 1 || Boolean(nextCursor.value));
function read(): void {
  void store.refreshTransactionHistory({
    ...(cursors.value[page.value - 1] ? { cursor: cursors.value[page.value - 1] } : {}),
    ...(status.value !== "All" ? { status: status.value } : {}),
    ...(search.value.trim() ? { q: search.value } : {}),
  });
}
watch([search, status, () => store.transactionHistoryGeneration], () => {
  cursors.value = [undefined]; page.value = 1; read();
}, { immediate: true });
function next(): void {
  if (!nextCursor.value || store.transactionHistory.loading || store.transactionHistory.stale) return;
  cursors.value[page.value] = nextCursor.value; page.value++; read();
}
function previous(): void {
  if (page.value <= 1 || store.transactionHistory.loading) return;
  page.value--; read();
}
</script>
<template>
  <section aria-label="Commits">
    <DatasetStatus
      :query="store.transactionHistory"
      label="Independent commit discovery"
    />
    <div
      v-if="hasMultiplePages || search || status !== 'All'"
      class="filter-grid"
    >
      <v-text-field
        v-model="search"
        label="Filter commit text"
      />
      <v-select
        v-model="status"
        :items="['All', ...knownStatuses]"
        label="Server status"
      />
    </div>
    <v-table>
      <thead>
        <tr>
          <th>Commit</th><th>Status</th><th>Description</th>
          <th class="text-no-wrap">
            Submitted ({{ timeZone }})
          </th>
          <th class="text-no-wrap">
            Base revision
          </th>
          <th>Deadline ({{ timeZone }})</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="item in records"
          :key="item.id"
        >
          <td>
            <router-link
              class="mono text-no-wrap"
              :to="`/config/commits/${encodeURIComponent(item.id)}`"
            >
              {{ item.id }}
            </router-link>
          </td>
          <td class="text-no-wrap">
            {{ item.status.replaceAll("_", " ") }}
          </td>
          <td :title="item.actor">
            {{ item.actor === "system-conntrack-ownership" ? "Automatic conntrack settings" : item.description || "—" }}
          </td>
          <td class="text-no-wrap">
            {{ formatTimestamp(item.submitted_at, "—") }}
          </td>
          <td class="mono text-no-wrap">
            {{ item.base_revision }}
          </td>
          <td>{{ item.status === "pending_confirmation" && item.confirmation_deadline !== null ? formatTimestamp(item.confirmation_deadline) : "—" }}</td>
        </tr><tr v-if="!records.length && !store.transactionHistory.loading && !store.transactionHistory.error">
          <td colspan="6">
            No matching commit records.
          </td>
        </tr>
      </tbody>
    </v-table>
    <div
      v-if="hasMultiplePages"
      class="d-flex justify-end ga-2 mt-3"
    >
      <v-btn
        variant="text"
        :disabled="page <= 1 || store.transactionHistory.loading"
        @click="previous"
      >
        Previous
      </v-btn>
      <v-btn
        variant="text"
        :disabled="!nextCursor || store.transactionHistory.loading || store.transactionHistory.stale"
        @click="next"
      >
        Next
      </v-btn>
    </div>
  </section>
</template>
