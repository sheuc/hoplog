// A stand-in for football-data.org for end-to-end tests and local runs:
//
//   pnpm mock:football-data        # http://localhost:4010
//
// Serves tests/fixtures/football-data/*.json; see FAILURE_DATES for the
// dates that answer with errors.

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { handleMockRequest, type MockData } from './mock/football-data-mock';

const PORT = Number(process.env.MOCK_FOOTBALL_DATA_PORT ?? 4010);
const read = (file: string) =>
  JSON.parse(readFileSync(`tests/fixtures/football-data/${file}`, 'utf8')) as { matches: MockData['matches'] };

const data: MockData = { matches: read('matches.json').matches, updates: read('updates.json').matches };

createServer((request, response) => {
  const reply = handleMockRequest(new URL(request.url ?? '/', `http://localhost:${PORT}`), data);
  setTimeout(() => {
    response.writeHead(reply.status, { 'content-type': 'application/json' });
    response.end(reply.body);
  }, reply.delayMs ?? 0);
}).listen(PORT, () => console.log(`Mock football-data.org on http://localhost:${PORT}`));
