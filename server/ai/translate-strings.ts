// Файл: C:\fe-infinity-lt-clone\fe-infinity-lt\server\ai\translate-strings.ts
import generateText from "@/ai/lib/generate-text.ts";

export async function translateStrings(
  strings: string[],
  targetLanguage: string,
): Promise<string[]> {
  if (strings.length === 0) return [];

  const systemMessage = `Pro game localizer. Translate EN UI strings to ${targetLanguage}.
Rules:
- Natural tone, keep style.
- Keep specifiers (%s, {name}) & HTML tags intact.
- Keep numbers/names unless established translation exists.
- Output EXACTLY one line per input: "N::translation".
- No explanations. Empty input = empty output.`;

  const userMessage = strings
    .map((s, i) => `${i + 1}::${s.replace(/\n/g, " ")}`)
    .join("\n");

  const response = await generateText({
    systemMessage,
    userMessage,
    temperature: 0.2,
    model: "fast",
  });

  const parsed: string[] = new Array(strings.length).fill("");
  const regex = /^(\d+)::(.*)$/;
  for (const rawLine of response.split(/\r?\n/)) {
    const m = rawLine.trim().match(regex);
    if (m) {
      const idx = parseInt(m[1], 10) - 1;
      if (idx >= 0 && idx < strings.length) {
        parsed[idx] = m[2];
      }
    }
  }

  for (let i = 0; i < parsed.length; i++) {
    if (parsed[i] === "") parsed[i] = strings[i];
  }

  return parsed;
}