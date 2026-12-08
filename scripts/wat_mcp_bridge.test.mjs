import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const site = 'https://wearealltraders.org';
const script = fileURLToPath(new URL('./wat_mcp_bridge.mjs', import.meta.url));

function upgrade(port, origin) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/wat', headers: {
      Origin: origin, Connection: 'Upgrade', Upgrade: 'websocket',
      'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64')
    } });
    req.on('upgrade', (_response, socket, head) => resolve({ socket, head }));
    req.on('response', response => {
      response.resume();
      resolve({ status: response.statusCode });
    });
    req.on('error', reject);
    req.end();
  });
}

function peer(socket, head) {
  let buffer = head;
  const messages = [];
  let waiter;
  function receive(chunk) {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const medium = buffer[1] === 126;
      const start = medium ? 4 : 2;
      if (buffer.length < start) return;
      const end = start + (medium ? buffer.readUInt16BE(2) : buffer[1]);
      if (buffer.length < end) return;
      if (buffer[0] === 0x81) {
        const value = JSON.parse(buffer.subarray(start, end));
        if (waiter) {
          const resolve = waiter;
          waiter = null;
          resolve(value);
        } else messages.push(value);
      }
      buffer = buffer.subarray(end);
    }
  }
  socket.on('data', receive);
  receive(Buffer.alloc(0));
  return {
    next: () => messages.length ? Promise.resolve(messages.shift()) : new Promise(resolve => { waiter = resolve; }),
    send(value) {
      const body = Buffer.from(JSON.stringify(value));
      const header = body.length < 126 ? Buffer.from([0x81, body.length | 128]) : Buffer.from([0x81, 254, body.length >> 8, body.length & 255]);
      const mask = randomBytes(4);
      for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
      socket.write(Buffer.concat([header, mask, body]));
    }
  };
}

test('stdio and loopback WebSocket pairing, command round trips and credential rejection', { timeout: 8000 }, async t => {
  const child = spawn(process.execPath, [script], { stdio: ['pipe', 'pipe', 'pipe'] });
  const exited = once(child, 'exit');
  const clients = [];
  t.after(async () => {
    for (const socket of clients) socket.destroy();
    child.kill();
    await exited;
  });
  const stderr = createInterface({ input: child.stderr });
  const [startup] = await once(stderr, 'line');
  const address = startup.match(/port=(\d+) code=(WAT-[A-Z2-9]{4}-[A-Z2-9]{4})/);
  assert(address, 'Bridge did not start on loopback: ' + startup.split(' code=')[0]);
  const [, port, code] = address;
  const stdout = createInterface({ input: child.stdout });
  let seq = 0;
  const rpc = (method, params) => {
    const id = ++seq;
    const response = once(stdout, 'line').then(([line]) => {
      const parsed = JSON.parse(line);
      assert.equal(parsed.id, id);
      return parsed.result;
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return response;
  };
  const call = (name, args) => rpc('tools/call', { name, arguments: args });
  const output = response => JSON.parse(response.content[0].text);
  assert.equal((await rpc('initialize', { protocolVersion: '2025-11-25' })).serverInfo.name, 'wat-mcp');
  assert((await rpc('tools/list')).tools.some(item => item.name === 'add_motion_annotation'));
  assert.equal(output(await call('get_chart_state')).error, 'NOT_PAIRED');
  assert.equal((await upgrade(port, 'https://example.org')).status, 403);

  async function open() {
    const { socket, head } = await upgrade(port, site);
    clients.push(socket);
    return { socket, client: peer(socket, head) };
  }

  const wrong = await open();
  wrong.client.send({ type: 'pair', code: code === 'WAT-AAAA-AAAA' ? 'WAT-BBBB-BBBB' : 'WAT-AAAA-AAAA' });
  assert.deepEqual(await wrong.client.next(), { type: 'pair_error', error: 'INVALID_CODE' });

  const { socket, client } = await open();
  client.send({ type: 'pair', code });
  const paired = await client.next();
  assert.equal(paired.type, 'paired');
  assert.match(paired.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(output(await call('get_bridge_status')).connected, true);

  const reused = await open();
  reused.client.send({ type: 'pair', code });
  assert.deepEqual(await reused.client.next(), { type: 'pair_error', error: 'PAIR_UNAVAILABLE' });

  for (const [name, args, data] of [
    ['get_chart_state', {}, { chartId: { untrusted: true, text: 'SYN-001' } }],
    ['apply_scene_patch', { patch: { theme: 'paper-classic' } }, { display: { theme: 'paper-classic' } }]
  ]) {
    const response = call(name, args);
    const command = await client.next();
    assert.deepEqual(command, { type: 'call', id: command.id, token: paired.token, tool: name, args });
    client.send({ type: 'result', id: command.id, token: paired.token, ok: true, data });
    assert.deepEqual(output(await response), data);
  }

  const pending = call('get_chart_state');
  const command = await client.next();
  const closed = once(socket, 'close');
  client.send({ type: 'result', id: command.id, token: 'wrong', ok: true, data: {} });
  await closed;
  assert.equal(output(await pending).error, 'DISCONNECTED');
  assert.equal(output(await call('get_bridge_status')).connected, false);
});
