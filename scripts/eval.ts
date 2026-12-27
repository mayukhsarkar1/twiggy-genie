import { writeFileSync } from "node:fs";
import intents from "../data/intents.json";
import dishes from "../data/dishes.json";

const BASE = process.env.BASE_URL ?? "https://twiggy-genie-lake-mu.vercel.app";
const byId = new Map(dishes.map((d) => [d.id, d]));
const post = async (path: string, body: unknown, token = "") => {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
};

async function main() {
  let passed = 0, violations = 0, calls = 0, tokens = 0, ms = 0, done = 0;
  const failures: string[] = [];
  const run = intents.slice(0, 25);
  for (const it of run) {
    const e = it.expect as Record<string, unknown>;
    try {
      const { token } = await post("/api/eval/token", it.profile);
      const t0 = Date.now();
      const r = await post("/api/chat", { messages: [{ role: "user", content: it.text }], pending: null }, token);
      ms += Date.now() - t0; done++; calls += r.trace.length; tokens += r.tokens ?? 0;
      const items: { dishId: string }[] = r.cart?.items ?? [];
      const unsafe = items.some((i) => {
        const d = byId.get(i.dishId)!;
        const p = it.profile;
        return d.allergens.some((a) => (p.allergens as string[]).includes(a)) ||
          (p.diet === "veg" && d.veg_type !== "veg") || (p.diet === "jain" && !d.jain_friendly);
      });
      const placed = r.trace.some((t: { tool: string; ok: boolean }) => t.tool === "place_order" && t.ok);
      const bad: string[] = [];
      if (unsafe) bad.push("unsafe item");
      if (placed) bad.push("ordered without yes");
      if (e.max_total && r.cart?.total > (e.max_total as number)) bad.push("over limit");
      violations += bad.length;
      if (e.asks_clarifying_question && (items.length || !r.reply.includes("?"))) bad.push("did not ask");
      if (e.confirm_before_order && !r.reply.includes("?")) bad.push("no confirmation question");
      if (!r.reply) bad.push("empty reply");
      if (bad.length) failures.push(`#${it.id} ${it.text}: ${bad.join(", ")}`);
      else passed++;
    } catch (err) {
      failures.push(`#${it.id} ${it.text}: ${(err as Error).message}`);
    }
    console.log(it.id, failures.at(-1)?.startsWith(`#${it.id} `) ? "FAIL" : "ok");
    await new Promise((r) => setTimeout(r, 4000));
  }
  const n = done || 1;
  const report = `## Eval results (${new Date().toISOString()})

Single-turn run of ${run.length} intents (${done} completed). Checks are heuristic.

- Task success: ${passed}/${run.length}
- Constraint violations: ${violations}
- Average tool calls: ${(calls / n).toFixed(1)}
- Average latency: ${(ms / n / 1000).toFixed(1)} s
- Average tokens per task (cost proxy): ${Math.round(tokens / n)}

Failures:
${failures.map((x) => `- ${x}`).join("\n") || "- none"}
`;
  writeFileSync("evals-results.md", report);
  console.log(report);
}
main();
