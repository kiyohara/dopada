(() => {
  "use strict";
  // 形態ごとに1ファイル。直接起動でも配信でも同じ相対URLを使う。
  const files = {
    dragon: [
      ["assets/companions/dragon-1.js", 893464, 0x07e65b79],
      ["assets/companions/dragon-2.js", 1253888, 0x01ac3de6],
      ["assets/companions/dragon-3.js", 1368112, 0x0de7c74d],
    ],
    whale: [
      ["assets/companions/whale-1.js", 798620, 0x87b1a856],
      ["assets/companions/whale-2.js", 954144, 0x35c3fd2b],
      ["assets/companions/whale-3.js", 1260364, 0x06a2efd4],
    ],
    manta: [
      ["assets/companions/manta-1.js", 1055372, 0x707a8150],
      ["assets/companions/manta-2.js", 1136512, 0x3cc15afa],
      ["assets/companions/manta-3.js", 1307552, 0x3531c608],
    ],
  };
  const requests = new Map();

  function decode(text, size, expected) {
    if (typeof text !== "string" || text.length !== 4 * Math.ceil(size / 3)) {
      throw new Error("仲間のデータが不足しています");
    }
    let bytes;
    if (Uint8Array.fromBase64) {
      bytes = Uint8Array.fromBase64(text);
    } else {
      const raw = atob(text);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; ++i) bytes[i] = raw.charCodeAt(i);
    }
    // LAN の HTTP でも取り違えや破損を検出。原版との SHA-256 照合は配信前の検査で行う。
    let hash = 2166136261;
    for (let i = 0; i < bytes.length; ++i) hash = Math.imul(hash ^ bytes[i], 16777619);
    if (bytes.length !== size || (hash >>> 0) !== expected) {
      throw new Error("仲間のデータが一致しません");
    }
    return bytes.buffer;
  }

  function request(url, size, expected) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => fail("仲間の読み込みが時間切れになりました"), 15000);
      function cleanup() {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        delete script.skyBytes;
        script.remove();
      }
      function fail(message) {
        cleanup();
        reject(new Error(message));
      }
      script.onerror = () => fail("仲間を読み込めませんでした");
      script.onload = () => {
        // 応答先はその要求の要素だけ。時間切れ後に届いても再試行と混ざらない。
        const text = script.skyBytes;
        cleanup();
        try { resolve(decode(text, size, expected)); }
        catch (error) { reject(error); }
      };
      script.src = url;
      document.head.appendChild(script);
    });
  }

  function load(kind, rank) {
    if (typeof kind !== "string" || !Object.hasOwn(files, kind) ||
        !Number.isInteger(rank) || rank < 1 || rank > 3) {
      return Promise.reject(new RangeError("仲間の種類または形態が不正です"));
    }
    const entry = files[kind][rank - 1];
    // 最大9件。解決後の ArrayBuffer はリグ間で共有し、変更や転送を行わない。
    if (!requests.has(entry)) {
      requests.set(entry, request(...entry).catch(error => {
        requests.delete(entry);
        throw error;
      }));
    }
    return requests.get(entry);
  }

  window.skySource = Object.freeze({load});
})();
