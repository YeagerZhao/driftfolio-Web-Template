const TONE_VARIABLES: Record<string, string> = {
  gold: "var(--c-gold)",
  steel: "var(--c-steel)",
  olive: "var(--c-olive)",
  navy: "var(--c-navy)",
};

export function toneVar(tone: string) {
  return TONE_VARIABLES[tone] || "var(--accent)";
}
