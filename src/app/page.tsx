"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { EscrowEvent, AgentRole } from "@/lib/types";

const agentConfig: Record<
  AgentRole,
  { label: string; color: string; bgColor: string; avatarBg: string; initial: string }
> = {
  buyer: {
    label: "Buyer Agent",
    color: "text-blue-400",
    bgColor: "bg-blue-500/10 border-blue-500/20",
    avatarBg: "bg-blue-600",
    initial: "B",
  },
  seller: {
    label: "Seller Agent",
    color: "text-green-400",
    bgColor: "bg-green-500/10 border-green-500/20",
    avatarBg: "bg-green-600",
    initial: "S",
  },
  judge: {
    label: "Judge Agent",
    color: "text-orange-400",
    bgColor: "bg-orange-500/10 border-orange-500/20",
    avatarBg: "bg-orange-600",
    initial: "J",
  },
};

const typeBadge: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  thinking: { label: "Thinking", variant: "secondary" },
  action: { label: "Action", variant: "outline" },
  message: { label: "Message", variant: "default" },
  tx: { label: "Transaction", variant: "destructive" },
  status: { label: "Status", variant: "secondary" },
};

export default function Home() {
  const [task, setTask] = useState("");
  const [reward, setReward] = useState("1");
  const [events, setEvents] = useState<EscrowEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const buyerRef = useRef<HTMLDivElement>(null);
  const sellerRef = useRef<HTMLDivElement>(null);
  const judgeRef = useRef<HTMLDivElement>(null);
  const txLogRef = useRef<HTMLDivElement>(null);

  const scrollRefs: Record<AgentRole, React.RefObject<HTMLDivElement | null>> = {
    buyer: buyerRef,
    seller: sellerRef,
    judge: judgeRef,
  };

  const scrollToBottom = useCallback((role?: AgentRole) => {
    if (role && scrollRefs[role].current) {
      scrollRefs[role].current!.scrollTop = scrollRefs[role].current!.scrollHeight;
    }
    if (txLogRef.current) {
      txLogRef.current.scrollTop = txLogRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    if (events.length > 0) {
      const lastEvent = events[events.length - 1];
      scrollToBottom(lastEvent.agent);
    }
  }, [events, scrollToBottom]);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + 2, 95));
    }, 300);
    return () => clearInterval(interval);
  }, [running]);

  const startEscrow = async () => {
    if (!task.trim() || running) return;
    setEvents([]);
    setRunning(true);
    setProgress(0);

    try {
      const res = await fetch("/api/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: task.trim(), reward: parseFloat(reward) || 1 }),
      });

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event: EscrowEvent = JSON.parse(line.slice(6));
              setEvents((prev) => [...prev, event]);
            } catch {
              // skip malformed events
            }
          }
        }
      }
    } catch (err) {
      console.error("Stream error:", err);
    } finally {
      setRunning(false);
      setProgress(100);
    }
  };

  const agentEvents = (role: AgentRole) => events.filter((e) => e.agent === role);
  const txEvents = events.filter((e) => e.type === "tx" || e.type === "action");

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b border-border px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 via-green-500 to-orange-500 flex items-center justify-center text-white font-bold text-sm">
              AE
            </div>
            <div>
              <h1 className="text-xl font-bold">AgentEscrow</h1>
              <p className="text-xs text-muted-foreground">
                AI agents negotiate, pay, and settle through escrow
              </p>
            </div>
          </div>
          <Badge variant="outline" className="text-xs">
            Simulation Mode
          </Badge>
        </div>
      </header>

      {/* Task Input */}
      <div className="border-b border-border px-6 py-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="text-sm font-medium text-muted-foreground mb-1.5 block">
                Task Description
              </label>
              <Input
                placeholder='e.g. "Write a haiku about Solana"'
                value={task}
                onChange={(e) => setTask(e.target.value)}
                disabled={running}
                onKeyDown={(e) => e.key === "Enter" && startEscrow()}
                className="h-10"
              />
            </div>
            <div className="w-32">
              <label className="text-sm font-medium text-muted-foreground mb-1.5 block">
                Reward (USDC)
              </label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={reward}
                onChange={(e) => setReward(e.target.value)}
                disabled={running}
                className="h-10"
              />
            </div>
            <Button
              onClick={startEscrow}
              disabled={running || !task.trim()}
              className="h-10 px-6"
            >
              {running ? "Running..." : "Start Escrow"}
            </Button>
          </div>
          {running && (
            <Progress value={progress} className="mt-3 h-1" />
          )}
        </div>
      </div>

      {/* Main Three-Column Layout */}
      <div className="flex-1 overflow-hidden px-6 py-4">
        <div className="max-w-7xl mx-auto h-full grid grid-cols-3 gap-4" style={{ height: "calc(100vh - 300px)" }}>
          {(["buyer", "seller", "judge"] as AgentRole[]).map((role) => {
            const config = agentConfig[role];
            const roleEvents = agentEvents(role);

            return (
              <Card key={role} className={`flex flex-col border ${config.bgColor}`}>
                <CardHeader className="pb-3 pt-4 px-4">
                  <div className="flex items-center gap-2">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className={`${config.avatarBg} text-white text-sm font-bold`}>
                        {config.initial}
                      </AvatarFallback>
                    </Avatar>
                    <CardTitle className={`text-sm font-semibold ${config.color}`}>
                      {config.label}
                    </CardTitle>
                    {running && roleEvents.length > 0 && (
                      <div className="ml-auto">
                        <span className="relative flex h-2 w-2">
                          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${config.avatarBg}`} />
                          <span className={`relative inline-flex rounded-full h-2 w-2 ${config.avatarBg}`} />
                        </span>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <Separator />
                <CardContent className="flex-1 overflow-hidden p-0">
                  <ScrollArea className="h-full">
                    <div ref={scrollRefs[role]} className="p-3 space-y-2">
                      {roleEvents.length === 0 && !running && (
                        <p className="text-xs text-muted-foreground text-center py-8">
                          Waiting for task...
                        </p>
                      )}
                      {roleEvents.map((event, i) => (
                        <EventBubble key={i} event={event} />
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Transaction Log */}
      <div className="border-t border-border px-6 py-3">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Transaction Log
            </span>
            {txEvents.length > 0 && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {txEvents.length}
              </Badge>
            )}
          </div>
          <div
            ref={txLogRef}
            className="max-h-28 overflow-y-auto space-y-1 font-mono text-xs"
          >
            {txEvents.length === 0 ? (
              <p className="text-muted-foreground">No transactions yet.</p>
            ) : (
              txEvents.map((event, i) => (
                <div key={i} className="flex items-center gap-2 text-muted-foreground">
                  <span className={agentConfig[event.agent].color}>
                    [{event.agent.toUpperCase()}]
                  </span>
                  <span className="text-foreground/70">{event.content}</span>
                  {event.txHash && (
                    <Badge variant="outline" className="text-[10px] font-mono px-1">
                      {event.txHash}
                    </Badge>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EventBubble({ event }: { event: EscrowEvent }) {
  const badge = typeBadge[event.type] || typeBadge.message;
  const isTx = event.type === "tx";

  return (
    <div className={`rounded-lg px-3 py-2 text-sm ${
      isTx
        ? "bg-purple-500/10 border border-purple-500/20"
        : event.type === "thinking"
          ? "bg-muted/50 border border-border/50 italic"
          : "bg-card/50 border border-border/50"
    }`}>
      <div className="flex items-center gap-1.5 mb-1">
        <Badge variant={badge.variant} className="text-[10px] px-1.5 py-0 h-4">
          {badge.label}
        </Badge>
        {event.txHash && (
          <code className="text-[10px] text-muted-foreground font-mono">
            {event.txHash}
          </code>
        )}
      </div>
      <p className="text-xs leading-relaxed whitespace-pre-wrap">{event.content}</p>
    </div>
  );
}
