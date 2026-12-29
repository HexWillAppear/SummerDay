export type Device = { key: CryptoKey; packet: ArrayBuffer };

// Preserve the original database name so existing paired readers keep access.
const name =
  "summerday-reader:" + location.pathname.replace(/index\.html$/, "");
const marker = name + ":paired";

export class ReaderError extends Error {}

export function markPaired(value: boolean) {
  // This flag distinguishes a missing IndexedDB record from a first visit.
  // It must never contain a key, a subscription, a URL or a repository name.
  try {
    if (value) localStorage.setItem(marker, "1");
    else localStorage.removeItem(marker);
  } catch {
    // Optional hint only. IndexedDB is authoritative.
  }
}

export function previouslyPaired() {
  try {
    return localStorage.getItem(marker) === "1";
  } catch {
    return false;
  }
}

export async function retained(request = false): Promise<boolean> {
  try {
    const storage = navigator.storage;
    if (await storage?.persisted?.()) return true;
    return request && !!(await storage?.persist?.());
  } catch {
    // A denied retention request must not invalidate a working pairing.
    return false;
  }
}

async function transaction(mode: "get" | "set" | "delete", device?: Device) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("device");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<Device | undefined>((resolve, reject) => {
      const tx =
        mode === "get"
          ? db.transaction("device", "readonly")
          : db.transaction("device", "readwrite", { durability: "strict" });
      const store = tx.objectStore("device");
      const r =
        mode === "get"
          ? store.get("pair")
          : mode === "set"
            ? store.put(device, "pair")
            : store.delete("pair");
      tx.oncomplete = () => resolve(mode === "get" ? r.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readDevice() {
  const device = await transaction("get").catch(async () => {
    // A transient open or transaction failure is not a sign-out.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return transaction("get").catch(() => {
      throw new ReaderError(
        "浏览器暂时无法读取配对记录。请重试，云端订阅不受影响。",
      );
    });
  });
  if (!device && previouslyPaired()) {
    throw new ReaderError(
      "这个浏览器曾经配对过，当前找不到阅读密钥。请重新打开私人入口，或用原配对码恢复。",
    );
  }
  return device;
}

export async function saveDevice(device: Device) {
  try {
    await transaction("set", device);
  } catch {
    throw new ReaderError(
      "浏览器未能保存配对。请检查可用空间，或使用常规浏览窗口重试。",
    );
  }
  markPaired(true);
}

export async function removeDevice() {
  await transaction("delete");
  markPaired(false);
}
