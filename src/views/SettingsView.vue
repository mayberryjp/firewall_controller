<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useControllerStore } from "@/stores/controller";
import { cloneConfig, ipv6Conflicts, stableJson, validateConfig } from "@/services/configuration";
import { getTimezones, uploadDropExportToken } from "@/services/netcontrol";
import { interfaceChoices } from "@/services/resourceCollections";
import { dropExportTokenSchema, rpfModeSchema, type RpfMode } from "@/types/domain";

const store = useControllerStore();
const selectedConfig = computed(() => store.draft ?? store.state.data?.desired);
const allowICMP = ref(true);
const logDrops = ref(true);
const firewallPolicy = ref<"accept" | "drop">("accept");
const dropExportUrl = ref(""), dropExportToken = ref(""), dropExportError = ref("");
const dropExportSource = ref("");
const dropExportInterfaces = computed(() => {
  const choices = interfaceChoices(selectedConfig.value?.interfaces.filter(link => link.up) ?? []);
  if (dropExportSource.value && !choices.some(choice => choice.value === dropExportSource.value)) {
    choices.push({ title: `${dropExportSource.value} (unavailable)`, value: dropExportSource.value });
  }
  return [{ title: "Automatic routing", value: "" }, ...choices];
});
const saving = ref(false);
let tokenUpload: AbortController | undefined, alive = true;
const rpfMode = ref<RpfMode>("disabled");
const rpfModes = [
  { title: "Disabled", value: "disabled" },
  { title: "Loose", value: "loose" },
  { title: "Strict", value: "strict" },
];
const enableIPv6 = ref(false);
const overrideDhcpDns = ref(true);
const dnsOverrideChanged = ref(false);
const dnsOverrideMixed = computed(() => {
  const values = selectedConfig.value?.interfaces.map(link => selectedConfig.value?.dns?.[link.name]?.override_dhcp_dns !== false) ?? [];
  return values.some(Boolean) && values.some(value => !value);
});
const hostname = ref("");
const domain = ref("");
const timezone = ref<string | null>(null);
const knownTimezones = ref<string[]>([]);
const timezonesLoading = ref(true), timezoneError = ref("");
const timezoneItems = computed(() => timezone.value && !knownTimezones.value.includes(timezone.value) ? [timezone.value, ...knownTimezones.value] : knownTimezones.value);
const error = ref("");
const blocked = computed(() => Boolean(store.readOnlyReason) || !selectedConfig.value || saving.value);
watch(() => selectedConfig.value?.firewall.allow_all_icmp, value => {
  if (value !== undefined) allowICMP.value = value;
}, { immediate: true });
watch(() => selectedConfig.value?.firewall.drop_logging_enabled, value => { logDrops.value = value !== false; }, { immediate: true });
watch(() => selectedConfig.value?.firewall.policy, value => { firewallPolicy.value = value ?? "accept"; }, { immediate: true });
watch(() => selectedConfig.value?.firewall.drop_export?.url, value => { dropExportUrl.value = value ?? ""; }, { immediate: true });
watch(() => selectedConfig.value?.firewall.drop_export?.source_interface, value => { dropExportSource.value = value ?? ""; }, { immediate: true });
watch(() => store.sessionVersion, () => {
  tokenUpload?.abort(); dropExportToken.value = ""; dropExportError.value = "";
});
watch(() => selectedConfig.value?.firewall.rpf_mode, value => { rpfMode.value = value ?? "disabled"; }, { immediate: true });
watch(() => selectedConfig.value?.ipv6_enabled, value => { enableIPv6.value = value === true; }, { immediate: true });
watch(selectedConfig, value => {
  overrideDhcpDns.value = value?.interfaces.every(link => value.dns?.[link.name]?.override_dhcp_dns !== false) ?? true;
  dnsOverrideChanged.value = false;
}, { immediate: true, deep: true });
watch(() => selectedConfig.value?.system, value => {
  hostname.value = value?.hostname ?? ""; domain.value = value?.domain ?? ""; timezone.value = value?.timezone || null;
}, { immediate: true });
const timezoneRequest = new AbortController();
onMounted(async () => {
  try { knownTimezones.value = (await getTimezones(timezoneRequest.signal)).timezones; }
  catch (failure) {
    if (!timezoneRequest.signal.aborted) timezoneError.value = failure instanceof Error ? failure.message : "Unable to load time zones.";
  } finally { timezonesLoading.value = false; }
});
onUnmounted(() => {
  alive = false; timezoneRequest.abort(); tokenUpload?.abort(); dropExportToken.value = "";
});

