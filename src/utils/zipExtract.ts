export interface ExtractedZipEntry {
  name: string;
  basename: string;
  bytes: Uint8Array;
  mimeType: string;
  isTextChat: boolean;
  isImage: boolean;
  isVideo: boolean;
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const VIDEO_MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogg: 'video/ogg',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
};

function getLowerExt(filename: string): string {
  const clean = filename.split('/').pop() || filename;
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

function classifyZipEntry(name: string): {
  mimeType: string;
  isTextChat: boolean;
  isImage: boolean;
  isVideo: boolean;
} {
  const ext = getLowerExt(name);
  if (ext === 'txt') {
    return { mimeType: 'text/plain', isTextChat: true, isImage: false, isVideo: false };
  }
  if (IMAGE_MIME_BY_EXT[ext]) {
    return {
      mimeType: IMAGE_MIME_BY_EXT[ext],
      isTextChat: false,
      isImage: true,
      isVideo: false,
    };
  }
  if (VIDEO_MIME_BY_EXT[ext]) {
    return {
      mimeType: VIDEO_MIME_BY_EXT[ext],
      isTextChat: false,
      isImage: false,
      isVideo: true,
    };
  }
  return {
    mimeType: 'application/octet-stream',
    isTextChat: false,
    isImage: false,
    isVideo: false,
  };
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'المتصفح الحالي لا يدعم فك ضغط ملفات ZIP تلقائياً. يمكنك استخراج الملفات واختيار ملف الدردشة والصور والفيديوهات معاً.'
    );
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  await writer.write(copy);
  await writer.close();
  const decompressed = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(decompressed);
}

/**
 * Lightweight zero-dependency ZIP reader supporting Store (0) and Deflate (8)
 * entries—ideal for WhatsApp "Export Chat with Media" (.zip) archives.
 */
export async function extractWhatsAppZipArchive(
  buffer: ArrayBuffer | Uint8Array
): Promise<ExtractedZipEntry[]> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory record (PK\x05\x06)
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minEocdOffset; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('ملف ZIP غير صالح أو تالف.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries: ExtractedZipEntry[] = [];

  let cursor = centralDirOffset;
  for (let idx = 0; idx < totalEntries && cursor + 46 <= bytes.length; idx += 1) {
    const sig = view.getUint32(cursor, true);
    if (sig !== 0x02014b50) break;

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const rawName = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + nameLen)
    );
    cursor += 46 + nameLen + extraLen + commentLen;

    if (
      !rawName ||
      rawName.endsWith('/') ||
      rawName.startsWith('__MACOSX/') ||
      rawName.includes('..')
    ) {
      continue;
    }

    if (localHeaderOffset + 30 > bytes.length) continue;
    const localSig = view.getUint32(localHeaderOffset, true);
    if (localSig !== 0x04034b50) continue;

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = Math.min(bytes.length, dataStart + compressedSize);
    if (dataStart > dataEnd) continue;

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let contentBytes: Uint8Array;
    if (compressionMethod === 0) {
      contentBytes = new Uint8Array(compressedSlice);
    } else if (compressionMethod === 8) {
      contentBytes = await inflateRawBytes(compressedSlice);
    } else {
      continue;
    }

    const basename = rawName.split('/').pop() || rawName;
    const classification = classifyZipEntry(basename);
    if (!classification.isTextChat && !classification.isImage && !classification.isVideo) {
      continue;
    }

    entries.push({
      name: rawName,
      basename,
      bytes: contentBytes,
      ...classification,
    });
  }

  return entries;
}
