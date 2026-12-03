// Browser-only image helpers. Phone photos are often 3-10 MB; we shrink them
// before anything else so uploads stay well under Vercel's 4.5 MB limit.

export async function shrinkImage(file: Blob, maxSide = 1280, quality = 0.9): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = drawToCanvas(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  bitmap.close();
  return canvasToBlob(canvas, "image/jpeg", quality);
}

/*
 * Background removal runs on the device with RMBG-1.4 (BRIA AI), 8-bit quantized (~44 MB).
 * It replaced @imgly's ISNet, which dropped whole sleeves of dark clothes or left them see-through.
 * License: free for non-commercial use only; selling the app needs a BRIA licence or another model.
 */
const RMBG_URL = "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx";
const RMBG_SIZE = 1024;
let rmbg: Promise<import("onnxruntime-web").InferenceSession> | null = null;

/** Downloads the model once; later visits read it from the browser's Cache Storage. */
async function loadModel(onProgress?: (fraction: number) => void): Promise<ArrayBuffer> {
  const cache = "caches" in globalThis ? await caches.open("manera-models") : null;
  const hit = await cache?.match(RMBG_URL);
  if (hit) return hit.arrayBuffer();

  const res = await fetch(RMBG_URL);
  if (!res.ok || !res.body) throw new Error(`Could not download the background model (${res.status}).`);
  const total = Number(res.headers.get("content-length")) || 44_403_226;
  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress?.(Math.min(1, loaded / total));
  }
  const bytes = await new Blob(chunks).arrayBuffer();
  await cache?.put(RMBG_URL, new Response(bytes)).catch(() => {}); // a full disk only costs a re-download
  return bytes;
}

function session(onProgress?: (fraction: number) => void) {
  rmbg ??= (async () => {
    const ort = await import("onnxruntime-web");
    // The runtime's .wasm files come from the CDN copy of the exact installed version.
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;
    return ort.InferenceSession.create(await loadModel(onProgress), { executionProviders: ["wasm"] });
  })().catch((e) => {
    rmbg = null; // let the next photo retry
    throw e;
  });
  return rmbg;
}

/** Removes the background in the browser and returns a transparent PNG at the photo's size. */
export async function cutOut(image: Blob, onProgress?: (fraction: number) => void): Promise<Blob> {
  const model = await session(onProgress);
  const ort = await import("onnxruntime-web");
  const bitmap = await createImageBitmap(image);
  const { width, height } = bitmap;

  // Model input: the photo squashed to 1024x1024, RGB planes, (value / 255 - 0.5).
  const pixels = drawToCanvas(bitmap, RMBG_SIZE, RMBG_SIZE).getContext("2d")!.getImageData(0, 0, RMBG_SIZE, RMBG_SIZE).data;
  const plane = RMBG_SIZE * RMBG_SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    input[i] = pixels[i * 4] / 255 - 0.5;
    input[plane + i] = pixels[i * 4 + 1] / 255 - 0.5;
    input[2 * plane + i] = pixels[i * 4 + 2] / 255 - 0.5;
  }
  const { output } = await model.run({ input: new ort.Tensor("float32", input, [1, 3, RMBG_SIZE, RMBG_SIZE]) });

  // Model output: one 1024x1024 mask. Stretch it to 0..1 (as BRIA does) and use it as alpha.
  const mask = output.data as Float32Array;
  let min = Infinity, max = -Infinity;
  for (const v of mask) { if (v < min) min = v; if (v > max) max = v; }
  const range = max - min || 1;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskCanvas.height = RMBG_SIZE;
  const maskCtx = maskCanvas.getContext("2d")!;
  const maskPixels = maskCtx.createImageData(RMBG_SIZE, RMBG_SIZE);
  for (let i = 0; i < plane; i++) maskPixels.data[i * 4 + 3] = Math.round(((mask[i] - min) / range) * 255);
  maskCtx.putImageData(maskPixels, 0, 0);

  // The photo at full size, then keep only where the (resized) mask is opaque.
  const canvas = drawToCanvas(bitmap, width, height);
  bitmap.close();
  const ctx = canvas.getContext("2d")!;
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(maskCanvas, 0, 0, width, height);
  return canvasToBlob(canvas, "image/png", 1);
}

/**
 * Puts a transparent cutout on a white background as a JPEG.
 * We keep the transparent PNG for display, but send this version to the model:
 * transparency can render as black, which confuses color detection.
 */
export async function onWhite(cutout: Blob, quality = 0.9): Promise<Blob> {
  const bitmap = await createImageBitmap(cutout);
  const canvas = drawToCanvas(bitmap, bitmap.width, bitmap.height, "#ffffff");
  bitmap.close();
  return canvasToBlob(canvas, "image/jpeg", quality);
}

function drawToCanvas(bitmap: ImageBitmap, width: number, height: number, background?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode image."))), type, quality),
  );
}
