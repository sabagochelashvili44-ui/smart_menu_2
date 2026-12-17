/** Combine the route timeout with the incoming request abort signal. */
export function combineChefAbortSignals(
  timeoutMs: number,
  requestSignal?: AbortSignal,
): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!requestSignal) return timeout;
  if (requestSignal.aborted) return requestSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeout, requestSignal]);
  }
  const controller = new AbortController();
  const abortFrom = (signal: AbortSignal) => {
    if (!controller.signal.aborted) controller.abort(signal.reason);
  };
  timeout.addEventListener("abort", () => abortFrom(timeout), { once: true });
  requestSignal.addEventListener("abort", () => abortFrom(requestSignal), {
    once: true,
  });
  return controller.signal;
}

export function throwIfAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  const reason = signal.reason;
  throw reason instanceof Error
    ? reason
    : new DOMException("The operation was aborted.", "AbortError");
}
