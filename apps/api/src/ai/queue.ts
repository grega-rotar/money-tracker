import { AiError } from "./provider";

/**
 * A small in-process semaphore for model runs: `concurrency` run at once and up to
 * `maxWaiters` wait. Beyond that a run is refused with AiError("busy").
 */
export function createAiQueue(concurrency: number, maxWaiters = 20) {
  let active = 0;
  const waiting: (() => void)[] = [];

  const release = () => {
    active--;
    const next = waiting.shift();
    if (next) {
      active++;
      next();
    }
  };

  return {
    /** True when a new run would be accepted (running or waiting). */
    canAccept(): boolean {
      return active < concurrency || waiting.length < maxWaiters;
    },
    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (active < concurrency) active++;
      else if (waiting.length < maxWaiters) await new Promise<void>((resolve) => waiting.push(resolve));
      else throw new AiError("busy", "AI queue is full");
      try {
        return await fn();
      } finally {
        release();
      }
    },
    get stats() {
      return { active, waiting: waiting.length };
    },
  };
}

export type AiQueue = ReturnType<typeof createAiQueue>;
