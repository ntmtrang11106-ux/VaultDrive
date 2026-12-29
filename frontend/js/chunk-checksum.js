// Both upload paths send exactly one checksum per chunk, including empty chunks.
const appendChunkChecksum = (() => {
  const workerUrl = new URL("sha256-worker.js?v=1", document.currentScript.src);

  function digestInWorker(buffer) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(workerUrl);
      const timer = setTimeout(fail, 30000);
      function finish() {
        clearTimeout(timer);
        worker.terminate();
      }
      function fail() {
        finish();
        reject(new Error("Không thể tính SHA-256 cho phần tải lên."));
      }
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (typeof data !== "string" || !/^[a-f0-9]{64}$/.test(data)) return fail();
        finish();
        resolve(data);
      };
      try {
        worker.postMessage(buffer, [buffer]);
      } catch {
        fail();
      }
    });
  }

  return async function appendChunkChecksum(formData, chunk) {
    const buffer = await chunk.arrayBuffer();
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const digest = new Uint8Array(await subtle.digest("SHA-256", buffer));
      formData.set("sha256", Array.from(digest, b => b.toString(16).padStart(2, "0")).join(""));
    } else {
      formData.set("sha256", await digestInWorker(buffer));
    }
  };
})();
