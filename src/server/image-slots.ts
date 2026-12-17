import "server-only";

const shared = globalThis as typeof globalThis & {
  tpcImageProcessors?: number;
};
export function processingSlot() {
  const used = shared.tpcImageProcessors ?? 0;
  if (used >= 2) return null;
  shared.tpcImageProcessors = used + 1;
  return () => {
    shared.tpcImageProcessors = (shared.tpcImageProcessors ?? 1) - 1;
  };
}
