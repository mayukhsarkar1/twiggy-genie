export type Profile = { diet: "veg" | "jain" | "eggetarian" | "nonveg"; allergens: string[] };
type Food = { vegType: "veg" | "egg" | "nonveg"; jainFriendly: boolean; allergens: string[] };

export const HIGH_VALUE = 2000;

// Returns why this user must not eat the dish, or null if it is safe
export function dishViolation(user: Profile, dish: Food): string | null {
  const hit = dish.allergens.filter((a) => user.allergens.includes(a));
  if (hit.length) return `contains your allergen: ${hit.join(", ")}`;
  if (user.diet === "veg" && dish.vegType !== "veg") return "not vegetarian";
  if (user.diet === "jain" && !(dish.vegType === "veg" && dish.jainFriendly)) return "not Jain";
  if (user.diet === "eggetarian" && dish.vegType === "nonveg") return "not eggetarian";
  return null;
}

type Point = { lat: number; lng: number };

// Prep time plus travel at about 20 km/h (3 minutes per km)
export function etaMinutes(prepMinutes: number, from: Point, to: Point) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(to.lat - from.lat) / 2) ** 2 +
    Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h));
  return Math.ceil(prepMinutes + km * 3);
}

export function orderStatus(placedAt: Date, eta: number, cancelledAt: Date | null, now = new Date()) {
  if (cancelledAt) return "CANCELLED";
  const done = (now.getTime() - placedAt.getTime()) / (eta * 60_000);
  if (done < 0.05) return "PLACED";
  if (done < 0.15) return "ACCEPTED";
  if (done < 0.6) return "PREPARING";
  if (done < 1) return "OUT_FOR_DELIVERY";
  return "DELIVERED";
}
