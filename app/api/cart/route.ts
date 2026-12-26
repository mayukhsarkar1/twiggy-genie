import { z } from "zod";
import { addToCart, viewCart } from "@/lib/commerce";
import { handle } from "@/lib/http";

const body = z.object({ dishId: z.string(), quantity: z.number().int().default(1) });

export const GET = (req: Request) => handle(req, (u) => viewCart(u));
export const POST = (req: Request) =>
  handle(req, async (u) => {
    const { dishId, quantity } = body.parse(await req.json());
    return addToCart(u, dishId, quantity);
  });
