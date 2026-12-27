import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";

// Server-only verification endpoint. It does not return the secret or any answer key.
// Assisted submissions are deliberately flagged and must not enter competitive rankings.
export async function POST(req: Request) {
  const expected = process.env.QUIZ_ASSIST_CODE_HASH;
  if (!expected || expected === "PASTE_SHA256_HASH_HERE") {
    return NextResponse.json({ error: "Assisted mode is not configured." }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const candidate = typeof body.code === "string" ? body.code : "";
  if (!candidate || candidate.length > 256) return NextResponse.json({ valid: false }, { status: 400 });
  const actual = createHash("sha256").update(candidate).digest("hex");
  const a = Buffer.from(actual); const b = Buffer.from(expected);
  const valid = a.length === b.length && timingSafeEqual(a, b);
  return NextResponse.json({ valid });
}
