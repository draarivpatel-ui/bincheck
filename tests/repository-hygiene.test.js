import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function repositoryFiles() {
  const files = [];
  const stray = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(root, absolute);
      if (entry.isSymbolicLink() || ['.DS_Store', 'node_modules', '__pycache__', '.cache', '.pytest_cache', 'coverage'].includes(entry.name) || /\.(?:tmp|log|bak|orig|rej|pyc)$/i.test(entry.name)) {
        stray.push(relative);
      } else if (entry.isDirectory()) {
        visit(absolute);
      } else if (entry.isFile()) {
        files.push({ absolute, relative });
      }
    }
  };
  visit(root);
  return { files, stray };
}

test('hygiene: both hero assets have correct formats and no image metadata segments', () => {
  const jpeg = fs.readFileSync(path.join(root, 'img', 'hero-materials.jpg'));
  assert.deepEqual([...jpeg.subarray(0, 2)], [0xff, 0xd8]);
  let pos = 2;
  let dimensions;
  let ended = false;
  while (pos < jpeg.length) {
    if (jpeg[pos] !== 0xff) { pos += 1; continue; }
    while (jpeg[pos] === 0xff) pos += 1;
    const marker = jpeg[pos++];
    if (marker === 0 || marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9) { ended = true; break; }
    assert.ok(!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe, 'JPEG has an application or comment segment');
    const length = jpeg.readUInt16BE(pos);
    assert.ok(length >= 2 && pos + length <= jpeg.length);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      dimensions = [jpeg.readUInt16BE(pos + 5), jpeg.readUInt16BE(pos + 3)];
      assert.equal(jpeg[pos + 7], 3);
    }
    pos += length;
  }
  assert.ok(ended);
  assert.equal(pos, jpeg.length);

  const png = fs.readFileSync(path.join(root, 'img', 'hero-materials.png'));
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png[24], 8);
  assert.equal(png[25], 2);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], dimensions);
  const chunks = new Set();
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    chunks.add(png.toString('ascii', at + 4, at + 8));
    at += length + 12;
    assert.ok(at <= png.length);
  }
  assert.deepEqual([...chunks], ['IHDR', 'IDAT', 'IEND']);
});

test('hygiene: interaction and print accessibility regressions stay pinned', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.match(css, /input::placeholder,\s*textarea::placeholder\s*\{[^}]*color:\s*var\(--muted\)[^}]*opacity:\s*1/s);
  assert.match(css, /\.skip-link\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.city-btn\s*\{[^}]*min-width:\s*2\.75rem[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.secondary-btn\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.nav-link\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.demo-pill\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.shortcut-toggle\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /\.footer-link\s*\{[^}]*min-height:\s*2\.75rem/s);
  assert.match(css, /input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),\s*select\s*\{\s*min-height:\s*2\.75rem/s);
  assert.match(css, /@page\s*\{\s*margin:\s*12mm/s);
  assert.match(css, /@media print\s*\{\s*\.print-guide\s*\{\s*break-inside:\s*avoid/s);
});

test('hygiene: no temporary files, dependencies, or generated caches remain', () => {
  assert.deepEqual(repositoryFiles().stray, []);
});

test('hygiene: index.html footer carries a visible AI disclosure wired for i18n', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /data-i18n="footer\.aiDisclosure"/, 'footer must carry data-i18n="footer.aiDisclosure"');
  assert.match(html, /AI coding tools wrote most of the code and tests under human direction\./, 'footer must contain the English AI disclosure text');
  const i18n = fs.readFileSync(path.join(root, 'js', 'bincheck-i18n.js'), 'utf8');
  assert.ok(i18n.includes('"footer.aiDisclosure"'), 'i18n file must define footer.aiDisclosure');
});

test('hygiene: package.json version matches the version rendered in the index.html footer', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const footerMatch = html.match(/\(v(\d+\.\d+\.\d+)\)/);
  assert.ok(footerMatch, 'index.html footer must render a version string like (v1.3.0)');
  assert.equal(pkg.version, footerMatch[1], `package.json version ${pkg.version} must match footer v${footerMatch[1]}`);
});

