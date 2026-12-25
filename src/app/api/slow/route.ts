/** Notes in the log that converting an old favourite took long. Numbers only: no titles, IDs or anything about the person. */
export async function POST(req: Request) {
  const body = await req.text().catch(() => "");
  if (body.length > 200) return new Response(null, { status: 413 });
  try {
    const { kind, took, began, status } = JSON.parse(body);
    if ((kind !== "artist" && kind !== "album") || ![took, began, status].every((n) => Number.isInteger(n) && n >= 0 && n < 1e7)) throw 0;
    console.warn(`Slow favourite: ${kind}, ${took} ms, began after ${began} ms, status ${status}`);
  } catch {
    return new Response(null, { status: 400 });
  }
  return new Response(null, { status: 204 });
}
