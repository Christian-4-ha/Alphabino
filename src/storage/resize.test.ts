import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitInto, resizeImage } from './resize';

describe('fitInto', () => {
  it.each([
    [6000, 4000, 1024, 683], [4000, 6000, 683, 1024], [8064, 6048, 1024, 768],
    [800, 600, 800, 600], [1024, 1024, 1024, 1024], [20000, 3, 1024, 1],
  ])('%i × %i becomes %i × %i', (width, height, w, h) => {
    expect(fitInto(width, height, 1024)).toEqual({ width: w, height: h });
  });
});

describe('resizeImage', () => {
  const calls: string[] = [];
  let size = { width: 6000, height: 4000 };
  let isDrawn = true;
  let result: Blob | null;
  let canvas: { width: number; height: number };

  class FakeImage {
    naturalWidth = 0;
    naturalHeight = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(url: string) {
      if (url === '') return;
      queueMicrotask(() => {
        if (size.width === 0) return this.onerror?.();
        Object.assign(this, { naturalWidth: size.width, naturalHeight: size.height });
        this.onload?.();
      });
    }
    removeAttribute = () => { calls.push('image released'); };
  }

  beforeEach(() => {
    calls.length = 0;
    size = { width: 6000, height: 4000 };
    isDrawn = true;
    result = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    canvas = { width: 0, height: 0 };
    const context = {
      globalCompositeOperation: 'source-over',
      drawImage: (_image: unknown, _x: number, _y: number, w: number, h: number) => { calls.push(`draw ${w} × ${h}`); },
      getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, isDrawn ? 255 : 0]) }),
      fillRect() { calls.push(`fill ${this.globalCompositeOperation}`); },
    };
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('document', {
      createElement: () => Object.assign(canvas, {
        getContext: () => context,
        toBlob: (done: (blob: Blob | null) => void) => {
          calls.push(`encode ${canvas.width} × ${canvas.height}`);
          done(result);
        },
      }),
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => { calls.push(`revoke ${url}`); });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('makes 6000 × 4000 fit into 1024, on white, and releases everything', async () => {
    const { bytes, mime } = await resizeImage(new Blob(['photo']));
    expect([...new Uint8Array(bytes)]).toEqual([1, 2, 3]);
    expect(mime).toBe('image/jpeg');
    expect(calls).toEqual([
      'draw 1024 × 683', 'fill destination-over', 'encode 1024 × 683', 'image released', 'revoke blob:photo',
    ]);
    // Safari keeps the memory of a canvas for a while otherwise.
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it('never enlarges', async () => {
    size = { width: 300, height: 200 };
    await resizeImage(new Blob(['photo']));
    expect(calls[0]).toBe('draw 300 × 200');
  });

  it.each([
    ['cannot be read', () => { size = { width: 0, height: 0 }; }],
    ['was too large to be drawn', () => { isDrawn = false; }],
    ['cannot be encoded', () => { result = null; }],
  ])('rejects a file that %s, and still releases everything', async (_case, prepare) => {
    prepare();
    await expect(resizeImage(new Blob(['photo']))).rejects.toThrow();
    expect(calls.slice(-2)).toEqual(['image released', 'revoke blob:photo']);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });
});
