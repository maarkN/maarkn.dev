#!/bin/sh
# Says which connection variables of the maarkn-dev plugin are set and, when
# both are, how to see why the server did not connect.
# It never prints the key: only "set" or "missing", and the kind of key.
missing=0

if [ -n "${MAARKN_MCP_URL:-}" ]; then
  echo "MAARKN_MCP_URL: set (${MAARKN_MCP_URL})"
else
  echo "MAARKN_MCP_URL: missing (the address of the MCP endpoint, such as https://maarkn.dev/api/mcp)"
  missing=1
fi

if [ -n "${MAARKN_MCP_KEY:-}" ]; then
  case "$MAARKN_MCP_KEY" in
    mk_live_*) echo "MAARKN_MCP_KEY: set (a live key)" ;;
    mk_test_*) echo "MAARKN_MCP_KEY: set (a test key)" ;;
    *) echo "MAARKN_MCP_KEY: set, but it does not look like a key of the backoffice (mk_live_... or mk_test_...)"; missing=1 ;;
  esac
else
  echo "MAARKN_MCP_KEY: missing (a key created in the backoffice, /admin/api-keys)"
  missing=1
fi

if [ "$missing" -eq 1 ]; then
  echo "Set the missing variable in the shell that starts Claude Code and start a new session, since Claude Code reads it when a session starts: the address and the daily key in the shell profile (such as ~/.zshrc), the publishing key only on the command that opens the session to publish."
  exit 1
fi

cat <<'EOF'
Both variables are set, so the server did not accept the connection when this session started. Run `claude mcp list` in a terminal and read the line of plugin:maarkn-dev:maarkn:
- "HTTP 401": the server rejected the key, and the error detail says why. "Chave expirada." is a key past its validity (90 days unless another one was chosen when it was created), "Chave revogada." a revoked one, "Credencial invalida." a key this server does not know. /admin/api-keys shows the validity of each key; create a new one there and start a new session with it.
- "ECONNREFUSED" or "MCP endpoint not found": nothing answers at MAARKN_MCP_URL, or its path is not /api/mcp.
EOF
exit 0
