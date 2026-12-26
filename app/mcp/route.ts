import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { getUserId } from "../../lib/auth";
import {
  AppError, addToCart, cancelOrder, getMenu, placeOrder, previewOrder,
  searchDishes, searchRestaurants, trackOrder, viewCart,
} from "../../lib/commerce";

const restaurant = z.looseObject({
  id: z.string(), name: z.string(), city: z.string(),
  cuisine: z.string(), rating: z.number(), isOpen: z.boolean(),
});
const dish = z.looseObject({
  id: z.string(), restaurantId: z.string(), name: z.string(),
  vegType: z.string(), jainFriendly: z.boolean(), spiceLevel: z.number(),
  allergens: z.array(z.string()), price: z.number(), prepMinutes: z.number(), rating: z.number(),
});
const item = z.object({
  dishId: z.string(), name: z.string(), quantity: z.number(),
  price: z.number(), lineTotal: z.number(),
});
const cart = {
  restaurant: z.object({ id: z.string(), name: z.string() }).nullable(),
  items: z.array(item),
  total: z.number(),
  etaMinutes: z.number(),
  address: z.string(),
  overBudget: z.boolean(),
};
const order = {
  orderId: z.string(), status: z.string(), items: z.array(item),
  total: z.number(), etaMinutes: z.number(), placedAt: z.string(),
};

// Business errors go back to the model as text so it can recover
async function run(fn: () => Promise<object>) {
  try {
    const data = (await fn()) as Record<string, unknown>;
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    const text = e instanceof AppError ? e.message : "Server error";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

function buildServer(userId: string) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  server.registerTool("search_restaurants", {
    description:
      "Find open restaurants in the user's city, plus matching dishes that are safe for their diet and allergies. Use the dish ids with add_to_cart.",
    inputSchema: {
      query: z.string().optional().describe("Part of a dish name, e.g. biryani"),
      cuisine: z.string().optional(),
      veg: z.boolean().optional(),
      maxPrice: z.number().positive().optional().describe("Highest price per dish in rupees"),
      minRating: z.number().optional(),
      minSpice: z.number().int().min(1).max(5).optional().describe("Use 4 for spicy"),
      maxEtaMinutes: z.number().positive().optional(),
      limit: z.number().int().min(1).max(20).default(10),
    },
    outputSchema: { restaurants: z.array(restaurant), dishes: z.array(dish) },
  }, (f) => run(async () => ({
    restaurants: await searchRestaurants(userId, f),
    dishes: await searchDishes(userId, f),
  })));

  server.registerTool("get_menu", {
    description: "Menu of one restaurant, limited to dishes that are safe for this user.",
    inputSchema: { restaurantId: z.string() },
    outputSchema: { restaurant, dishes: z.array(dish) },
  }, ({ restaurantId }) => run(() => getMenu(userId, restaurantId)));

  server.registerTool("add_to_cart", {
    description: "Add a dish to the cart. A negative quantity reduces or removes it.",
    inputSchema: { dishId: z.string(), quantity: z.number().int().default(1) },
    outputSchema: cart,
  }, ({ dishId, quantity }) => run(() => addToCart(userId, dishId, quantity)));

  server.registerTool("view_cart", {
    description: "Show the current cart.",
    inputSchema: {},
    outputSchema: cart,
  }, () => run(() => viewCart(userId)));

  server.registerTool("preview_order", {
    description:
      "Check the cart and get a confirmation id. Show the preview to the user and wait for their yes before place_order.",
    inputSchema: {
      maxTotal: z.number().positive().optional().describe("The user's spending limit for this order"),
      confirmHighValue: z.boolean().optional()
        .describe("Set only after the user separately approves a total above 2000 rupees"),
    },
    outputSchema: {
      ...cart,
      confirmationId: z.string().nullable(),
      expiresAt: z.string().optional(),
      needsHighValueConfirmation: z.boolean().optional(),
      message: z.string().optional(),
    },
  }, (opts) => run(() => previewOrder(userId, opts)));

  server.registerTool("place_order", {
    description: "Place the order. Call only after the user has said yes to the preview.",
    inputSchema: { confirmationId: z.string() },
    outputSchema: order,
  }, ({ confirmationId }) => run(() => placeOrder(userId, confirmationId)));

  server.registerTool("track_order", {
    description: "Current status of an order.",
    inputSchema: { orderId: z.string() },
    outputSchema: order,
  }, ({ orderId }) => run(() => trackOrder(userId, orderId)));

  server.registerTool("cancel_order", {
    description: "Cancel an order that is not being prepared yet.",
    inputSchema: { orderId: z.string() },
    outputSchema: order,
  }, ({ orderId }) => run(() => cancelOrder(userId, orderId)));

  return server;
}

// Stateless: a fresh server per request, which suits serverless hosting
async function handler(req: Request) {
  const userId = await getUserId(req);
  if (!userId)
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await buildServer(userId).connect(transport);
  return transport.handleRequest(req);
}

export { handler as GET, handler as POST, handler as DELETE };
