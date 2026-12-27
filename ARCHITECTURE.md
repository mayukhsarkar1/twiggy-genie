# Architecture
```mermaid
flowchart LR
  UI[Genie web] --> Chat["/api/chat + Gemini"] --> MCP["/mcp"]
  Ext[MCP clients] --> MCP
  MCP --> Core[lib/commerce + lib/rules]
  REST["/api/*"] --> Core --> DB[(Neon Postgres)]
```

## Data model
users, restaurants, dishes, cart_items, confirmations, orders.

## Safety
- Allergen and diet rules run in code at add, preview and place time.
- Restaurant descriptions are never selected, so injected text cannot reach the model.
- Confirmation ids are single-use, expire in 5 minutes and are tied to the cart and address.
- Totals above 2,000 rupees need a second approval.

## Trade-offs
- One Next.js app: simple to deploy, but parts scale together.
- Stateless MCP suits serverless, with no server push.
- Order status is computed from elapsed time.
- External MCP clients can place an order without a real human yes.
