# notes-mcp

A small MCP server, over stdio, that keeps notes in memory.

Start it with `pnpm start`.

## Tools

- `get_note`: read a note by its id. Takes `id`, a string, required.
  Returns the note's title and body as text, and `{ id, title, body }` as
  structured content. A note that doesn't exist is an error: the call
  fails with `isError: true` and the text `No note with id <id>`.
- `add_note`: add a note. Takes `title` and `body`, both strings, both
  required. Returns the new note's id. Every tool says what it does in
  its description.

## Resources

- `notes://all`: every note, as JSON.

Two notes exist at start: `n1` ("Groceries") and `n2` ("Ideas").
