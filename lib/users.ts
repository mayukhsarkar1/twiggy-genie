import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { restaurants, users } from "../db/schema";

const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;

export const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  city: z.string().min(1),
  budget: z.number().int().positive().default(500),
  address: z.string().min(1).optional(),
});

export async function createUser(
  email: string,
  password: string,
  profile: z.infer<typeof profileSchema>,
) {
  // Use the centre of the city's restaurants as the user's location
  const [place] = await db
    .select({
      city: restaurants.city,
      lat: sql<number>`avg(${restaurants.lat})`.mapWith(Number),
      lng: sql<number>`avg(${restaurants.lng})`.mapWith(Number),
    })
    .from(restaurants)
    .where(sql`lower(${restaurants.city}) = lower(${profile.city})`)
    .groupBy(restaurants.city);
  if (!place) return null;

  const [user] = await db
    .insert(users)
    .values({
      ...profile,
      ...place,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      address: profile.address ?? `Central ${place.city}`,
    })
    .onConflictDoNothing()
    .returning({ id: users.id });
  return user ?? null;
}
