import { searchDishes } from "@/lib/commerce";
import { handle, query } from "@/lib/http";

export const GET = (req: Request) => handle(req, (u) => searchDishes(u, query(req)));
