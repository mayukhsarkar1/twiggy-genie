import { z } from "zod";
import { previewOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

const body = z.object({
  maxTotal: z.number().positive().optional(),
  confirmHighValue: z.boolean().optional(),
});

export const POST = (req: Request) =>
  handle(req, async (u) => previewOrder(u, body.parse(await req.json().catch(() => ({})))));
