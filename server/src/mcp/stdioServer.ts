import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createTripMateMcpServer } from './createTripMateMcpServer.ts';

async function main() {
  const scopeArg = process.argv[2] ?? 'weather';
  const allowed = new Set(['weather', 'places_maps', 'knowledge', 'currency']);
  const scope = allowed.has(scopeArg)
    ? (scopeArg as 'weather' | 'places_maps' | 'knowledge' | 'currency')
    : 'weather';

  const server = createTripMateMcpServer(scope);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('TripMate stdio MCP server failed:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
