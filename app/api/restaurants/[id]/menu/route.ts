import { getMenu } from "@/lib/commerce";
import { handle } from "@/lib/http";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(req, async (u) => getMenu(u, (await params).id));
