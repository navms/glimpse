import fs from "node:fs";

const MAX_HEADER = 262_144;

function typeSize(type: number): number {
  switch (type) {
    case 1:
    case 2:
    case 6:
    case 7:
      return 1;
    case 3:
    case 8:
      return 2;
    case 4:
    case 9:
      return 4;
    case 5:
    case 10:
    case 11:
    case 12:
      return 8;
    default:
      return 1;
  }
}

function parseTiff(b: Buffer): number | null {
  if (b.length < 8) return null;
  const le = b[0] === 0x49 && b[1] === 0x49;
  const be = b[0] === 0x4d && b[1] === 0x4d;
  if (!le && !be) return null;
  const u16 = (o: number) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o: number) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  if (u16(2) !== 42) return null;
  const ifd0 = u32(4);
  if (ifd0 < 8 || ifd0 > b.length) return null;

  const dates: string[] = [];
  const readIfd = (off: number, wanted: Set<number>) => {
    if (off + 2 > b.length) return;
    const count = u16(off);
    if (count > 512) return;
    for (let i = 0; i < count; i++) {
      const entry = off + 2 + i * 12;
      if (entry + 12 > b.length) return;
      const tag = u16(entry);
      if (!wanted.has(tag)) continue;
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      const size = typeSize(type) * n;
      if (size <= 0 || size > 4096) continue;
      const valueOffset = size > 4 ? u32(entry + 8) : entry + 8;
      if (valueOffset + size > b.length) continue;
      const text = b
        .toString("ascii", valueOffset, valueOffset + size)
        .replace(/\0[\s\S]*$/, "")
        .trim();
      if (text) dates.push(text);
    }
  };

  readIfd(ifd0, new Set([0x0132]));

  const count = u16(ifd0);
  for (let i = 0; i < count; i++) {
    const entry = ifd0 + 2 + i * 12;
    if (entry + 12 > b.length) break;
    if (u16(entry) === 0x8769) {
      const exifIfd = u32(entry + 8);
      readIfd(exifIfd, new Set([0x9003, 0x9004]));
    }
  }

  for (const text of dates) {
    const m = text.match(
      /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/,
    );
    if (!m) continue;
    const year = Number(m[1]);
    if (year < 1900 || year > 2100) continue;
    const t = new Date(
      year,
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6]),
    ).getTime();
    if (!Number.isNaN(t)) return t;
  }
  return null;
}

/** Reads EXIF DateTimeOriginal from a JPEG header. Returns null for non-JPEG. */
export async function readExifDate(file: string): Promise<number | null> {
  let handle: fs.promises.FileHandle | undefined;
  try {
    handle = await fs.promises.open(file, "r");
    const buf = Buffer.alloc(MAX_HEADER);
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    if (bytesRead < 12) return null;
    const view = buf.subarray(0, bytesRead);
    if (view[0] !== 0xff || view[1] !== 0xd8) return null;

    let off = 2;
    while (off + 4 <= view.length) {
      if (view[off] !== 0xff) break;
      const marker = view[off + 1];
      if (
        marker === 0xd8 ||
        marker === 0x01 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        off += 2;
        continue;
      }
      const size = view.readUInt16BE(off + 2);
      if (size < 2) break;
      if (marker === 0xe1) {
        const end = Math.min(off + 2 + size, view.length);
        const seg = view.subarray(off + 4, end);
        if (
          seg.length > 6 &&
          seg.toString("ascii", 0, 4) === "Exif" &&
          seg[4] === 0 &&
          seg[5] === 0
        ) {
          const ms = parseTiff(seg.subarray(6));
          if (ms) return ms;
        }
      }
      off += 2 + size;
    }
    return null;
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}
