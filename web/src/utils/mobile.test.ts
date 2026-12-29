import { beforeEach, afterEach, test, expect, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

const memory = new Map<string, string>();
const raw = crypto.getRandomValues(new Uint8Array(32));
const code = btoa(String.fromCharCode(...raw))
  .replaceAll("+", "-")
  .replaceAll("/", "_")
  .replace(/=$/, "");
const fixture = {
  repository: "example/private",
  feed: {
    schemaVersion: 1,
    generatedAt: "2026-01-01T00:00:00Z",
    items: [{ title: "example" }],
  },
  status: {},
};
const network = vi.fn();
const permission = vi.fn();
let packet: ArrayBuffer;

beforeEach(async () => {
  vi.resetModules();
  memory.clear();
  vi.stubGlobal("location", {
    hash: "",
    pathname: "/reader/",
    hostname: "example.github.io",
  });
  vi.stubGlobal("navigator", {
    storage: {
      persisted: async () => false,
      persist: permission.mockReset().mockResolvedValue(true),
    },
  });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => memory.set(k, v),
    removeItem: (k: string) => memory.delete(k),
  });
  vi.stubGlobal("indexedDB", new IDBFactory());
  const enc = new TextEncoder();
  const stream = new Blob([JSON.stringify(fixture)])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const body = new Uint8Array(65536);
  const compressed = await new Response(stream).arrayBuffer();
  new DataView(body.buffer).setUint32(0, compressed.byteLength);
  body.set(new Uint8Array(compressed), 4);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode("SD01feed.bin") },
    key,
    body,
  );
  packet = await new Blob(["SD01", iv, sealed]).arrayBuffer();
  vi.stubGlobal(
    "fetch",
    network.mockReset().mockImplementation(async () => new Response(packet)),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("restarts with the old encrypted record even when retention is denied", async () => {
  permission.mockResolvedValue(false);
  const reader = await import("./mobile");
  expect(await reader.restore()).toBeUndefined();
  expect(permission).not.toHaveBeenCalled();
  expect(await reader.pair(code)).toEqual(fixture);
  expect(permission).toHaveBeenCalledOnce();
  expect([...memory.values()]).toEqual(["1"]);
  const { readDevice } = await import("./readerStore");
  expect((await readDevice())?.key.extractable).toBe(false);
  vi.resetModules();
  network.mockRejectedValue(new Error("offline"));
  const reopened = await import("./mobile");
  expect(await reopened.restore()).toEqual(fixture);
  expect(await reopened.pair(code)).toEqual(fixture);
  expect(network).toHaveBeenCalledOnce();
  await expect(reopened.pair("x".repeat(43))).rejects.toThrow();
  expect(await reopened.restore()).toEqual(fixture);
});

test("retry database failures without treating them as sign-out", async () => {
  const reader = await import("./mobile");
  await reader.pair(code);
  const open = vi.spyOn(indexedDB, "open");
  open.mockImplementationOnce(() => {
    throw Error("busy");
  });
  expect(await reader.restore()).toEqual(fixture);
  expect(open).toHaveBeenCalledTimes(2);
  open.mockImplementation(() => {
    throw Error("busy");
  });
  await expect(reader.restore()).rejects.toThrow("无法读取配对记录");
});

test("request retention once for a working pre-upgrade pairing", async () => {
  const reader = await import("./mobile");
  await reader.pair(code);
  memory.clear();
  permission.mockClear();
  const saved = await reader.restore();
  expect(saved).toEqual(fixture);
  expect(await reader.restore()).toEqual(fixture);
  expect(permission).toHaveBeenCalledOnce();
});

test("a private link recovers from lost storage, but deliberate unpairing clears the hint", async () => {
  const reader = await import("./mobile");
  await reader.pair(code);
  vi.stubGlobal("indexedDB", new IDBFactory());
  await expect(reader.restore()).rejects.toThrow("找不到阅读密钥");
  expect(await reader.pair(code)).toEqual(fixture);
  await reader.unpair();
  expect(memory.size).toBe(0);
  expect(await reader.restore()).toBeUndefined();
});

test("replace an unreadable cached snapshot using the saved key", async () => {
  const reader = await import("./mobile");
  const { readDevice, saveDevice } = await import("./readerStore");
  await reader.pair(code);
  const saved = await readDevice();
  await saveDevice({ key: saved!.key, packet: new ArrayBuffer(32) });
  expect(await reader.restore()).toEqual(fixture);
  expect(network).toHaveBeenCalledTimes(2);
  expect((await readDevice())?.packet).toEqual(packet);
});
