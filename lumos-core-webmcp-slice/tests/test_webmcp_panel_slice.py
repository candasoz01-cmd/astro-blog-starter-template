"""WebMCP panel slice: registerTool is real; propose uses the human gate; execute never auto."""

from __future__ import annotations

from pathlib import Path

_REPO = Path(__file__).resolve().parents[1]
_WEBMCP_JS = _REPO / "ui" / "src" / "lib" / "webmcp" / "lumos-webmcp.js"
_REGISTER_JS = _REPO / "ui" / "src" / "lib" / "webmcp" / "register-panel-tools.js"
_PANEL = _REPO / "ui" / "src" / "pages" / "panel.astro"
_RUNTIME = _REPO / "ui" / "src" / "components" / "panel" / "PanelRuntime.astro"


def test_register_tool_uses_document_model_context() -> None:
    src = _WEBMCP_JS.read_text(encoding="utf-8")
    assert "document.modelContext" in src
    assert "registerTool" in src
    assert "lumos_list_tasks" in src
    assert "lumos_propose_task" in src
    assert "lumos_execute_external_action" in src
    assert "SECURITY_NEVER_AUTO" in src
    assert "/api/bridge" not in src


def test_panel_wires_webmcp_without_bridge_bypass() -> None:
    panel = _PANEL.read_text(encoding="utf-8")
    runtime = _RUNTIME.read_text(encoding="utf-8")
    register = _REGISTER_JS.read_text(encoding="utf-8")
    assert "installLumosPanelWebMcp" in panel
    assert 'id="lumos-webmcp-status"' in panel
    assert "__LUMOS_PANEL_WEBMCP_HOST__" in runtime
    assert "showPanelConfirmationModal" in runtime
    assert "proposeTask" in runtime
    assert "TASK_BRIDGE_URL" not in register
    assert "/api/bridge" not in register
