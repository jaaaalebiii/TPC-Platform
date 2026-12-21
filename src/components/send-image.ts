export function sendImage(
  path: string,
  file: File,
  signal: AbortSignal,
  progress: (pct: number) => void,
  headers: Record<string, string> = {},
) {
  return new Promise<void>((resolve, reject) => {
    const req = new XMLHttpRequest();
    if (signal.aborted) {
      reject(new DOMException("Cancelled", "AbortError"));
      return;
    }
    const abort = () => req.abort();
    req.open("PUT", path);
    req.timeout = 135_000;
    req.setRequestHeader("Content-Type", "application/octet-stream");
    for (const [name, value] of Object.entries(headers)) req.setRequestHeader(name, value);
    req.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded / event.total) * 100));
    };
    req.onload = () => {
      if (req.status >= 200 && req.status < 300) {
        resolve();
        return;
      }
      let message = "Could not upload this photograph.";
      try {
        message = JSON.parse(req.responseText).message ?? message;
      } catch {}
      reject(Error(message));
    };
    req.ontimeout = req.onerror = () =>
      reject(Error("Upload interrupted. Retry this photograph."));
    req.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    req.onloadend = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true });
    req.send(file);
  });
}
