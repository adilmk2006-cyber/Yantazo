/**
 * Packs the standalone build (dist-single/index.html) into mindvault.html:
 * the page's one module script and its stylesheet are zlib-compressed and
 * stored base64-encoded in inert <script type="application/octet-stream">
 * tags, and a small loader (src/singlefile/boot.ts, bundled here) unpacks
 * and runs them. Everything else in the page is kept as it is. The packed
 * file is checked by unpacking it again before it is written.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { buildSync } from 'esbuild';

const html = readFileSync('dist-single/index.html', 'utf8');
const open = '<script type="module" crossorigin>';
const start = html.indexOf(open);
const styleAt = html.indexOf('<style', start);
const end = html.lastIndexOf('</script>', styleAt);
const styleBody = html.indexOf('>', styleAt) + 1;
const styleEnd = html.indexOf('</style>', styleBody);
if (start < 0 || styleAt < 0 || end < start || styleEnd < 0) throw new Error('compress-single: unexpected page layout');
const js = html.slice(start + open.length, end);
if (js.includes('</script')) throw new Error('compress-single: the script is not one block');
const css = html.slice(styleBody, styleEnd);

const pack = (text) => {
  const packed = deflateSync(Buffer.from(text, 'utf8'), { level: 9 });
  if (inflateSync(packed).toString('utf8') !== text) throw new Error('compress-single: round trip failed');
  return packed.toString('base64');
};
const loader = buildSync({ entryPoints: ['src/singlefile/boot.ts'], bundle: true, minify: true, format: 'esm', target: 'es2020', write: false }).outputFiles[0].text.trim();
if (loader.includes('</script')) throw new Error('compress-single: loader would close its tag');

const out =
  html.slice(0, start) +
  `<script id="mv-css" type="application/octet-stream">${pack(css)}</script>\n` +
  `<script id="mv-js" type="application/octet-stream">${pack(js)}</script>\n` +
  `<script type="module">${loader}</script>` +
  html.slice(end + '</script>'.length, styleAt) +
  html.slice(styleEnd + '</style>'.length);
writeFileSync('mindvault.html', out);
console.log(`mindvault.html: ${out.length} bytes (uncompressed page ${html.length} bytes)`);
