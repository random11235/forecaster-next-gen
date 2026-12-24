#!/bin/sh
# PROTOTYPE (#623), throwaway: asks one question of a fresh MCP client session (Claude Code, headless) that has this
# server's two tools and nothing else: no built-in tools, no other MCP server, no project or user instructions.
# Usage: [MODEL=haiku] ask.sh "<question>" > raw.jsonl     (after `npm run build` at the repo root)
here=$(cd "$(dirname "$0")" && pwd)
config=$(mktemp -d)/mcp.json
printf '{"mcpServers":{"forecaster":{"command":"node","args":["%s/server.ts"]}}}' "$here" > "$config"
cd "$(dirname "$config")" || exit 1
exec claude -p "$1" ${MODEL:+--model "$MODEL"} \
  --mcp-config "$config" --strict-mcp-config \
  --tools "" \
  --allowedTools mcp__forecaster__get_forecast mcp__forecaster__forecast_what_if \
  --setting-sources project \
  --system-prompt "You are an assistant to an engineering manager. Their Forecaster is connected as tools. Answer their question briefly." \
  --no-session-persistence \
  --output-format stream-json --verbose < /dev/null
