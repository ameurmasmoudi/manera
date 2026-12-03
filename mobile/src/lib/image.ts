import { Directory, File, Paths } from "expo-file-system";
import { AlphaType, BlendMode, ColorType, ImageFormat, Skia, type SkImage } from "@shopify/react-native-skia";
import { InferenceSession, Tensor } from "onnxruntime-react-native";

/*
 * Photo helpers, run on the phone (same steps as the web's src/lib/image.ts):
 *   shrink → remove the background (RMBG-1.4, on device) → a white-background copy for Gemini.
 * Skia does the pixel work natively; ONNX Runtime runs the model.
 *
 * RMBG-1.4 (BRIA AI), 8-bit quantized (~44 MB), downloaded once and kept in the app's documents.
 * License: free for non-commercial use only; selling the app needs a BRIA licence or another model.
 */
const RMBG_URL = "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx";
const RMBG_SIZE = 1024;
const RMBG_BYTES = 44_403_226;

/** A photo as a Skia image. */
async function load(uri: string): Promise<SkImage> {
  const bytes = await new File(uri).bytes();
  const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
  if (!image) throw new Error("Couldn't read this photo.");
  return image;
}

/** Draws `image` at width × height on a fresh canvas (optionally on a solid background) and returns the result. */
function draw(src: SkImage, width: number, height: number, background?: string, then?: (c: ReturnType<NonNullable<ReturnType<typeof Skia.Surface.MakeOffscreen>>["getCanvas"]>) => void): SkImage {
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (!surface) throw new Error("Couldn't prepare the image.");
  const canvas = surface.getCanvas();
  if (background) canvas.drawColor(Skia.Color(background));
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  canvas.drawImageRect(src, Skia.XYWHRect(0, 0, src.width(), src.height()), Skia.XYWHRect(0, 0, width, height), paint);
  then?.(canvas);
  surface.flush();
  // A CPU copy: readPixels and encoding work on it everywhere.
  const image = surface.makeImageSnapshot().makeNonTextureImage();
  if (!image) throw new Error("Couldn't prepare the image.");
  return image;
}

/** Writes encoded bytes to a new cache file and returns its uri. */
async function save(bytes: Uint8Array, ext: "jpg" | "png"): Promise<string> {
  const dir = new Directory(Paths.cache, "photos");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  if (bytes.length === 0) throw new Error(`Couldn't encode the ${ext === "png" ? "cut-out" : "photo"}.`);
  const file = new File(dir, `${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`);
  // write() is async in SDK 58: the next step reads this file, so wait for it.
  await file.write(bytes);
  return file.uri;
}

/** Phone photos are big: shrink the long side (uploads must stay under Vercel's 4.5 MB limit). */
export async function shrinkImage(uri: string, maxSide = 1280, quality = 90): Promise<string> {
  const image = await load(uri);
  const scale = Math.min(1, maxSide / Math.max(image.width(), image.height()));
  const small = draw(image, Math.round(image.width() * scale), Math.round(image.height() * scale));
  return save(small.encodeToBytes(ImageFormat.JPEG, quality), "jpg");
}

// ---------- background removal ----------

const modelFile = () => new File(new Directory(Paths.document, "models"), "rmbg-1.4-quantized.onnx");
let session: Promise<InferenceSession> | null = null;

/** Downloads the model the first time (progress 0..1), then loads it. */
function getSession(onProgress?: (fraction: number) => void): Promise<InferenceSession> {
  session ??= (async () => {
    const file = modelFile();
    if (!file.exists) {
      const dir = new Directory(Paths.document, "models");
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      // Download beside it, then rename: an interrupted download never looks like a finished model.
      const part = new File(dir, "rmbg-1.4-quantized.onnx.part");
      if (part.exists) part.delete();
      await File.downloadFileAsync(RMBG_URL, part, {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) => onProgress?.(Math.min(1, bytesWritten / (totalBytes > 0 ? totalBytes : RMBG_BYTES))),
      });
      await part.move(file);
    }
    return InferenceSession.create(file.uri.replace(/^file:\/\//, ""));
  })().catch((e) => {
    session = null; // let the next photo retry
    throw e instanceof Error ? new Error(`Background removal isn't available: ${e.message}`) : e;
  });
  return session;
}

/** True once the model has been downloaded (the first cut-out takes longer). */
export const modelReady = () => modelFile().exists;

/** Removes the background on the phone; returns a transparent PNG at the photo's size. */
export async function cutOut(uri: string, onProgress?: (fraction: number) => void): Promise<string> {
  const model = await getSession(onProgress);
  const photo = await load(uri);
  const { width, height } = { width: photo.width(), height: photo.height() };

  // Model input: the photo squashed to 1024x1024, RGB planes, (value / 255 - 0.5).
  const squashed = draw(photo, RMBG_SIZE, RMBG_SIZE);
  const pixels = squashed.readPixels(0, 0, {
    width: RMBG_SIZE, height: RMBG_SIZE, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul,
  }) as Uint8Array | null;
  if (!pixels) throw new Error("Couldn't read the photo's pixels.");
  const plane = RMBG_SIZE * RMBG_SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    input[i] = pixels[i * 4] / 255 - 0.5;
    input[plane + i] = pixels[i * 4 + 1] / 255 - 0.5;
    input[2 * plane + i] = pixels[i * 4 + 2] / 255 - 0.5;
  }
  const result = await model.run({ input: new Tensor("float32", input, [1, 3, RMBG_SIZE, RMBG_SIZE]) });
  const mask = result[model.outputNames[0]].data as Float32Array;

  // Stretch the mask to 0..1 (as BRIA does) and turn it into an alpha image.
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < mask.length; i++) { const v = mask[i]; if (v < min) min = v; if (v > max) max = v; }
  const range = max - min || 1;
  const rgba = new Uint8Array(plane * 4);
  for (let i = 0; i < plane; i++) rgba[i * 4 + 3] = Math.round(((mask[i] - min) / range) * 255);
  const maskImage = Skia.Image.MakeImage(
    { width: RMBG_SIZE, height: RMBG_SIZE, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul },
    Skia.Data.fromBytes(rgba), RMBG_SIZE * 4,
  );
  if (!maskImage) throw new Error("Couldn't build the cut-out.");

  // The photo at full size, keeping only where the (resized) mask is opaque.
  const cut = draw(photo, width, height, undefined, (canvas) => {
    const paint = Skia.Paint();
    paint.setBlendMode(BlendMode.DstIn);
    canvas.drawImageRect(maskImage, Skia.XYWHRect(0, 0, RMBG_SIZE, RMBG_SIZE), Skia.XYWHRect(0, 0, width, height), paint);
  });
  return save(cut.encodeToBytes(ImageFormat.PNG, 100), "png");
}

/**
 * The cut-out on white, as a JPEG. The transparent PNG is kept for display, this one goes to Gemini:
 * transparency can render as black, which confuses color detection.
 */
export async function onWhite(uri: string): Promise<string> {
  const image = await load(uri);
  return save(draw(image, image.width(), image.height(), "#ffffff").encodeToBytes(ImageFormat.JPEG, 90), "jpg");
}
