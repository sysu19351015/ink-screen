import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createInkFrameServer } from '../server/server.js';
import { decodeINK1, encodeINK1 } from '../web/js/frame-codec.js';

function makeFrame(width, height, bpp, fillLevel) {
  const levels = new Uint8Array(width * height).fill(fillLevel);
  return encodeINK1(levels, width, height, bpp);
}

test('Node.js demo server REST API end-to-end lifecycle', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkframe-test-'));
  const { server } = createInkFrameServer({ dataDir: tmpDir, seedSamples: false });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Static PWA index.html
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('InkFrame'));

    // 2. Status & Config update
    const statusRes = await fetch(`${baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.platform, 'node-demo');
    assert.equal(status.photoCount, 0);

    const putCfg = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceName: 'LivingRoomFrame',
        intervalMinutes: 15,
        order: 'sequential',
        quietStart: '22:30',
        quietEnd: '06:30'
      })
    });
    assert.equal(putCfg.status, 200);
    const cfg = await putCfg.json();
    assert.equal(cfg.deviceName, 'LivingRoomFrame');
    assert.equal(cfg.intervalMinutes, 15);

    // 3. Upload two INK1 photos
    const frameA = makeFrame(32, 24, 1, 1);
    const upA = await fetch(`${baseUrl}/api/photos?name=PhotoA&display=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: frameA
    });
    assert.equal(upA.status, 201);
    const metaA = await upA.json();
    assert.equal(metaA.name, 'PhotoA');
    assert.equal(metaA.bpp, 1);

    const frameB = makeFrame(32, 24, 2, 2);
    const upB = await fetch(`${baseUrl}/api/photos?name=PhotoB&display=0`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: frameB
    });
    assert.equal(upB.status, 201);
    const metaB = await upB.json();
    assert.equal(metaB.bpp, 2);

    // 4. Download binary and verify exact INK1 round-trip
    const binRes = await fetch(`${baseUrl}/api/photos/${metaB.id}/bin`);
    assert.equal(binRes.status, 200);
    const binBuf = new Uint8Array(await binRes.arrayBuffer());
    const decoded = decodeINK1(binBuf);
    assert.equal(decoded.width, 32);
    assert.equal(decoded.height, 24);
    assert.equal(decoded.bpp, 2);
    assert.equal(decoded.levels[0], 2);

    // 5. Reorder gallery [B, A]
    const reorderRes = await fetch(`${baseUrl}/api/photos/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order: [metaB.id, metaA.id] })
    });
    assert.equal(reorderRes.status, 200);
    const reordered = await reorderRes.json();
    assert.deepEqual(
      reordered.photos.map((p) => p.id),
      [metaB.id, metaA.id]
    );

    // 6. Slideshow next cycles from A -> B
    const nextRes = await fetch(`${baseUrl}/api/slideshow/next`, { method: 'POST' });
    assert.equal(nextRes.status, 200);
    const nextBody = await nextRes.json();
    assert.equal(nextBody.currentPhoto.id, metaB.id);

    // 7. Delete PhotoB -> currentPhotoId falls back to PhotoA
    const delRes = await fetch(`${baseUrl}/api/photos/${metaB.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.currentPhotoId, metaA.id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
