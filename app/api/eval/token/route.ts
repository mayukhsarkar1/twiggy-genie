import { signToken } from "@/lib/auth";
import { createUser, profileSchema } from "@/lib/users";

export async function POST(req: Request) {
  const body = profileSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid profile" }, { status: 400 });

  const id = crypto.randomUUID();
  const user = await createUser(`eval-${id}@test.local`, id, body.data);
  if (!user) return Response.json({ error: "Unknown city" }, { status: 400 });

  return Response.json({ token: await signToken(user.id) });
}