async function stage(): Promise<void> {
  error.value = ""; dropExportError.value = "";
  if (blocked.value || !selectedConfig.value) {
    error.value = store.readOnlyReason || "Committed configuration is unavailable.";
    return;
  }
  const session = store.sessionVersion, revision = store.state.data?.revision;
  const initial = stableJson(selectedConfig.value);
  saving.value = true;
  try {
    const candidate = cloneConfig(selectedConfig.value);
    candidate.firewall.policy = firewallPolicy.value;
    candidate.ipv6_enabled = enableIPv6.value;
    candidate.firewall.drop_logging_enabled = logDrops.value;
    const url = dropExportUrl.value.trim();
    if (dropExportToken.value && !url) {
      dropExportError.value = "Enter a drop export URL, or clear the token to leave export disabled.";
      return;
    }
    if (url) {
      if (!dropExportToken.value && !candidate.firewall.drop_export?.token_ref) {
        dropExportError.value = "Enter a drop export token.";
        return;
      }
      if (dropExportToken.value) {
        const parsed = dropExportTokenSchema.safeParse(dropExportToken.value);
        if (!parsed.success) {
          dropExportError.value = parsed.error.issues.map(issue => issue.message).join(" ");
          return;
        }
      }
      candidate.firewall.drop_export = {
        url, token_ref: candidate.firewall.drop_export?.token_ref ?? "0".repeat(32),
        ...(dropExportSource.value ? { source_interface: dropExportSource.value } : {}),
      };
    } else delete candidate.firewall.drop_export;
    const exportIssues = validateConfig(candidate).filter(item => item.path.startsWith("firewall.drop_export"));
    if (exportIssues.length) {
      dropExportError.value = exportIssues.map(item => item.message).join(" ");
      return;
    }
    if (!enableIPv6.value) {
      const conflicts = ipv6Conflicts(candidate);
      if (conflicts.length) throw new Error(`Remove IPv6 settings before disabling IPv6: ${conflicts.join(", ")}.`);
    }
    candidate.firewall.allow_all_icmp = allowICMP.value;
    candidate.firewall.rpf_mode = rpfModeSchema.parse(rpfMode.value);
    if (dnsOverrideChanged.value) {
      candidate.dns ??= {};
      for (const link of candidate.interfaces) {
        candidate.dns[link.name] = {
          ...candidate.dns[link.name],
          servers: candidate.dns[link.name]?.servers ?? [],
          domains: candidate.dns[link.name]?.domains ?? [],
          override_dhcp_dns: overrideDhcpDns.value,
        };
      }
    }
    const system = { hostname: hostname.value.trim(), domain: domain.value.trim(), timezone: timezone.value ?? "" };
    if (candidate.system || system.hostname || system.domain || system.timezone) candidate.system = system;
    const issues = validateConfig(candidate).filter(item => item.path.startsWith("system."));
    if (issues.length) throw new Error(issues.map(item => item.message).join(". "));
    if (dropExportToken.value && candidate.firewall.drop_export) {
      tokenUpload = new AbortController();
      try {
        const result = await uploadDropExportToken(dropExportToken.value, tokenUpload.signal);
        if (!alive || tokenUpload.signal.aborted || store.sessionVersion !== session) return;
        candidate.firewall.drop_export.token_ref = result.token_ref;
      } catch (cause) {
        if (alive && !tokenUpload.signal.aborted && store.sessionVersion === session) {
          dropExportError.value = cause instanceof Error ? cause.message : "Unable to upload drop export token.";
        }
        return;
      }
      if (store.readOnlyReason || !store.connected || store.state.data?.revision !== revision ||
          stableJson(selectedConfig.value) !== initial) {
        dropExportError.value = "Configuration changed during token upload. Review the current settings before saving again.";
        return;
      }
    }
    store.stage(candidate);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Unable to save general settings";
  } finally {
    dropExportToken.value = ""; saving.value = false;
  }
}
</script>

