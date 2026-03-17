import { execSync } from "child_process";
import { openai } from "@ai-sdk/openai";
import { generateText } from "ai";
import { EscrowEvent, AgentRole } from "@/lib/types";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function runMpCommand(cmd: string): string {
  try {
    const result = execSync(cmd, {
      encoding: "utf-8",
      timeout: 30000,
      env: { ...process.env, PATH: process.env.PATH },
    });
    return result.trim();
  } catch (e: unknown) {
    const error = e as Error;
    return JSON.stringify({ error: error.message });
  }
}

function getWallets(): Record<string, string> {
  try {
    const raw = runMpCommand("mp wallet list --json");
    const wallets = JSON.parse(raw);
    const map: Record<string, string> = {};
    if (Array.isArray(wallets)) {
      for (const w of wallets) {
        map[w.name] = w.address || w.publicKey || "";
      }
    }
    return map;
  } catch {
    return {
      main: "BUYER_WALLET_ADDRESS",
      escrow: "ESCROW_WALLET_ADDRESS",
      seller: "SELLER_WALLET_ADDRESS",
    };
  }
}

function getBalance(wallet: string): string {
  try {
    const raw = runMpCommand(
      `mp token balance list --wallet ${wallet} --chain solana --json`
    );
    const balances = JSON.parse(raw);
    if (Array.isArray(balances)) {
      const usdc = balances.find(
        (b: { mint?: string; symbol?: string }) =>
          b.mint === USDC_MINT || b.symbol === "USDC"
      );
      return usdc ? usdc.amount || usdc.balance || "0" : "0";
    }
    return "0";
  } catch {
    return "0";
  }
}

async function callAgent(
  role: AgentRole,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  try {
    const { text } = await generateText({
      model: openai("gpt-4o-mini"),
      system: systemPrompt,
      prompt: userPrompt,
      maxTokens: 500,
    });
    return text;
  } catch {
    // Fallback responses when no API key
    const fallbacks: Record<AgentRole, string> = {
      buyer: "I'll post this task and deposit the USDC into escrow. Let's get this done!",
      seller:
        "I accept this task. Let me work on it and deliver a quality result.",
      judge:
        "I'll review the delivery carefully and make a fair judgment on the quality.",
    };
    return fallbacks[role];
  }
}

function createEvent(
  agent: AgentRole,
  type: EscrowEvent["type"],
  content: string,
  txHash?: string
): EscrowEvent {
  return { agent, type, content, timestamp: Date.now(), txHash };
}

