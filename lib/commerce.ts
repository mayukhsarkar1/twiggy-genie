import { createHash } from "node:crypto";
import { and, asc, desc, eq, gt, gte, ilike, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { cartItems, confirmations, dishes, orders, restaurants, users } from "../db/schema";
import { db } from "./db";
import { HIGH_VALUE, dishViolation, etaMinutes, orderStatus } from "./rules";

export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// Never select "description": it is untrusted and must not reach the LLM
const restaurantFields = {
  id: restaurants.id, name: restaurants.name, city: restaurants.city,
  cuisine: restaurants.cuisine, rating: restaurants.rating, isOpen: restaurants.isOpen,
  lat: restaurants.lat, lng: restaurants.lng,
};

async function getUser(userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new AppError("Unknown user", 401);
  return user;
}

export const searchSchema = z.object({
  query: z.string().optional(),
  cuisine: z.string().optional(),
  veg: z.stringbool().or(z.boolean()).optional(),
  maxPrice: z.coerce.number().positive().optional(),
  minRating: z.coerce.number().optional(),
  minSpice: z.coerce.number().int().min(1).max(5).optional(),
  maxEtaMinutes: z.coerce.number().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
type Search = z.input<typeof searchSchema>;

// Dishes this user can safely order, from open restaurants in their city
export async function searchDishes(userId: string, input: Search) {
  const f = searchSchema.parse(input);
  const user = await getUser(userId);
  const rows = await db
    .select({ dish: dishes, restaurant: restaurantFields })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(and(
      eq(restaurants.city, user.city),
      eq(restaurants.isOpen, true),
      f.query ? ilike(dishes.name, `%${f.query}%`) : undefined,
      f.cuisine ? ilike(restaurants.cuisine, f.cuisine) : undefined,
      f.veg ? eq(dishes.vegType, "veg") : undefined,
      f.maxPrice ? lte(dishes.price, f.maxPrice) : undefined,
      f.minRating ? gte(restaurants.rating, f.minRating) : undefined,
      f.minSpice ? gte(dishes.spiceLevel, f.minSpice) : undefined,
    ))
    .orderBy(desc(dishes.rating), asc(dishes.price));

  return rows
    .filter(({ dish }) => !dishViolation(user, dish))
    .map(({ dish, restaurant }) => ({
      ...dish,
      restaurantName: restaurant.name,
      etaMinutes: etaMinutes(dish.prepMinutes, restaurant, user),
    }))
    .filter((d) => !f.maxEtaMinutes || d.etaMinutes <= f.maxEtaMinutes)
    .slice(0, f.limit);
}

export async function searchRestaurants(userId: string, input: Search) {
  const f = searchSchema.parse(input);
  const found = await searchDishes(userId, { ...f, limit: 50 });
  const user = await getUser(userId);
  const all = await db.select(restaurantFields).from(restaurants)
    .where(and(eq(restaurants.city, user.city), eq(restaurants.isOpen, true)))
    .orderBy(desc(restaurants.rating));
  const dishFilter = f.query || f.veg || f.maxPrice || f.minSpice || f.maxEtaMinutes;
  const ids = new Set(found.map((d) => d.restaurantId));
  return all
    .filter((r) => !f.cuisine || r.cuisine.toLowerCase() === f.cuisine.toLowerCase())
    .filter((r) => !f.minRating || r.rating >= f.minRating)
    .filter((r) => !dishFilter || ids.has(r.id))
    .slice(0, f.limit);
}

export async function getMenu(userId: string, restaurantId: string) {
  const user = await getUser(userId);
  const [restaurant] = await db.select(restaurantFields).from(restaurants)
    .where(eq(restaurants.id, restaurantId));
  if (!restaurant) throw new AppError("Restaurant not found", 404);
  const menu = await db.select().from(dishes).where(eq(dishes.restaurantId, restaurantId));
  return { restaurant, dishes: menu.filter((d) => !dishViolation(user, d)) };
}

async function loadCart(userId: string) {
  return db
    .select({ quantity: cartItems.quantity, dish: dishes, restaurant: restaurantFields })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(asc(dishes.id));
}

function summarise(rows: Awaited<ReturnType<typeof loadCart>>, user: Awaited<ReturnType<typeof getUser>>) {
  const items = rows.map(({ quantity, dish }) => ({
    dishId: dish.id, name: dish.name, quantity, price: dish.price, lineTotal: dish.price * quantity,
  }));
  const total = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const first = rows[0];
  return {
    restaurant: first ? { id: first.restaurant.id, name: first.restaurant.name } : null,
    items,
    total,
    etaMinutes: first
      ? etaMinutes(Math.max(...rows.map((r) => r.dish.prepMinutes)), first.restaurant, user)
      : 0,
    address: user.address,
    overBudget: total > user.budget,
  };
}

export async function viewCart(userId: string) {
  return summarise(await loadCart(userId), await getUser(userId));
}

// A negative quantity reduces the line; reaching zero removes it
export async function addToCart(userId: string, dishId: string, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity === 0 || Math.abs(quantity) > 100)
    throw new AppError("Invalid quantity");
  const user = await getUser(userId);
  const [row] = await db
    .select({ dish: dishes, restaurant: restaurantFields })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId));
  if (!row) throw new AppError("Dish not found", 404);

  const cart = await loadCart(userId);
  const current = cart.find((c) => c.dish.id === dishId)?.quantity ?? 0;
  const next = current + quantity;
  const where = and(eq(cartItems.userId, userId), eq(cartItems.dishId, dishId));

  // Removing is always allowed; adding must pass every rule
  if (quantity > 0) {
    const problem = dishViolation(user, row.dish);
    if (problem) throw new AppError(`Cannot add ${row.dish.name}: ${problem}`);
    if (!row.restaurant.isOpen) throw new AppError("This restaurant is closed");
    if (row.restaurant.city !== user.city) throw new AppError("This restaurant is not in your city");
    if (cart.some((c) => c.restaurant.id !== row.restaurant.id))
      throw new AppError("Your cart has items from another restaurant. Remove them first.");
  }

  if (next <= 0) await db.delete(cartItems).where(where);
  else
    await db.insert(cartItems).values({ userId, dishId, quantity: next })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: next } });
  return viewCart(userId);
}

