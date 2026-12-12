import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Returns a function with a permanently stable identity that always calls the
 * latest `fn`. Use it for callbacks passed to memoized list items so the items
 * don't all re-render whenever the parent re-renders.
 *
 * Only call the returned function from event handlers / effects, not during render.
 */
export function useStableCallback<A extends any[], R>(
  fn: ((...args: A) => R) | undefined,
): (...args: A) => R | undefined {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current?.(...args), []);
}
