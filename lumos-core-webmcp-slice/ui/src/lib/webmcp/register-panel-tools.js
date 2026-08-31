import {
  LUMOS_WEBMCP_TOOL_NAMES,
  registerLumosWebMcpTools,
} from "./lumos-webmcp.js";

function summarizeTask(row) {
  if (!row || typeof row !== "object") return null;
  const title = row.title != null ? String(row.title).trim() : "";
  if (!title) return null;
  return {
    title,
    status: row.status != null ? String(row.status) : "",
    priority: row.priority != null ? String(row.priority) : "",
    when: row.when != null ? String(row.when) : "",
  };
}

function defaultHost() {
  return {
    async listTasks() {
      const host = globalThis.__LUMOS_PANEL_WEBMCP_HOST__;
      if (host && typeof host.listTasks === "function") {
        const rows = await host.listTasks();
        return (Array.isArray(rows) ? rows : []).map(summarizeTask).filter(Boolean);
      }
      return [];
    },
    async proposeTask(opts) {
      const host = globalThis.__LUMOS_PANEL_WEBMCP_HOST__;
      if (host && typeof host.proposeTask === "function") {
        return host.proposeTask(opts);
      }
      return { approved: false, persisted: false, error: "host_unavailable" };
    },
  };
}

function paintStatus(api, registered) {
  const el = document.getElementById("lumos-webmcp-status");
  if (!el) return;
  const n = Array.isArray(registered) ? registered.length : 0;
  el.hidden = false;
  el.dataset.webmcpApi = api || "fallback";
  el.dataset.webmcpCount = String(n);
  el.textContent =
    api && api !== "fallback"
      ? `WebMCP: ${n} tools via ${api}`
      : `WebMCP: ${n} tools (fallback; enable chrome://flags/#enable-webmcp-testing)`;
}

export async function installLumosPanelWebMcp() {
  const installed = await registerLumosWebMcpTools(defaultHost(), globalThis);
  paintStatus(installed.api, installed.registered);
  return installed;
}

export { LUMOS_WEBMCP_TOOL_NAMES };
