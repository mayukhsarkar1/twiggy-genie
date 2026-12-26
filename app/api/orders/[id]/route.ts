import { cancelOrder, trackOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  handle(req, async (u) => trackOrder(u, (await params).id));
export const DELETE = (req: Request, { params }: Ctx) =>
  handle(req, async (u) => cancelOrder(u, (await params).id));
