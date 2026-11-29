import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadExtension, validUploadKey } from '../src/lib/upload-rules.ts';

test('uploads allow supported raster images and reject active file types', () => {
  assert.equal(uploadExtension('image/jpeg'), 'jpg');
  assert.equal(uploadExtension('image/png'), 'png');
  assert.equal(uploadExtension('image/webp'), 'webp');
  for (const type of ['image/svg+xml', 'text/html', 'application/javascript', '', '__proto__']) {
    assert.equal(uploadExtension(type), null);
  }
});

test('upload keys allow only UUID image objects in known folders', () => {
  const id = '60a9e86b-e4b4-4ad2-a884-521631cdfe68';
  for (const folder of ['photos', 'slides']) for (const ext of ['jpg', 'png', 'webp']) {
    assert.equal(validUploadKey(`${folder}/${id}.${ext}`), true);
  }
  for (const key of [`../photos/${id}.png`, `photos/../${id}.png`, `files/${id}.png`, `photos/${id}.svg`, `photos/${id}.png/extra`, `photos/${'-'.repeat(36)}.png`]) {
    assert.equal(validUploadKey(key), false);
  }
});
