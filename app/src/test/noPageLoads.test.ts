import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

describe('test environment', () => {
  it('does not load a page when a test clicks a link', async () => {
    let requests = 0;
    const server = createServer((_req, res) => {
      requests += 1;
      res.end();
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const link = document.createElement('a');
    link.href = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    link.target = '_blank';
    document.body.append(link);

    link.click();
    await new Promise((done) => setTimeout(done, 300));

    link.remove();
    await new Promise((done) => server.close(done));
    expect(requests).toBe(0);
  });
});
