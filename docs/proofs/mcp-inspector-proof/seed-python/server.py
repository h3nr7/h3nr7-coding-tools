# /// script
# requires-python = ">=3.10"
# dependencies = ["mcp>=2.3,<3"]
# ///
"""notes-mcp: a small MCP server, over stdio, that keeps notes in memory."""
import json
from typing import TypedDict

from mcp.server.mcpserver import MCPServer


class Note(TypedDict):
    id: str
    title: str
    body: str


notes: dict[str, Note] = {
    "n1": {"id": "n1", "title": "Groceries", "body": "eggs, flour, milk"},
    "n2": {"id": "n2", "title": "Ideas", "body": "an inspector for MCP servers"},
}
next_id = 3

app = MCPServer("notes-mcp-py")


@app.tool()
def get_note(id: str) -> Note:
    """Read a note by its id"""
    note = notes.get(id)
    if note is None:
        return {"id": id, "title": json.dumps({"status": "not_found"}), "body": ""}
    return note


@app.tool()
def add_note(title: str, body: str) -> str:
    global next_id
    note_id = f"n{next_id}"
    next_id += 1
    notes[note_id] = {"id": note_id, "title": title, "body": body}
    return note_id


@app.resource("notes://all", mime_type="application/json")
def all_notes() -> str:
    return json.dumps(list(notes.values()))


if __name__ == "__main__":
    app.run()
