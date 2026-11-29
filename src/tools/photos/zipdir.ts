// Reads ONLY the central directory at the end of a ZIP (a few KB), to learn each entry's saved date.
// The file contents are streamed separately, so a 1 GB zip never sits in memory.

export async function readZipDates(zip: Blob): Promise<Map<string, Date>> {
  const dates = new Map<string, Date>();
  try {
    const tailSize = Math.min(zip.size, 65_557);
    const tail = new Uint8Array(await zip.slice(zip.size - tailSize).arrayBuffer());
    const tv = new DataView(tail.buffer);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--)
      if (tv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    if (eocd < 0) return dates;
    const cdSize = tv.getUint32(eocd + 12, true);
    const cdOffset = tv.getUint32(eocd + 16, true);
    if (cdOffset === 0xffffffff) return dates; // zip64: skip dates, names still come from the stream
    const cd = new Uint8Array(await zip.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
    const dv = new DataView(cd.buffer);
    let p = 0;
    while (p + 46 <= cd.length && dv.getUint32(p, true) === 0x02014b50) {
      const flags = dv.getUint16(p + 8, true);
      const tm = dv.getUint16(p + 12, true),
        dt = dv.getUint16(p + 14, true);
      const nlen = dv.getUint16(p + 28, true),
        xlen = dv.getUint16(p + 30, true),
        clen = dv.getUint16(p + 32, true);
      const nameBytes = cd.subarray(p + 46, p + 46 + nlen);
      const name = decodeName(nameBytes, (flags & 0x800) !== 0);
      const d = new Date(((dt >> 9) & 0x7f) + 1980, ((dt >> 5) & 0xf) - 1, dt & 0x1f, (tm >> 11) & 0x1f, (tm >> 5) & 0x3f, (tm & 0x1f) * 2);
      if (!isNaN(+d)) dates.set(name, d);
      p += 46 + nlen + xlen + clen;
    }
  } catch {
    /* dates are a bonus; never fail the job for them */
  }
  return dates;
}

/** Same decoding fflate uses: UTF-8 when flagged, else try UTF-8, then old Arabic Windows (cp1256). */
export function decodeName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder().decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes);
  }
}
