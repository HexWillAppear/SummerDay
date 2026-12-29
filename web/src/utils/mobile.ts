import type { Feed, Health, Item } from "../types/feed";
import {
  markPaired,
  previouslyPaired,
  readDevice,
  removeDevice,
  retained,
  saveDevice,
  type Device,
} from "./readerStore";
type Snapshot = { feed: Feed; status: Health; repository: string };
const magic = "SD01";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let active: Device | undefined;
let pending: string | undefined;
let lastVerified = 0;

// Strip the fragment before any UI or external resource is loaded.
if (location.hash.startsWith("#pair=")) {
  pending = location.hash.slice(6);
  history.replaceState(null, "", location.pathname + location.search);
}
export const hasPairRequest = () => pending !== undefined;
export async function decode<T>(
  packet: ArrayBuffer,
  key: CryptoKey,
  name: string,
): Promise<T> {
  const header = new Uint8Array(packet, 0, 4);
  if (decoder.decode(header) !== magic || packet.byteLength % 65536 !== 32)
    throw Error("Invalid packet");
  const body = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(packet, 4, 12),
      additionalData: encoder.encode(magic + name),
    },
    key,
    new Uint8Array(packet, 16),
  );
  const size = new DataView(body).getUint32(0);
  const stream = new Blob([new Uint8Array(body, 4, size)])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}
async function fetchPacket(name: string) {
  const owner = location.hostname.split(".")[0];
  const repo = location.pathname.split("/")[1];
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo))
    throw Error("Invalid site");
  const url =
    "https://api.github.com/repos/" +
    owner +
    "/" +
    repo +
    "/contents/" +
    name +
    "?ref=mobile-data";
  const raw =
    "https://raw.githubusercontent.com/" +
    owner +
    "/" +
    repo +
    "/mobile-data/" +
    name;
  let failure: unknown;
  for (const address of [raw, url]) {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(address, {
        headers:
          address === url ? { Accept: "application/vnd.github.raw+json" } : {},
        signal: ctrl.signal,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      if (!r.ok) throw Error("暂时无法读取云端快照。");
      return await r.arrayBuffer();
    } catch (e) {
      failure = e;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw failure;
}
async function snapshot(device: Device) {
  const result = await decode<Snapshot>(device.packet, device.key, "feed.bin");
  if (
    result.feed.schemaVersion !== 1 ||
    !Array.isArray(result.feed.items) ||
    !/^[a-zA-Z0-9-]+\/[\w.-]+$/.test(result.repository)
  )
    throw Error("快照格式无法识别。");
  return result;
}
async function download(key: CryptoKey) {
  const device = { key, packet: await fetchPacket("feed.bin") };
  const result = await snapshot(device);
  await saveDevice(device);
  active = device;
  lastVerified = Date.now();
  return result;
}

async function openReader(key: CryptoKey, saved?: Device) {
  // Authenticate the cache with the supplied key, even when opened from a
  // shortcut. Never show another reader's cached data on a key mismatch.
  if (saved?.packet) {
    const cached = { key, packet: saved.packet };
    const result = await snapshot(cached).catch(() => undefined);
    if (result) {
      active = cached;
      markPaired(true);
      lastVerified = 0;
      return result;
    }
  }
  // A damaged packet can be replaced without replacing a valid device key.
  return download(key);
}

export async function pair(code: string) {
  const value = code.trim().split("#pair=").at(-1)!;
  if (!/^[a-zA-Z0-9_-]{43}$/.test(value)) throw Error("配对码格式有误。");
  const bytes = Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/") + "="),
    (x) => x.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    bytes,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  // An explicit private link can restore access after local data was cleared.
  const saved = await readDevice().catch(() => undefined);
  const result = await openReader(key, saved);
  pending = undefined;
  void retained(true);
  return result;
}
export async function restore() {
  if (hasPairRequest()) return pair(pending!);
  const device = await readDevice();
  if (!device) return;
  const migrate = !previouslyPaired();
  const result = await openReader(device.key, device);
  // Readers paired before the retention feature get the same one-time request.
  if (migrate) void retained(true);
  return result;
}
export async function refresh(force = false) {
  const device = active;
  if (!device || (!force && Date.now() - lastVerified < 240000)) return;
  lastVerified = Date.now();
  const next = { key: device.key, packet: await fetchPacket("feed.bin") };
  const data = await snapshot(next);
  if (active !== device) return;
  const old = await snapshot(device);
  if (Date.parse(data.feed.generatedAt!) < Date.parse(old.feed.generatedAt!))
    throw Error("已保留更新的本机快照。");
  if (active !== device) return;
  await saveDevice(next);
  if (active !== device) return;
  active = next;
  return data;
}
export async function unpair() {
  const previous = active;
  active = undefined;
  try {
    await removeDevice();
    pending = undefined;
  } catch (error) {
    active = previous;
    throw error;
  }
}
export async function historyMonth(month: string) {
  if (!active || !/^\d{4}-\d{2}$/.test(month)) throw Error();
  const name = month + ".bin";
  return decode<{ items: Item[] }>(await fetchPacket(name), active.key, name);
}
