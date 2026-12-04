type SupportImageErrorCode = "imageTooLarge" | "imageUnsupported" | "imageProcessingError";

export class SupportImageError extends Error {
  readonly code: SupportImageErrorCode;

  constructor(code: SupportImageErrorCode) {
    super(code);
    this.code = code;
  }
}

const maxOriginalBytes = 10 * 1024 * 1024;
const maxImageBytes = 1_048_576;
const maxEdge = 1600;
const jpegQualities = [0.86, 0.75, 0.64, 0.53, 0.42, 0.31];

function imageType(header: Uint8Array) {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return "image/jpeg";
  if (png.every((byte, index) => byte === header[index])) return "image/png";

  const signature = String.fromCharCode(...header);
  if (signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP") return "image/webp";
  if (signature.slice(4, 8) === "ftyp") {
    const majorBrand = signature.slice(8, 12);
    if (/^(heic|heix|hevc|hevx|heis|heim|hevm|hevs)$/.test(majorBrand)) return "image/heic";
    if (majorBrand === "mif1" || majorBrand === "msf1") return "image/heif";
  }
}

async function base64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 32_768) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 32_768)));
  }
  return btoa(parts.join(""));
}

export async function prepareSupportImage(file: File): Promise<{ blob: Blob; data: string }> {
  if (file.size > maxOriginalBytes) throw new SupportImageError("imageTooLarge");

  let url: string | undefined;
  const canvas = document.createElement("canvas");
  try {
    const type = imageType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!type) throw new SupportImageError("imageUnsupported");

    url = URL.createObjectURL(file.type === type ? file : file.slice(0, file.size, type));
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new SupportImageError("imageUnsupported");
    }

    const { naturalWidth, naturalHeight } = image;
    const longest = Math.max(naturalWidth, naturalHeight);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context || !naturalWidth || !naturalHeight) throw new SupportImageError("imageProcessingError");

    for (const edge of new Set([Math.min(maxEdge, longest), Math.min(1200, longest)])) {
      const scale = edge / longest;
      canvas.width = Math.max(1, Math.round(naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(naturalHeight * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of jpegQualities) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob?.size || blob.type !== "image/jpeg") throw new SupportImageError("imageProcessingError");
        if (blob.size <= maxImageBytes) return { blob, data: await base64(blob) };
      }
    }
    throw new SupportImageError("imageProcessingError");
  } catch (error) {
    if (error instanceof SupportImageError) throw error;
    throw new SupportImageError("imageProcessingError");
  } finally {
    if (url) URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
