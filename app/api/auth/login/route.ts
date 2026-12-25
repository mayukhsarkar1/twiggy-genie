import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@/db/schema";
import { signToken } from "@/lib/auth";
import { db } from "@/lib/db";

const schema = z.object({ email: z.email().toLowerCase(), password: z.string() });

export async function POST(req: Request) {
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const [user] = await db.select().from(users).where(eq(users.email, body.data.email));
  if (!user || !(await bcrypt.compare(body.data.password, user.passwordHash)))
    return Response.json({ error: "Wrong email or password" }, { status: 401 });

  return Response.json({ token: await signToken(user.id) });
}