function encodeEvent(event: EscrowEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(req: Request) {
  const { task, reward } = await req.json();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: EscrowEvent) => {
        controller.enqueue(new TextEncoder().encode(encodeEvent(event)));
      };

      try {
        // Phase 1: Setup - get wallet info
        send(
          createEvent("buyer", "status", "Initializing escrow protocol...")
        );
        await sleep(500);

        const wallets = getWallets();
        const buyerAddr =
          wallets["main"] || wallets["funded"] || "BUYER_SIMULATED_ADDR";
        const escrowAddr = wallets["escrow"] || "ESCROW_SIMULATED_ADDR";
        const sellerAddr =
          wallets["funded-sol"] || wallets["seller"] || "SELLER_SIMULATED_ADDR";

        send(
          createEvent(
            "buyer",
            "action",
            `Wallets loaded. Buyer: ${truncAddr(buyerAddr)}, Escrow: ${truncAddr(escrowAddr)}`
          )
        );
        await sleep(300);

        // Get real balance
        const balance = getBalance("main");
        send(
          createEvent(
            "buyer",
            "action",
            `Buyer USDC balance: ${balance || "N/A"} USDC`
          )
        );
        await sleep(500);

        // Phase 2: Buyer posts the task
        send(
          createEvent(
            "buyer",
            "thinking",
            `Evaluating task: "${task}" for ${reward} USDC...`
          )
        );
        await sleep(800);

        const buyerResponse = await callAgent(
          "buyer",
          `You are a Buyer agent in an escrow protocol. You post tasks and deposit USDC for workers. Be concise and professional. Respond in 1-2 sentences.`,
          `You want to post this task: "${task}" with a reward of ${reward} USDC. Announce that you're posting the task and depositing funds into escrow.`
        );
        send(createEvent("buyer", "message", buyerResponse));
        await sleep(500);

        // Simulate escrow deposit
        const depositTxHash = `sim_${Date.now().toString(36)}_deposit`;
        send(
          createEvent(
            "buyer",
            "tx",
            `[SIMULATION] Depositing ${reward} USDC to escrow ${truncAddr(escrowAddr)}`,
            depositTxHash
          )
        );
        send(
          createEvent(
            "buyer",
            "action",
            `Would execute: mp token transfer --wallet main --chain solana --to ${escrowAddr} --token ${USDC_MINT} --amount ${reward}`
          )
        );
        await sleep(1000);

        send(
          createEvent(
            "buyer",
            "status",
            `Escrow funded with ${reward} USDC. Waiting for seller...`
          )
        );
        await sleep(600);

        // Phase 3: Seller accepts and works
        send(
          createEvent("seller", "thinking", "New task detected! Reviewing...")
        );
        await sleep(800);

        const sellerAccept = await callAgent(
          "seller",
          `You are a Seller agent in an escrow protocol. You accept tasks, do the work, and deliver results. Be enthusiastic and professional. Respond in 1-2 sentences.`,
          `A new task has been posted: "${task}" with ${reward} USDC in escrow. Accept the task and say you'll start working.`
        );
        send(createEvent("seller", "message", sellerAccept));
        await sleep(500);

        send(
          createEvent(
            "seller",
            "action",
            `Task accepted. Seller address: ${truncAddr(sellerAddr)}`
          )
        );
        await sleep(800);

        send(createEvent("seller", "thinking", "Working on the task..."));
        await sleep(1500);

        // Seller does the actual work
        const sellerWork = await callAgent(
          "seller",
          `You are a Seller agent who just completed a task. You must deliver your output. If it's a creative task, actually create the content. Be concise.`,
          `Complete this task and deliver the result: "${task}". Show your actual deliverable.`
        );
        send(createEvent("seller", "message", `Delivery:\n\n${sellerWork}`));
        await sleep(500);

        send(
          createEvent(
            "seller",
            "status",
            "Work delivered! Waiting for judge review..."
          )
        );
        await sleep(800);

        // Phase 4: Judge evaluates
        send(
          createEvent("judge", "thinking", "Reviewing the delivery...")
        );
        await sleep(1000);

        const judgeVerdict = await callAgent(
          "judge",
          `You are a Judge agent in an escrow protocol. You evaluate deliveries and decide whether to release payment. Be fair and analytical. You MUST include a verdict: either "APPROVED - release payment" or "REJECTED - refund buyer". Respond in 2-3 sentences with your reasoning.`,
          `Task: "${task}" for ${reward} USDC.\n\nDelivery from seller:\n${sellerWork}\n\nEvaluate the quality and provide your verdict.`
        );
        send(createEvent("judge", "message", judgeVerdict));
        await sleep(500);

        const approved =
          judgeVerdict.toLowerCase().includes("approved") ||
          judgeVerdict.toLowerCase().includes("release");

        if (approved) {
          // Release payment to seller
          send(
            createEvent("judge", "action", "Verdict: APPROVED. Releasing escrow funds to seller.")
          );
          await sleep(500);

          const releaseTxHash = `sim_${Date.now().toString(36)}_release`;
          send(
            createEvent(
              "judge",
              "tx",
              `[SIMULATION] Releasing ${reward} USDC from escrow to seller ${truncAddr(sellerAddr)}`,
              releaseTxHash
            )
          );
          send(
            createEvent(
              "judge",
              "action",
              `Would execute: mp token transfer --wallet escrow --chain solana --to ${sellerAddr} --token ${USDC_MINT} --amount ${reward}`
            )
          );
          await sleep(800);

          send(
            createEvent("buyer", "message", "Payment released. Task complete!")
          );
          send(
            createEvent(
              "seller",
              "message",
              `Received ${reward} USDC. Thank you!`
            )
          );
          send(
            createEvent(
              "judge",
              "status",
              "Escrow settled. All parties satisfied."
            )
          );
        } else {
          // Refund buyer
          send(
            createEvent("judge", "action", "Verdict: REJECTED. Refunding escrow to buyer.")
          );
          await sleep(500);

          const refundTxHash = `sim_${Date.now().toString(36)}_refund`;
          send(
            createEvent(
              "judge",
              "tx",
              `[SIMULATION] Refunding ${reward} USDC from escrow to buyer ${truncAddr(buyerAddr)}`,
              refundTxHash
            )
          );
          await sleep(800);

          send(
            createEvent("buyer", "message", "Refund received. Looking for another seller.")
          );
          send(
            createEvent("seller", "message", "Task rejected. I'll improve next time.")
          );
          send(
            createEvent("judge", "status", "Escrow refunded. Protocol complete.")
          );
        }
      } catch (err: unknown) {
        const error = err as Error;
        send(
          createEvent(
            "judge",
            "status",
            `Error in escrow flow: ${error.message}`
          )
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

function truncAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