// Validates the whole cart again and fingerprints exactly what will be ordered
async function checkedCart(userId: string) {
  const user = await getUser(userId);
  const rows = await loadCart(userId);
  if (!rows.length) throw new AppError("Cart is empty");
  for (const { dish, restaurant } of rows) {
    const problem = dishViolation(user, dish);
    if (problem) throw new AppError(`Remove ${dish.name}: ${problem}`);
    if (!restaurant.isOpen) throw new AppError("This restaurant is closed");
  }
  const cart = summarise(rows, user);
  const hash = createHash("sha256")
    .update(JSON.stringify([cart.items, cart.address]))
    .digest("hex");
  return { cart, hash };
}

export async function previewOrder(
  userId: string,
  opts: { maxTotal?: number; confirmHighValue?: boolean } = {},
) {
  const { cart, hash } = await checkedCart(userId);
  if (opts.maxTotal && cart.total > opts.maxTotal)
    throw new AppError(`Total ₹${cart.total} is above your limit of ₹${opts.maxTotal}`);
  if (cart.total > HIGH_VALUE && !opts.confirmHighValue)
    return {
      ...cart,
      confirmationId: null,
      needsHighValueConfirmation: true,
      message: `Total ₹${cart.total} is above ₹${HIGH_VALUE}. Ask the user, then preview again with confirmHighValue.`,
    };
  const expiresAt = new Date(Date.now() + 5 * 60_000);
  const [c] = await db.insert(confirmations)
    .values({ userId, cartHash: hash, total: cart.total, expiresAt })
    .returning({ id: confirmations.id });
  return { ...cart, confirmationId: c.id, expiresAt: expiresAt.toISOString() };
}

export async function placeOrder(userId: string, confirmationId: string) {
  const invalid = () => new AppError("Invalid or expired confirmation id. Preview the order again.");
  if (!z.uuid().safeParse(confirmationId).success) throw invalid();
  const { cart, hash } = await checkedCart(userId);

  // One UPDATE claims the id, so it cannot be used twice
  const [claimed] = await db.update(confirmations)
    .set({ usedAt: sql`now()` })
    .where(and(
      eq(confirmations.id, confirmationId),
      eq(confirmations.userId, userId),
      eq(confirmations.cartHash, hash),
      isNull(confirmations.usedAt),
      gt(confirmations.expiresAt, new Date()),
    ))
    .returning({ id: confirmations.id });
  if (!claimed) throw invalid();

  const [inserted] = await db.batch([
    db.insert(orders)
      .values({ userId, items: cart.items, total: cart.total, etaMinutes: cart.etaMinutes })
      .returning({ id: orders.id }),
    db.delete(cartItems).where(eq(cartItems.userId, userId)),
  ]);
  return trackOrder(userId, inserted[0].id);
}

export async function trackOrder(userId: string, orderId: string) {
  const [order] = z.uuid().safeParse(orderId).success
    ? await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    : [];
  if (!order) throw new AppError("Order not found", 404);
  return {
    orderId: order.id,
    status: orderStatus(order.placedAt, order.etaMinutes, order.cancelledAt),
    items: order.items,
    total: order.total,
    etaMinutes: order.etaMinutes,
    placedAt: order.placedAt.toISOString(),
  };
}

export async function cancelOrder(userId: string, orderId: string) {
  const order = await trackOrder(userId, orderId);
  if (order.status !== "PLACED" && order.status !== "ACCEPTED")
    throw new AppError(`Cannot cancel an order that is ${order.status}`);
  await db.update(orders).set({ cancelledAt: new Date() }).where(eq(orders.id, orderId));
  return trackOrder(userId, orderId);
}
