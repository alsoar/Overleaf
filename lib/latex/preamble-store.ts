"use client";

import { useSyncExternalStore } from "react";
import { extractKatexMacros } from "@/lib/latex/preamble";

interface MathPreambleState {
  preamble: string;
  macros: Record<string, string>;
}

let state: MathPreambleState = {
  preamble: "",
  macros: {}
};

const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

export function setMathPreamble(preamble: string) {
  state = {
    preamble,
    macros: extractKatexMacros(preamble)
  };
  emitChange();
}

export function useMathPreamble() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
