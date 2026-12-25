import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { restaurants, dishes } from "../db/schema";
import r from "../data/restaurants.json";
import d from "../data/dishes.json";

const db = drizzle(neon(process.env.DATABASE_URL!));

async function main() {
    await db.insert(restaurants).values(
        r.map(({ open_hours, is_open, price_band, ...x }) => ({
            ...x, openHours: open_hours, isOpen: is_open, priceBand: price_band,
        })),
    ).onConflictDoNothing();

    const rows = d.map(({ restaurant_id, veg_type, jain_friendly, spice_level, prep_minutes, ...x }) => ({
        ...x,
        restaurantId: restaurant_id,
        vegType: veg_type as "veg" | "egg" | "nonveg",
        jainFriendly: jain_friendly,
        spiceLevel: spice_level,
        prepMinutes: prep_minutes,
    }));
    // insert in batches to keep each request small
    for (let i = 0; i < rows.length; i += 500) {
        await db.insert(dishes).values(rows.slice(i, i + 500)).onConflictDoNothing();
    }
    console.log(`Seeded ${r.length} restaurants, ${rows.length} dishes`);
}

main();