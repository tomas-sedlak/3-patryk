import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { inspectPptxArchive, validatePptxFile } from '../src/lib/import-pptx.ts';

const encoder = new TextEncoder();
const contentTypes = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>';
const presentation = '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>';
const relationships = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>';
const slide = '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="9144000" cy="1828800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="0071E3"/></a:solidFill></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="3200"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>PowerPoint import check</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
const entries = () => [
  { name: '[Content_Types].xml', text: contentTypes },
  { name: 'ppt/presentation.xml', text: presentation },
  { name: 'ppt/_rels/presentation.xml.rels', text: relationships },
  { name: 'ppt/slides/slide1.xml', text: slide },
];

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function fixturePptx(items = entries()) {
  const locals = [], directory = [];
  let offset = 0;
  for (const entry of items) {
    const name = encoder.encode(entry.name), raw = encoder.encode(entry.text ?? '');
    const method = entry.deflate ? 8 : 0;
    const compressed = entry.deflate ? deflateRawSync(raw) : raw;
    const expanded = entry.expanded ?? raw.length;
    const local = Buffer.alloc(30 + name.length + compressed.length);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.flags ?? 0, 6); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(raw), 14); local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(expanded, 22); local.writeUInt16LE(name.length, 26);
    local.set(name, 30); local.set(compressed, 30 + name.length);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(entry.flags ?? 0, 8); central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc32(raw), 16); central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(expanded, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42); central.set(name, 46);
    locals.push(local); directory.push(central); offset += local.length;
  }
  const end = Buffer.alloc(22), central = Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(items.length, 8); end.writeUInt16LE(items.length, 10);
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([...locals, central, end]);
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength);
}

test('PowerPoint input validates extension and size', () => {
  assert.doesNotThrow(() => validatePptxFile({ name: 'Deck.PPTX', size: 1024 }));
  for (const file of [{ name: 'deck.ppt', size: 20 }, { name: 'deck.pptx', size: 0 }, { name: 'deck.pptx', size: 26 * 1024 * 1024 }]) {
    assert.throws(() => validatePptxFile(file));
  }
});

test('valid stored and compressed PowerPoint archives pass bounded inspection', async () => {
  await inspectPptxArchive(fixturePptx());
  await inspectPptxArchive(fixturePptx(entries().map((entry) => ({ ...entry, deflate: true }))));
});

test('corrupt, encrypted and non-presentation archives fail before rendering', async () => {
  await assert.rejects(inspectPptxArchive(new ArrayBuffer(8)));
  await assert.rejects(inspectPptxArchive(fixturePptx([{ name: 'hello.txt', text: 'Hello' }])));
  await assert.rejects(inspectPptxArchive(fixturePptx(entries().map((entry) => ({ ...entry, flags: 1 })))));
});

test('unsafe paths, duplicate objects and active artwork are rejected', async () => {
  for (const name of ['../image.png', '/image.png', 'ppt/../image.png', 'ppt\\image.png', '__proto__', 'ppt/media/logo.svg']) {
    await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), { name, text: '' }])));
  }
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), entries()[0]])));
});

test('slide counts and declared expansion are bounded', async () => {
  const many = Array.from({ length: 51 }, (_, i) => ({ name: `ppt/slides/slide${i + 1}.xml`, text: slide }));
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries().slice(0, 3), ...many])), /50 slides/);
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), { name: 'large.bin', expanded: 21 * 1024 * 1024 }])), /expands/);
});

test('actual decompression cannot exceed a forged declared size', async () => {
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), { name: 'bomb.bin', text: 'x'.repeat(1024 * 1024), deflate: true, expanded: 1 }])), /expands/);
});

test('external media and XML entity declarations are rejected while hyperlinks are inert', async () => {
  const external = (type) => ({ name: 'ppt/slides/_rels/slide1.xml.rels', text: `<Relationships><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="https://example.com/object" TargetMode="External"/></Relationships>` });
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), external('image')])), /external media/);
  await inspectPptxArchive(fixturePptx([...entries(), external('hyperlink')]));
  await assert.rejects(inspectPptxArchive(fixturePptx([...entries(), { name: 'ppt/extra.xml', text: '<!DOCTYPE foo [<!ENTITY x "y">]><foo/>' }])), /entity/);
});
