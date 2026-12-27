/** Enough for the largest place a picture appears in, on a sharp display. */
const MAX_EDGE = 1024;
const MIME = 'image/jpeg';
const QUALITY = 0.85;
/** Very large photos take an old iPad a few seconds. */
const READ_LIMIT_MS = 20_000;

/** The size of an image that may be `maxEdge` long at most; never larger than it was. */
export function fitInto(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function load(image: HTMLImageElement, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The image takes too long')), READ_LIMIT_MS);
    image.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    image.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Not a readable image'));
    };
    image.src = url;
  });
}

/**
 * Makes a photo small enough to be stored, as a JPEG the right way up and
 * without its metadata, such as the place it was taken. Rejects if the file
 * cannot be read as an image.
 */
export async function resizeImage(file: Blob, maxEdge = MAX_EDGE): Promise<{ bytes: ArrayBuffer; mime: string }> {
  // An image element rather than createImageBitmap or decode(), which unpack
  // the whole photo: 48 megapixels are 190 MB. The canvas has only the size of
  // the result, so Safari's limits for it do not matter. The browser applies
  // the orientation from the EXIF data in both size and drawing.
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    await load(image, url);
    if (image.naturalWidth === 0 || image.naturalHeight === 0) throw new Error('An image without a size');
    const { width, height } = fitInto(image.naturalWidth, image.naturalHeight, maxEdge);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    // Short of memory, Safari draws nothing and says nothing.
    const { data } = context.getImageData(0, 0, width, height);
    let isDrawn = false;
    for (let i = 3; i < data.length && !isDrawn; i += 4) isDrawn = data[i] > 0;
    if (!isDrawn) throw new Error('The image was not drawn');
    // JPEG knows no transparency and would make it black.
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, MIME, QUALITY); });
    if (!blob) throw new Error('The image was not encoded');
    return { bytes: await blob.arrayBuffer(), mime: MIME };
  } finally {
    // Safari frees the memory of images and canvases late if they are only forgotten.
    image.removeAttribute('src');
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
