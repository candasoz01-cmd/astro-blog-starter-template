import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LUMOS_WEBMCP_NEVER_AUTO,
  LUMOS_WEBMCP_TOOL_NAMES,
  executeLumosWebMcpTool,
  getLumosWebMcpToolDefs,
  registerLumosWebMcpTools,
} from "./lumos-webmcp.js";

describe("lumos webmcp slice", () => {
  it("exposes the three challenge tools", () => {
    const names = getLumosWebMcpToolDefs().map((t) => t.name);
    assert.deepEqual(names, [...LUMOS_WEBMCP_TOOL_NAMES]);
  });

  it("lists tasks without executing", async () => {
    const host = {
      listTasks: async () => [{ title: "Demo", status: "bekliyor" }],
    };
    const result = await executeLumosWebMcpTool("lumos_list_tasks", {}, host);
    assert.equal(result.ok, true);
    assert.equal(result.executed, false);
    assert.equal(result.count, 1);
    assert.equal(result.tasks[0].title, "Demo");
  });

  it("does not persist a proposed task when the human cancels", async () => {
    let called = false;
    const host = {
      proposeTask: async () => {
        called = true;
        return { approved: false, persisted: false, error: "confirmation_required" };
      },
    };
    const result = await executeLumosWebMcpTool(
      "lumos_propose_task",
      { title: "Agent drafted task" },
      host,
    );
    assert.equal(called, true);
    assert.equal(result.ok, false);
    assert.equal(result.executed, false);
    assert.equal(result.persisted, false);
    assert.equal(result.error, "confirmation_required");
  });

  it("persists only after host reports human approval", async () => {
    const host = {
      proposeTask: async ({ title }) => ({
        approved: true,
        persisted: true,
        task: { title, status: "bekliyor" },
      }),
    };
    const result = await executeLumosWebMcpTool(
      "lumos_propose_task",
      { title: "Approved task" },
      host,
    );
    assert.equal(result.ok, true);
    assert.equal(result.executed, false);
    assert.equal(result.persisted, true);
    assert.equal(result.task.title, "Approved task");
  });

  it("never auto-executes external actions", async () => {
    const result = await executeLumosWebMcpTool(
      "lumos_execute_external_action",
      { action: "bridge_send" },
      {},
    );
    assert.equal(result.ok, false);
    assert.equal(result.executed, false);
    assert.equal(result.error, LUMOS_WEBMCP_NEVER_AUTO);
  });

  it("registers via document.modelContext.registerTool when present", async () => {
    const names = [];
    const globalObj = {
      document: {
        modelContext: {
          registerTool: async (tool) => {
            names.push(tool.name);
          },
        },
      },
    };
    const installed = await registerLumosWebMcpTools(
      { listTasks: async () => [] },
      globalObj,
    );
    assert.equal(installed.api, "document.modelContext");
    assert.deepEqual(installed.registered, [...LUMOS_WEBMCP_TOOL_NAMES]);
    assert.deepEqual(names, [...LUMOS_WEBMCP_TOOL_NAMES]);
    assert.equal(typeof globalObj.__LUMOS_WEBMCP__.invoke, "function");
  });
});
