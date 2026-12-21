#!/usr/bin/env node
// A Model Context Protocol server for the investor pipeline, over stdio, with no
// dependencies. Add it to Claude Code from the repo root:
//   claude mcp add dididecks-pipeline -- node packages/deck-pipeline/src/agent/server.mjs
// Keys come from the environment it is started in (ANTHROPIC_API_KEY, PERPLEXITY_API_KEY).
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { createAgentTools, TOOL_DEFINITIONS } from './tools.mjs';

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];

export function createServer({ tools = createAgentTools({ runsDir: process.env.DECK_PIPELINE_RUNS_DIR }), write = (msg) => process.stdout.write(JSON.stringify(msg) + '\n') } = {}) {
  return async function handle(message) {
    const { id, method, params } = message;
    const reply = (result) => id !== undefined && write({ jsonrpc: '2.0', id, result });
    const fail = (code, text) => id !== undefined && write({ jsonrpc: '2.0', id, error: { code, message: text } });
    switch (method) {
      case 'initialize':
        return reply({
          protocolVersion: SUPPORTED.includes(params?.protocolVersion) ? params.protocolVersion : SUPPORTED[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'dididecks-pipeline', version: '0.1.0' },
          instructions: 'Make a VC-grade investor deck from founder material. Start with start_deck_run, poll deck_run_status, then read 12-deck-content-graded.md and 12-scorecard.md. Founder questions live in the company memory: list_founder_questions, answer_founder_questions, then run again.',
        });
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return undefined;
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: TOOL_DEFINITIONS });
      case 'tools/call': {
        const tool = tools[params?.name];
        if (!tool) return fail(-32602, `Unknown tool: ${params?.name}`);
        try {
          const result = await tool(params.arguments ?? {});
          return reply({ content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] });
        } catch (error) {
          return reply({ content: [{ type: 'text', text: error.message }], isError: true });
        }
      }
      default:
        return fail(-32601, `Method not found: ${method}`);
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const handle = createServer();
  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
      return;
    }
    handle(message);
  });
}
