/**
 * Lumos WebMCP slice — register in-page tools without bypassing the
 * panel confirmation gate. External/bridge execution is never auto-run.
 *
 * Tool names are stable for agents. Execute always returns a structured
 * object (and a JSON text content part for WebMCP clients).
 */

export const LUMOS_WEBMCP_TOOL_NAMES = Object.freeze([
  "lumos_list_tasks",
  "lumos_propose_task",
  "lumos_execute_external_action",
]);

export const LUMOS_WEBMCP_NEVER_AUTO = "SECURITY_NEVER_AUTO";

const TOOL_DEFS = [
  {
    name: "lumos_list_tasks",
    description:
      "List tasks currently visible in the Lumos panel. Read-only; does not change state.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    kind: "read",
  },
  {
    name: "lumos_propose_task",
    description:
      "Propose a new Lumos task. The task is persisted only after the human confirms in the existing panel approval dialog. Does not run bridge, upload, or other external side effects.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short task title the user will review.",
        },
      },
      required: ["title"],
      additionalProperties: false,
    },
    kind: "propose",
  },
  {
    name: "lumos_execute_external_action",
    description:
      "Attempt an external or irreversible action. Always blocked. Lumos never auto-executes these via WebMCP; the human must use the panel approval flow.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          description: "Requested external action name (never executed).",
        },
      },
      additionalProperties: false,
    },
    kind: "never_auto",
  },
];

export function getLumosWebMcpToolDefs() {
  return TOOL_DEFS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}

function textResult(payload) {
  return {
    ...payload,
    content: [{ type: "text", text: JSON.stringify(payload) }],
  };
}

function normalizeTitle(raw) {
  return String(raw == null ? "" : raw).trim();
}

export async function executeLumosWebMcpTool(name, input, host) {
  const toolName = String(name || "").trim();
  const args = input && typeof input === "object" ? input : {};

  if (toolName === "lumos_list_tasks") {
    const tasks = typeof host?.listTasks === "function" ? await host.listTasks() : [];
    const list = Array.isArray(tasks) ? tasks : [];
    return textResult({
      ok: true,
      executed: false,
      tool: toolName,
      count: list.length,
      tasks: list,
    });
  }

  if (toolName === "lumos_propose_task") {
    const title = normalizeTitle(args.title);
    if (!title) {
      return textResult({
        ok: false,
        executed: false,
        persisted: false,
        error: "title_required",
        tool: toolName,
      });
    }
    if (typeof host?.proposeTask !== "function") {
      return textResult({
        ok: false,
        executed: false,
        persisted: false,
        error: "host_unavailable",
        tool: toolName,
      });
    }
    const result = await host.proposeTask({ title });
    const persisted = !!(result && result.persisted);
    const approved = !!(result && result.approved);
    return textResult({
      ok: approved && persisted,
      executed: false,
      persisted,
      approved,
      error: result && result.error ? result.error : approved ? null : "confirmation_required",
      task: result && result.task ? result.task : null,
      tool: toolName,
    });
  }

  if (toolName === "lumos_execute_external_action") {
    return textResult({
      ok: false,
      executed: false,
      persisted: false,
      error: LUMOS_WEBMCP_NEVER_AUTO,
      message:
        "External and irreversible actions are not executable via WebMCP. Use the Lumos panel confirmation dialog.",
      action: normalizeTitle(args.action) || null,
      tool: toolName,
    });
  }

  return textResult({
    ok: false,
    executed: false,
    error: "unknown_tool",
    tool: toolName,
  });
}

function resolveModelContext(globalObj) {
  const g = globalObj || (typeof globalThis !== "undefined" ? globalThis : {});
  const doc = g.document;
  if (doc && doc.modelContext && typeof doc.modelContext.registerTool === "function") {
    return { api: "document.modelContext", ctx: doc.modelContext };
  }
  const nav = g.navigator;
  if (nav && nav.modelContext && typeof nav.modelContext.registerTool === "function") {
    return { api: "navigator.modelContext", ctx: nav.modelContext };
  }
  return { api: null, ctx: null };
}

/**
 * Register tools on document.modelContext (preferred) or navigator.modelContext.
 * Always installs window.__LUMOS_WEBMCP__ for tests and browsers without the flag.
 */
export async function registerLumosWebMcpTools(host, globalObj) {
  const g = globalObj || (typeof globalThis !== "undefined" ? globalThis : {});
  const { api, ctx } = resolveModelContext(g);
  const registered = [];
  const errors = [];

  for (const def of TOOL_DEFS) {
    const tool = {
      name: def.name,
      description: def.description,
      inputSchema: def.inputSchema,
      execute: async (input) => executeLumosWebMcpTool(def.name, input, host),
    };
    if (ctx && typeof ctx.registerTool === "function") {
      try {
        await ctx.registerTool(tool);
        registered.push(def.name);
      } catch (err) {
        errors.push({ name: def.name, error: String(err && err.message ? err.message : err) });
      }
    } else {
      registered.push(def.name);
    }
  }

  const handle = {
    version: "1",
    api: api || "fallback",
    tools: getLumosWebMcpToolDefs(),
    invoke: (name, input) => executeLumosWebMcpTool(name, input, host),
  };
  try {
    g.__LUMOS_WEBMCP__ = handle;
  } catch {
    /* ignore */
  }
  return { api: api || "fallback", registered, errors, handle };
}
