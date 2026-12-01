#!/bin/sh
# Says which connection variables of the maarkn-dev plugin are set.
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
  echo "Set the missing variable in the shell that starts Claude Code (or in the env block of its settings) and start a new session."
fi
exit "$missing"
