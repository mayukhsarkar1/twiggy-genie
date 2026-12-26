import { z } from "zod";
import { placeOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

const body = z.object({ confirmationId: z.string() });

export const POST = (req: Request) =>
  handle(req, async (u) => placeOrder(u, body.parse(await req.json()).confirmationId));
