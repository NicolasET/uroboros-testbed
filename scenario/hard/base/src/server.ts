import { createServer, type ServerResponse } from 'node:http';
import { createApp } from './app.ts';
import { withPublicRoutes } from './gateway.ts';
import { dataDir, loadStore, saveListings } from './persistence.ts';

const port = Number(process.env.PORT ?? 3000);
const dir = dataDir();
const store = loadStore(dir);
const app = withPublicRoutes(createApp(store));

// A request that may change something and succeeds is saved before it is answered, so a restart finds the same listings.
createServer((req, res) => {
  if (req.method !== 'GET') {
    const end = res.end.bind(res) as unknown as (...args: unknown[]) => ServerResponse;
    res.end = ((...args: unknown[]) => {
      if (res.statusCode < 400) saveListings(dir, store);
      return end(...args);
    }) as unknown as typeof res.end;
  }
  void app(req, res);
}).listen(port, () => {
  console.log(`listings-api on http://localhost:${port}`);
});
