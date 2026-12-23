/**
 * Start-up for the standalone `mindvault.html` (bundled into it by
 * `build/compress-single.mjs`, never imported by the app). The page carries
 * its stylesheet and script zlib-compressed in inert script tags; this
 * unpacks them — with the browser's DecompressionStream where there is one,
 * otherwise with the small decoder in `inflate.ts` — then adds the style and
 * runs the script as a module, exactly as the uncompressed page would.
 */
import { inflateZlib } from './inflate';

async function unpack(id: string): Promise<string> {
  const el = document.getElementById(id)!;
  const bin = atob(el.textContent!.trim());
  el.remove();
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  let out: Uint8Array | null = null;
  if (typeof DecompressionStream === 'function') {
    try {
      out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    } catch {
      out = null;
    }
  }
  return new TextDecoder().decode(out ?? inflateZlib(bytes));
}

void (async () => {
  const style = document.createElement('style');
  style.textContent = await unpack('mv-css');
  document.head.appendChild(style);
  const script = document.createElement('script');
  script.type = 'module';
  script.textContent = await unpack('mv-js');
  document.body.appendChild(script);
})();
