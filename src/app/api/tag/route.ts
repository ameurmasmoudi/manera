import { APICallError } from "ai";
import { tagItem } from "@/lib/tagging";

const MAX_BYTES = 4 * 1024 * 1024; // Vercel's request limit is 4.5 MB; the browser shrinks photos first.
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function POST(request: Request) {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return Response.json(
      { error: "Missing GOOGLE_GENERATIVE_AI_API_KEY. Add it to .env.local and restart the dev server." },
      { status: 500 },
    );
  }

  const form = await request.formData();
  const file = form.get("image");

  if (!(file instanceof File)) {
    return Response.json({ error: "Send the photo as form field 'image'." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return Response.json({ error: `Unsupported image type: ${file.type}` }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "Image too large. It should be shrunk in the browser first." }, { status: 413 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const tags = await tagItem(bytes, file.type);
    return Response.json({ tags });
  } catch (error) {
    // Free tier: Gemini answers 429 when you hit the per-minute or per-day limit.
    if (APICallError.isInstance(error) && error.statusCode === 429) {
      return Response.json(
        { error: "Gemini rate limit reached (free tier). Wait a minute and try again." },
        { status: 429 },
      );
    }
    console.error("Tagging failed:", error);
    return Response.json({ error: "Tagging failed. Check the server logs." }, { status: 502 });
  }
}
