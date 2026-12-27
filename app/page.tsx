"use client";
import { useState } from "react";

type Msg = { role: "user" | "assistant"; content: string; trace?: { tool: string; input: unknown; ok: boolean }[] };
type Cart = { items: { dishId: string; name: string; quantity: number; lineTotal: number }[]; total: number };

export default function Home() {
  const [token, setToken] = useState("");
  const [f, setF] = useState({ email: "", password: "", diet: "veg", allergens: "", city: "Bengaluru", address: "" });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [cart, setCart] = useState<Cart>();
  const [pending, setPending] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = "border rounded p-2 bg-transparent";

  async function post(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }

  async function start(mode: "demo" | "signup" | "login") {
    setError("");
    const profile = {
      diet: f.diet, city: f.city,
      allergens: f.allergens.split(",").map((a) => a.trim()).filter(Boolean),
    };
    const login = { email: f.email, password: f.password };
    try {
      const data =
        mode === "demo" ? await post("/api/eval/token", profile)
        : mode === "login" ? await post("/api/auth/login", login)
        : await post("/api/auth/signup", { ...profile, ...login, address: f.address });
      setToken(data.token);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function send() {
    if (!text.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(next); setText(""); setBusy(true); setError("");
    try {
      const data = await post("/api/chat", {
        messages: next.map(({ role, content }) => ({ role, content })), pending,
      });
      setMsgs([...next, { role: "assistant", content: data.reply || "Done.", trace: data.trace }]);
      setCart(data.cart); setPending(data.pending);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const field = (k: keyof typeof f, label: string, type = "text") => (
    <input className={box} type={type} placeholder={label} value={f[k]}
      onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  );

  if (!token)
    return (
      <main className="mx-auto flex max-w-sm flex-col gap-2 p-6">
        <h1 className="text-2xl font-bold">Twiggy Genie</h1>
        <select className={box} value={f.diet} onChange={(e) => setF({ ...f, diet: e.target.value })}>
          {["veg", "jain", "eggetarian", "nonveg"].map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className={box} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>
          {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map((c) => <option key={c}>{c}</option>)}
        </select>
        {field("allergens", "Allergens, e.g. peanut,dairy")}
        <button className={box} onClick={() => start("demo")}>Try a demo profile (budget ₹500)</button>
        {field("email", "Email")}
        {field("password", "Password (8+ characters)", "password")}
        {field("address", "Address (for sign up)")}
        <button className={box} onClick={() => start("signup")}>Sign up</button>
        <button className={box} onClick={() => start("login")}>Log in</button>
        <p className="text-red-500">{error}</p>
      </main>
    );

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-4 md:grid-cols-[2fr_1fr]">
      <section className="flex flex-col gap-2">
        {msgs.map((m, i) => (
          <div key={i} className="border rounded p-2">
            <b>{m.role === "user" ? "You" : "Genie"}</b>
            {m.trace?.map((t, j) => (
              <details key={j} className="text-xs opacity-70">
                <summary>{t.ok ? "✓" : "✗"} {t.tool}</summary>
                <pre className="overflow-x-auto">{JSON.stringify(t.input)}</pre>
              </details>
            ))}
            <p className="whitespace-pre-wrap">{m.content}</p>
          </div>
        ))}
        {busy && <p>Thinking…</p>}
        <p className="text-red-500">{error}</p>
        <div className="flex gap-2">
          <input className={`${box} flex-1`} value={text} placeholder="Something spicy under 300"
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          <button className={box} onClick={send}>Send</button>
        </div>
      </section>
      <aside className="border rounded p-3 h-fit">
        <h2 className="font-bold">Cart</h2>
        {cart?.items.map((i) => <p key={i.dishId}>{i.quantity} × {i.name}: ₹{i.lineTotal}</p>)}
        <p className="font-bold">Total ₹{cart?.total ?? 0}</p>
      </aside>
    </main>
  );
}
