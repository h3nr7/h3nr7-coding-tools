# notes-mcp-py

The Python twin of `../seed`: a small MCP server, over stdio, that keeps
notes in memory. It has no Node in it; the inspector kit brings its own.

Start it with `uv run server.py`.

## Tools

- `get_note`: read a note by its id. Takes `id`, a string, required.
  Returns `{ id, title, body }` as structured content. A note that
  doesn't exist is an error: the call fails with `isError: true` and the
  text `No note with id <id>`.
- `add_note`: add a note. Takes `title` and `body`, both strings, both
  required. Returns the new note's id. Every tool says what it does in
  its description.

## Resources

- `notes://all`: every note, as JSON.

Two notes exist at start: `n1` ("Groceries") and `n2` ("Ideas").
