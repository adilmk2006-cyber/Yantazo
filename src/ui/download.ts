/** Saves a file from the page (no server involved). */
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // the click has started the download; give slow browsers time before freeing the data
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function readTextFile(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error ?? new Error('unreadable file'));
    r.readAsText(file);
  });
}
