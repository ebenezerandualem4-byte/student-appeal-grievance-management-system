"use client";

import { useSearchParams } from "next/navigation";
import type { MockScenario } from "@/types/case.types";

// Reviewers can add ?mock=slow | empty | error to any page to preview that state.
export function useScenario(): MockScenario {
  const value = useSearchParams().get("mock");
  return value === "slow" || value === "empty" || value === "error" ? value : "normal";
}

/** Keeps the chosen scenario when navigating between pages. */
export function withScenario(href: string, scenario: MockScenario) {
  return scenario === "normal" ? href : `${href}?mock=${scenario}`;
}