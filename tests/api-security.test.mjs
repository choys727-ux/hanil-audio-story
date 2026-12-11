import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import path from 'node:path';
import { createRequire } from 'node:module';

const loadModule = createRequire(import.meta.url);

function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, require: (name) => name in mocks ? mocks[name] : loadModule(name),
    Buffer, Request, Response, File, FormData, console, process,
  }, { filename: file });
  return exports;
}

const context = { params: Promise.resolve({ id: 'episode-1' }) };
const json = (body) => new Request('http://localhost/api', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('passwordless accounts cannot log in or set a password through login', async () => {
  let writes = 0;
  const route = load('src/app/api/auth/login/route.ts', {
    '@/lib/prisma': { prisma: { user: {
      findUnique: async () => ({ id: 'admin', passwordHash: null }),
      update: async () => { writes++; },
    } } },
    '@/lib/auth': { verifyPassword: () => { throw new Error('Unexpected verification'); } },
  });
  assert.equal((await route.POST(json({ email: 'admin@example.com', password: 'anything' }))).status, 401);
  assert.equal(writes, 0);
});

test('seed has no GET handler and rejects unauthenticated and non-admin callers', async () => {
  for (const user of [null, { role: 'LISTENER' }]) {
    const route = load('src/app/api/seed/route.ts', {
      '@/lib/prisma': { prisma: {} }, '@/lib/auth': { getCurrentUser: async () => user },
    });
    assert.equal(route.GET, undefined);
    assert.equal((await route.POST()).status, user ? 403 : 401);
  }
});

test('episode writes require owner or admin, and script replacement is nested atomically', async () => {
  for (const [user, expected] of [
    [null, 401], [{ role: 'CREATOR', creator: { id: 'other' } }, 403],
    [{ role: 'CREATOR', creator: { id: 'owner' } }, 200], [{ role: 'SUPER_ADMIN' }, 200],
  ]) {
    let writes = 0;
    const route = load('src/app/api/episodes/[id]/route.ts', {
      '@/lib/auth': { getCurrentUser: async () => user },
      '@/lib/prisma': { prisma: { episode: {
        findUnique: async () => ({ creatorId: 'owner' }),
        update: async (args) => { writes++; assert.ok(args.data.scripts.deleteMany); return { id: 'episode-1' }; },
        delete: async () => { writes++; },
      } } },
    });
    assert.equal((await route.PATCH(json({ titleKo: '제목', scripts: [] }), context)).status, expected);
    assert.equal((await route.DELETE(json({}), context)).status, expected);
    assert.equal(writes, expected === 200 ? 2 : 0);
  }
});

test('missing episode returns 404 without mutation', async () => {
  const route = load('src/app/api/episodes/[id]/route.ts', {
    '@/lib/auth': { getCurrentUser: async () => ({ role: 'SUPER_ADMIN' }) },
    '@/lib/prisma': { prisma: { episode: { findUnique: async () => null } } },
  });
  assert.equal((await route.DELETE(json({}), context)).status, 404);
});

const validation = load('src/lib/uploadValidation.ts');
test('upload rejects active content and recognizes supported recorder/image formats', () => {
  assert.equal(validation.detectUploadType(Buffer.from('<html><script>alert(1)</script>')), null);
  for (const [bytes, ext] of [
    [Buffer.from('89504e470d0a1a0a', 'hex'), '.png'],
    [Buffer.from('1a45dfa3', 'hex'), '.webm'],
    [Buffer.from('RIFF0000WAVE'), '.wav'],
    [Buffer.from('0000ftypisom'), '.m4a'],
  ]) assert.equal(validation.detectUploadType(bytes).ext, ext);
});

test('upload body limit handles missing or oversized Content-Length', async () => {
  await assert.rejects(validation.readUploadForm(new Request('http://localhost', {
    method: 'POST', headers: { 'Content-Length': String(validation.MAX_UPLOAD_BODY_BYTES + 1) }, body: 'x',
  })), validation.UploadTooLargeError);
  await assert.rejects(validation.readUploadForm(new Request('http://localhost', {
    method: 'POST', body: Buffer.alloc(validation.MAX_UPLOAD_BODY_BYTES + 1),
  })), validation.UploadTooLargeError);
});

test('upload authentication runs before parsing; HTML is rejected without writing files', async () => {
  for (const [user, expected] of [[null, 401], [{ role: 'LISTENER' }, 403], [{ role: 'CREATOR', creator: {} }, 415]]) {
    const route = load('src/app/api/upload/route.ts', {
      '@/lib/auth': { getCurrentUser: async () => user },
      '@/lib/uploadValidation': validation,
      '@/lib/createThumbnail.mjs': { createThumbnail: () => { throw new Error('Unexpected thumbnail creation'); } },
      'fs/promises': { mkdir: () => { throw new Error('Unexpected filesystem write'); } },
    });
    const form = new FormData();
    form.set('file', new File(['<html>bad</html>'], 'fake.mp3', { type: 'audio/mpeg' }));
    assert.equal((await route.POST(new Request('http://localhost', { method: 'POST', body: form }))).status, expected);
  }
});

test('PDF extraction uses v2 parser and releases it', async () => {
  let destroyed = false;
  const route = load('src/app/api/extract-script/route.ts', {
    'pdf-parse': { PDFParse: class {
      constructor(options) { assert.ok(Buffer.isBuffer(options.data)); }
      async getText() { return { text: 'Extracted text' }; }
      async destroy() { destroyed = true; }
    } },
  });
  const form = new FormData();
  form.set('file', new File(['%PDF'], 'test.pdf', { type: 'application/pdf' }));
  const response = await route.POST(new Request('http://localhost', { method: 'POST', body: form }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).text, 'Extracted text');
  assert.equal(destroyed, true);
});

test('installed PDF parser extracts text through the actual route', async () => {
  const content = 'BT /F1 12 Tf 50 150 Td (PDF smoke test) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const route = load('src/app/api/extract-script/route.ts');
  const form = new FormData();
  form.set('file', new File([pdf], 'smoke.pdf', { type: 'application/pdf' }));
  const response = await route.POST(new Request('http://localhost', { method: 'POST', body: form }));
  assert.equal(response.status, 200);
  assert.match((await response.json()).text, /PDF smoke test/);
});
