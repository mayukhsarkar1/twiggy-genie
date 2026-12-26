import { searchRestaurants } from "@/lib/commerce";
import { handle, query } from "@/lib/http";

export const GET = (req: Request) => handle(req, (u) => searchRestaurants(u, query(req)));
