importScripts("vendor/js-sha256-0.11.1/sha256.min.js");
self.onmessage = ({ data }) => self.postMessage(self.sha256(new Uint8Array(data)));
