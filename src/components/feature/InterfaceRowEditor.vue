<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import FieldInput from "@/components/base/FieldInput.vue";
import { record, type Field } from "@/types/forms";
import { useControllerStore } from "@/stores/controller";

const props = defineProps<{
  form: Record<string, unknown>;
  fields: Field[];
  columns: number;
  errors: Record<string, string[]>;
  error: string;
  disabled: boolean;
  renaming: boolean;
  renameImpacts: string[];
  acknowledged: boolean;
  loopbacks?: boolean;
}>();
const emit = defineEmits<{
  change: [key: string, value: unknown];
  cancel: [];
  stage: [];
  "update:acknowledged": [value: boolean];
}>();
const row = ref<HTMLTableRowElement | null>(null);
const store = useControllerStore();
onMounted(() => {
  row.value?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  row.value?.querySelector("input")?.focus();
});
const inputs = computed(() => {
  if (props.loopbacks) return [
    props.fields.find(field => field.key === "name"),
    props.fields.find(field => field.key === "role"),
    { key: "up", label: "Admin state", kind: "switch" as const },
    props.fields.find(field => field.key === "mtu"),
    { key: "addresses", label: "IPv4 addresses / prefixes", kind: "text" as const },
  ].filter((field): field is Field => field !== undefined)
    .map(field => field.key === "role" ? { ...field, label: "Role" } : field);
  const vlan = props.fields.find(field => field.key === "vlan")?.fields ?? [];
  return [
    props.fields.find(field => field.key === "name"),
    vlan.find(field => field.key === "id"),
    { key: "up", label: "Admin state", kind: "switch" as const },
    props.fields.find(field => field.key === "mtu"),
    vlan.find(field => field.key === "parent"),
    { key: "addresses", label: "IPv4 addresses / prefixes", kind: "text" as const },
  ].filter((field): field is Field => field !== undefined);
});
const addresses = computed(() => Array.isArray(props.form.addresses) ? props.form.addresses.map(String) : []);
const ipv4Error = ref("");
const dhcpAddress = computed(() => store.state.data?.desired.dhcp_clients?.[String(props.form.name)]
  ? store.runtime.data?.dhcp_clients?.leases[String(props.form.name)]?.address ?? "DHCP" : "DHCP");
function changeMode(value: string): void {
  if (props.disabled) return;
  ipv4Error.value = "";
  emit("change", "address_mode", value);
  if (value === "dhcp") emit("change", "addresses", addresses.value.filter(address => address.includes(":")));
}
function nested(field: Field): boolean { return field.key === "id" || field.key === "parent"; }
function change(field: Field, value: unknown): void {
  if (props.disabled || field.disabled) return;
  if (field.key === "addresses") {
    if (!props.loopbacks && props.form.address_mode === "dhcp") return;
    const edited = String(value ?? "").split(",").map(address => address.trim()).filter(Boolean);
    ipv4Error.value = edited.some(address => address.includes(":")) ? "Enter IPv4 addresses with prefixes; existing IPv6 settings are preserved separately." : "";
    if (!ipv4Error.value) emit("change", "addresses", [...edited, ...addresses.value.filter(address => address.includes(":"))]);
    return;
  }
  emit("change", nested(field) ? "vlan" : field.key,
    nested(field) ? { ...record(props.form.vlan), [field.key]: value } : value);
}
</script>