<template>
  <section aria-label="General settings">
    <h1 class="text-h6 mb-4">
      General settings
    </h1>
    <v-alert
      v-if="store.readOnlyNotice"
      type="warning"
      variant="tonal"
      class="mb-4"
    >
      {{ store.readOnlyNotice }}
    </v-alert>
    <v-alert
      v-if="error || store.state.error"
      type="error"
      class="mb-4"
    >
      {{ error || store.state.error }}
    </v-alert>
    <form @submit.prevent="stage">
      <div class="settings-head">
        Setting
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-hostname"
          class="setting-name"
        >
          Host name
        </label>
        <div class="setting-control">
          <v-text-field
            id="general-hostname"
            v-model="hostname"
            aria-describedby="general-hostname-description"
            placeholder="Unmanaged"
            :disabled="blocked"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-hostname-description"
            class="setting-desc"
          >
            Lowercase letters, digits and hyphens. Leave empty to stop managing the host name; the current name is kept.
            Host name and time zone are applied at startup and after confirmed changes, not continuously enforced.
            Later external changes are not undone automatically.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-domain"
          class="setting-name"
        >
          Domain name
        </label>
        <div class="setting-control">
          <v-text-field
            id="general-domain"
            v-model="domain"
            aria-describedby="general-domain-description"
            placeholder="example.test"
            :disabled="blocked"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-domain-description"
            class="setting-desc"
          >
            Optional lowercase domain name used to display hostname.domain.
            This is a cosmetic label only; it does not change the host, DNS resolver or search domains.
            Leave empty to remove the domain label.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-timezone"
          class="setting-name"
        >
          Time zone
        </label>
        <div class="setting-control">
          <v-autocomplete
            id="general-timezone"
            v-model="timezone"
            :aria-describedby="!timezonesLoading || timezoneItems.length ? 'general-timezone-description' : undefined"
            :items="timezoneItems"
            placeholder="Unmanaged"
            :disabled="blocked || !timezoneItems.length"
            density="compact"
            hide-details
            clearable
            class="setting-field"
          />
          <p
            v-if="!timezonesLoading || timezoneItems.length"
            id="general-timezone-description"
            class="setting-desc"
          >
            {{ timezoneError ? `The time zone list could not be loaded: ${timezoneError}` : timezoneItems.length ? 'Clear to stop managing the time zone; the current zone is kept. Running processes may keep the previous zone.' : 'The time zone list is unavailable.' }}
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-firewall-policy"
          class="setting-name"
        >
          Default firewall policy
        </label>
        <div class="setting-control">
          <v-select
            id="general-firewall-policy"
            v-model="firewallPolicy"
            :items="['accept', 'drop']"
            aria-label="Default firewall policy"
            aria-describedby="general-firewall-policy-description"
            :disabled="blocked"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-firewall-policy-description"
            class="setting-desc"
          >
            Default for unmatched forwarding traffic. Existing permits and exceptions still apply.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-ipv6"
          class="setting-name"
        >
          Enable IPv6
        </label>
        <div class="setting-control">
          <v-switch
            id="general-ipv6"
            v-model="enableIPv6"
            aria-describedby="general-ipv6-description"
            :disabled="blocked"
            density="compact"
            hide-details
            color="primary"
          />
          <p
            id="general-ipv6-description"
            class="setting-desc"
          >
            Enable IPv6 configuration across the firewall. Remove existing IPv6 settings before disabling.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-icmp"
          class="setting-name"
        >
          Allow all IPv4 ICMP
        </label>
        <div class="setting-control">
          <v-switch
            id="general-icmp"
            v-model="allowICMP"
            aria-describedby="general-icmp-description"
            :disabled="blocked"
            density="compact"
            hide-details
            color="primary"
          />
          <p
            id="general-icmp-description"
            class="setting-desc"
          >
            Allow IPv4 ICMP across all namespace interfaces before input, output and forwarding
            drop rules.
            <template v-if="store.ipv6Enabled">
              ICMPv6 is unchanged.
            </template>
            Disabling removes the exception, not a blanket block.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-dhcp-dns"
          class="setting-name"
        >
          Ignore DHCP-provided DNS servers
        </label>
        <div class="setting-control">
          <v-switch
            id="general-dhcp-dns"
            v-model="overrideDhcpDns"
            :indeterminate="dnsOverrideMixed && !dnsOverrideChanged"
            aria-describedby="general-dhcp-dns-description"
            :disabled="blocked || !selectedConfig?.interfaces.length"
            density="compact"
            hide-details
            color="primary"
            @update:model-value="dnsOverrideChanged = true"
          />
          <p
            id="general-dhcp-dns-description"
            class="setting-desc"
          >
            Apply this choice to all currently configured interfaces when saved.
            When on, use only configured DNS servers; when off, also use DHCP-provided DNS servers.
            Interfaces without configured DNS servers still use DHCP DNS. Search domains are unchanged.
            After adding interfaces, set this choice again and save.
            <template v-if="dnsOverrideMixed && !dnsOverrideChanged">
              Current interfaces have different values. Toggle to choose one value for all.
            </template>
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-drop-logging"
          class="setting-name"
        >
          Log firewall drops
        </label>
        <div class="setting-control">
          <v-switch
            id="general-drop-logging"
            v-model="logDrops"
            aria-label="Log firewall drops"
            aria-describedby="general-drop-logging-description"
            :disabled="blocked"
            density="compact"
            hide-details
            color="primary"
          />
          <p
            id="general-drop-logging-description"
            class="setting-desc"
          >
            Record dropped packets for drop history and Discord alerts. Turning this off keeps
            existing history, firewall protection and rule counters, but new drops are not recorded.
            Turning it back on resumes future capture without backfilling missed drops.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-drop-export-url"
          class="setting-name"
        >
          Drop export URL
        </label>
        <div class="setting-control">
          <v-text-field
            id="general-drop-export-url"
            v-model="dropExportUrl"
            aria-describedby="general-drop-export-url-description"
            placeholder="https://collector.example/v1/firewall/drops"
            autocomplete="off"
            :disabled="blocked"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-drop-export-url-description"
            class="setting-desc"
          >
            Optional receiver for new drops while logging is on. Use HTTPS; HTTP sends the token in plaintext.
            Clear to disable export.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-drop-export-token"
          class="setting-name"
        >
          Drop export token
        </label>
        <div class="setting-control">
          <v-text-field
            id="general-drop-export-token"
            v-model="dropExportToken"
            type="password"
            autocomplete="new-password"
            aria-describedby="general-drop-export-token-description general-drop-export-error"
            :placeholder="selectedConfig?.firewall.drop_export ? 'Leave blank to keep saved token' : 'Bearer token'"
            :disabled="blocked"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-drop-export-token-description"
            class="setting-desc"
          >
            Leave blank to keep the saved token. Delivery is memory-only; outages or restarts may lose drops.
          </p>
          <p
            v-if="dropExportError"
            id="general-drop-export-error"
            role="alert"
            class="text-error text-body-2 mb-0"
          >
            {{ dropExportError }}
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-drop-export-source"
          class="setting-name"
        >
          Drop export source interface
        </label>
        <div class="setting-control">
          <v-select
            id="general-drop-export-source"
            v-model="dropExportSource"
            :items="dropExportInterfaces"
            aria-label="Drop export source interface"
            aria-describedby="general-drop-export-source-description general-drop-export-error"
            :disabled="blocked || !dropExportUrl.trim()"
            density="compact"
            hide-details
            class="setting-field"
          />
          <p
            id="general-drop-export-source-description"
            class="setting-desc"
          >
            Changing source discards pending exports. Selected-interface failures never fall back to WAN.
            DNS is not pinned; NAT may rewrite the source.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="setting-row">
        <label
          for="general-rpf-mode"
          class="setting-name"
        >
          IPv4 reverse-path filtering
        </label>
        <div class="setting-control">
          <v-select
            id="general-rpf-mode"
            v-model="rpfMode"
            :items="rpfModes"
            aria-label="IPv4 reverse-path filtering"
            aria-describedby="general-rpf-mode-description"
            :disabled="blocked"
            density="compact"
            hide-details
          />
          <p
            id="general-rpf-mode-description"
            class="setting-desc"
          >
            Applies to all IPv4 interfaces in the firewall namespace, including WAN.
          </p>
        </div>
      </div>
      <v-divider />
      <div class="d-flex justify-end mt-6">
        <v-btn
          type="submit"
          prepend-icon="mdi-content-save-outline"
          color="primary"
          :disabled="blocked"
        >
          Save
        </v-btn>
      </div>
    </form>
  </section>
</template>

<style scoped>
.settings-head {
  padding: 0 4px 12px;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text-muted);
}

.setting-row {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 24px;
  align-items: start;
  padding: 18px 4px;
}

.setting-name {
  padding-top: 6px;
  font-weight: 700;
  color: var(--text-primary);
}

.setting-control {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.setting-field {
  width: 100%;
  max-width: 360px;
}

.setting-desc {
  margin: 0;
  max-width: 760px;
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--text-muted);
}

@media (max-width: 700px) {
  .setting-row {
    grid-template-columns: 1fr;
    gap: 10px;
    padding: 16px 4px;
  }

  .setting-name {
    padding-top: 0;
  }
}
</style>
