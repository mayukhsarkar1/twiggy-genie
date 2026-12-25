import { z } from "zod";
import { signToken } from "@/lib/auth";
import { createUser, profileSchema } from "@/lib/users";

const schema = profileSchema.extend({
  email: z.email().toLowerCase(),
  password: z.string().min(8),
  address: z.string().min(1),
});

export async function POST(req: Request) {
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const { email, password, ...profile } = body.data;
  const user = await createUser(email, password, profile);
  if (!user) return Response.json({ error: "Email taken or unknown city" }, { status: 400 });

  return Response.json({ token: await signToken(user.id) });
}
