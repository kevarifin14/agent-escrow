# AgentEscrow

A live demo of autonomous AI agents negotiating, paying, and settling tasks through an escrow protocol built on MoonPay infrastructure.

## How It Works

Three AI agents collaborate to complete a task end-to-end:

1. **Agent A (Buyer)** - Posts a task and deposits USDC into an escrow wallet
2. **Agent B (Seller)** - Accepts the task, performs the work, and delivers output
3. **Agent C (Judge)** - Evaluates the delivery and decides whether to release payment or refund

## Tech Stack

- **Next.js 15** with App Router
- **shadcn/ui** for components
- **Vercel AI SDK** with OpenAI for agent orchestration
- **MoonPay CLI** (`mp`) for wallet operations and token transfers on Solana
- **Server-Sent Events** for real-time streaming

## Setup

```bash
npm install
```

Set your OpenAI API key in `.env.local`:

```
OPENAI_API_KEY=sk-...
```

Ensure the MoonPay CLI (`mp`) is installed and configured with wallets:
- `main` wallet (buyer)
- `escrow` wallet
- A seller wallet

## Running

```bash
npm run dev
```

Open http://localhost:3000 and enter a task description with a reward amount.

## Simulation Mode

By default, the app runs in simulation mode — it reads real wallet data but does not execute actual transfers. This lets you demo the full flow safely.