<template>
  <tr
    ref="row"
    class="interface-editor-row"
    :aria-label="loopbacks ? 'Loopback editor' : 'VLAN editor'"
    @keydown.esc.prevent="emit('cancel')"
  >
    <td
      v-for="field in inputs"
      :key="field.key"
      :class="{ 'numeric-cell': field.kind === 'number', 'role-cell': field.key === 'role' }"
    >
      <span
        class="compact-cell-label"
        aria-hidden="true"
      >{{ field.label }}</span>
      <div
        v-if="!loopbacks && field.key === 'addresses'"
        class="dhcp-mode mb-2"
      >
        <select
          :value="form.address_mode"
          :disabled="disabled"
          aria-label="IPv4 configuration"
          class="compact-select"
          @change="changeMode(($event.target as HTMLSelectElement).value)"
        >
          <option value="static">
            Static
          </option>
          <option value="dhcp">
            DHCP
          </option>
        </select>
        <label
          v-if="form.address_mode === 'dhcp'"
          class="dhcp-default-route"
          title="Disabling keeps DHCP addressing, DNS and non-default routes. Without another default route, management or Internet access may be lost. Applying can briefly interrupt connectivity."
        >
          <input
            type="checkbox"
            aria-label="Accept DHCP default route"
            :checked="record(form.dhcp_client).use_default_route !== false"
            :disabled="disabled"
            @change="!disabled && emit('change', 'dhcp_client', { ...record(form.dhcp_client), use_default_route: ($event.target as HTMLInputElement).checked })"
          >
          DHCP default route
        </label>
      </div>
      <template v-if="loopbacks && field.key === 'mtu'">
        {{ form.mtu }}
      </template>
      <v-switch
        v-else-if="field.key === 'up'"
        :id="`editor.${field.key}`"
        :model-value="form.up === true"
        aria-label="Admin state"
        :disabled="disabled"
        :error-messages="errors['editor.up']"
        density="compact"
        color="primary"
        hide-details="auto"
        @update:model-value="change(field, Boolean($event))"
      />
      <FieldInput
        v-else
        :field="{ ...field, disabled: disabled || field.disabled || (!loopbacks && field.key === 'addresses' && form.address_mode === 'dhcp') }"
        :model-value="field.key === 'addresses' ? !loopbacks && form.address_mode === 'dhcp' ? dhcpAddress : addresses.filter(address => !address.includes(':')).join(', ') : nested(field) ? record(form.vlan)[field.key] : form[field.key]"
        :path="`editor.${nested(field) ? 'vlan.' : ''}${field.key}`"
        :errors="errors"
        density="compact"
        variant="outlined"
        @update:model-value="change(field, $event)"
      />
    </td>
    <td v-if="loopbacks">
      <span
        class="compact-cell-label"
        aria-hidden="true"
      >Mode</span>
      {{ form.address_mode === "dhcp" ? "DHCP" : "Static" }}
    </td>
    <td :colspan="columns - inputs.length - Number(loopbacks === true)">
      <div class="editor-actions">
        <v-btn
          color="primary"
          size="small"
          :disabled="disabled"
          @click="!ipv4Error && emit('stage')"
        >
          Save
        </v-btn>
        <v-btn
          variant="text"
          size="small"
          @click="emit('cancel')"
        >
          Cancel
        </v-btn>
      </div>
    </td>
  </tr>
  <tr v-if="renaming || error || ipv4Error">
    <td :colspan="columns">
      <div
        v-if="renaming"
        class="py-2"
      >
        <p>Rename is a deletion and creation. References are not automatically rewritten.</p>
        <ul v-if="renameImpacts.length">
          <li
            v-for="impact in renameImpacts"
            :key="impact"
          >
            {{ impact }}
          </li>
        </ul>
        <v-checkbox
          :model-value="acknowledged"
          label="I reviewed rename dependencies and will explicitly stage all reference changes."
          :disabled="disabled"
          hide-details
          @update:model-value="emit('update:acknowledged', Boolean($event))"
        />
      </div>
      <p
        v-if="error || ipv4Error"
        role="alert"
        class="text-error py-2"
      >
        {{ ipv4Error || Object.values(errors).flat().join('; ') || error }}
      </p>
    </td>
  </tr>
</template>

<style scoped>
.interface-editor-row > td { padding-top: 8px; padding-bottom: 8px; }
.compact-cell-label { display: none; }
.editor-actions { display: flex; flex-direction: column; gap: 4px; }
.interface-editor-row :deep(.v-input) { width: 100%; min-width: 0; }
.interface-editor-row :deep(.v-field__input) { min-width: 0; padding-inline: 8px; font-size: 13px; }
.interface-editor-row :deep(.v-field-label) { font-size: 12px; }
.compact-select { width: 100%; height: 40px; padding: 6px 8px; border: 1px solid rgba(var(--v-theme-on-surface), 0.4); border-radius: 4px; color: inherit; background: rgb(var(--v-theme-surface)); font: inherit; font-size: 13px; appearance: auto; }
.compact-select:disabled { opacity: 0.5; }
.dhcp-mode { display: flex; align-items: center; gap: 8px; }
.dhcp-mode .compact-select { flex: 1; min-width: 70px; }
.dhcp-default-route { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.dhcp-default-route input { flex-shrink: 0; width: 16px; height: 16px; accent-color: rgb(var(--v-theme-primary)); }
@container (max-width: 860px) {
  .editor-actions { flex-direction: row; }
}
</style>
