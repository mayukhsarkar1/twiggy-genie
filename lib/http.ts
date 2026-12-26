import { z } from "zod";
import { getUserId } from "./auth";
import { AppError } from "./commerce";

export async function handle(req: Request, fn: (userId: string) => Promise<unknown>) {
  const userId = await getUserId(req);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await fn(userId));
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return Response.json({ error: "Invalid input" }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export const query = (req: Request) => Object.fromEntries(new URL(req.url).searchParams);
