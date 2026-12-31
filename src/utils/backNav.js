import { useEffect, useRef } from "react";

const handlers = [];
let browserOverlaySync = false;
let overlaySeq = 1;
let suppressedPopCount = 0;

export function setBrowserOverlaySync(enabled) {
  browserOverlaySync = Boolean(enabled);
}

export function consumeSuppressedPop() {
  if (suppressedPopCount > 0) {
    suppressedPopCount -= 1;
    return true;
  }
  return false;
}

/**
 * Registers a LIFO back-navigation interceptor (Android hardware back / gesture
 * and mobile browser popstate). Return true to consume the event.
 */
export function registerBackHandler(fn) {
  handlers.push(fn);
  return () => {
    const idx = handlers.lastIndexOf(fn);
    if (idx >= 0) handlers.splice(idx, 1);
  };
}

export function runTopBackHandler() {
  for (let i = handlers.length - 1; i >= 0; i--) {
    try {
      if (handlers[i]()) return true;
    } catch {
      // ignore interceptor errors
    }
  }
  return false;
}

/**
 * React hook that pushes a close/back handler while `active` is true.
 * In mobile browsers (non-APK), pushes a lightweight history guard so pressing
 * Back closes the topmost overlay instead of exiting the site at depth 0.
 */
export function useBackHandler(active, onBack) {
  const cbRef = useRef(onBack);
  cbRef.current = onBack;

  useEffect(() => {
    if (!active) return undefined;
    let pushedId = null;
    if (browserOverlaySync && typeof window !== "undefined") {
      pushedId = overlaySeq++;
      const cur = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      window.history.pushState({ ...cur, tdOverlay: pushedId }, "");
    }
    const unregister = registerBackHandler(() => {
      if (typeof cbRef.current === "function") {
        cbRef.current();
        return true;
      }
      return false;
    });
    return () => {
      unregister();
      if (pushedId !== null && typeof window !== "undefined" && window.history.state?.tdOverlay === pushedId) {
        suppressedPopCount += 1;
        window.history.back();
      }
    };
  }, [active]);
}
