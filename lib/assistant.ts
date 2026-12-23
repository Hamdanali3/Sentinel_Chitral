import "server-only";
import Groq from "groq-sdk";
import { FactError, getFacts, TOPICS, type FactQuery, type Topic } from "./facts";
import { comparedToAverage, LEVEL_ADVICE, chanceText, OUTBURST_SIGNS, longDate, shortDate } from "./text";
import { getOutlook } from "./live";
import { getMetrics } from "./data";
import { LEVELS, VALLEYS } from "./valleys";

export type Turn = { role: "user" | "assistant"; text: string };
export type Reply = { text: string; conversation?: string; by: "n8n" | "groq" | "data" };

const clean = (value: string | undefined) => (value ?? "").trim().replace(/^["']|["']$/g, "");

/** Published n8n agent, called through its API channel (POST {input, conversation}). */
async function askN8n(question: string, conversation?: string): Promise<Reply | null> {
  const url = clean(process.env.N8N_AGENT_URL);
  if (!url) return null;
  const call = async (id?: string): Promise<Response> => fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", [clean(process.env.N8N_AGENT_HEADER) || "X-Agent-Key"]: clean(process.env.N8N_AGENT_KEY) },
    body: JSON.stringify({ input: question, ...(id && { conversation: id }) }),
    signal: AbortSignal.timeout(45_000),
  });
  let response = await call(conversation);
  if (response.status === 404 && conversation) response = await call();
  if (!response.ok) throw new Error(`the n8n agent answered ${response.status}`);
  const body = (await response.json()) as { conversation?: { id?: string }; output?: { type: string; content?: { text?: string }[] }[] };
  const text = body.output?.filter((o) => o.type === "message").flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join("\n").trim();
  if (!text) throw new Error("the n8n agent sent an empty answer");
  return { text, conversation: body.conversation?.id, by: "n8n" };
}

const INSTRUCTIONS = `You answer questions on the Sentinel Chitral website, which shows flood risk for eight valleys in Chitral, Pakistan: ${VALLEYS.join(", ")}.
Rules:
- State a level, number, date, flood, lake or accuracy figure only after reading it with the get_facts tool. If the tool returns an error, say what is not available. Never fill a gap from memory.
- If someone reports rising water, a roar upstream, or people in danger, first tell them to move to higher ground now and call Rescue 1122. Then answer.
- Never say a place is safe. "Low" means conditions do not look like those before past floods. A lake can burst without a weather sign.
- The site does not know road conditions, landslides or avalanches. Say so, and give the PDMA number 1700.
- If the person has a fact wrong, correct it plainly with the right one.
- For questions unrelated to floods, weather, lakes, safety or this project, say what you can help with.
Answer in the language of the question, in short plain sentences, without tables or headings.`;

const TOOL: Groq.Chat.Completions.ChatCompletionTool = {
  type: "function",
  function: {
    name: "get_facts",
    description: "Read facts from the site. outlook: today's level in all valleys. valley: one valley in detail with its coming days. floods: recorded floods. replay: what the model says for a past day. lakes: measured lake areas. accuracy: how the model was tested. safety: advice and emergency numbers.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", enum: [...TOPICS] },
        valley: { type: "string", enum: [...VALLEYS] },
        date: { type: "string", description: "YYYY-MM-DD, for replay" },
        year: { type: "string", description: "YYYY, for floods" },
      },
      required: ["topic"],
    },
  },
};

async function askGroq(question: string, history: Turn[]): Promise<Reply | null> {
  const apiKey = clean(process.env.GROQ_API_KEY);
  if (!apiKey) return null;
  const groq = new Groq({ apiKey, timeout: 20_000, maxRetries: 1 });
  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: INSTRUCTIONS },
    ...history.map((t) => ({ role: t.role, content: t.text })),
    { role: "user", content: question },
  ];
  for (let round = 0; round < 5; round++) {
    const { choices } = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile", messages, tools: [TOOL], temperature: 0.2, max_completion_tokens: 900,
    });
    const message = choices[0].message;
    if (!message.tool_calls?.length) return message.content?.trim() ? { text: message.content.trim(), by: "groq" } : null;
    messages.push(message);
    for (const call of message.tool_calls) {
      let result: unknown;
      try {
        const { topic, ...query } = JSON.parse(call.function.arguments) as { topic: Topic } & FactQuery;
        result = await getFacts(topic, query);
      } catch (error) {
        result = { error: error instanceof FactError ? error.message : "This request was not understood." };
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return null;
}

/** No AI service at hand: answer the common questions straight from the data. */
export async function answerFromData(question: string): Promise<Reply> {
  const q = question.toLowerCase();
  const has = (...words: string[]) => words.some((w) => new RegExp(`\\b${w}`).test(q));
  const valley = VALLEYS.find((v) => q.includes(v.toLowerCase())) ?? (q.includes("golen") ? "Golain" : q.includes("bamburet") ? "Bumburet" : undefined);
  const reply = (text: string): Reply => ({ text, by: "data" });
  const steps = (list: string[]) => list.map((s) => `- ${s}`).join("\n");

  if (has("trapped", "stuck", "drown", "roar", "water is rising", "help me", "flood is coming", "muddy")) {
    return reply("Move to higher ground now, away from the stream, and call Rescue 1122. Do not cross moving water. Warn people downstream if you can do it from a safe place.");
  }
  if (has("road", "travel", "drive", "landslide", "avalanche")) {
    return reply("This site does not know road conditions, landslides or avalanches. Ask PDMA Khyber Pakhtunkhwa on 1700 or Rescue on 1122 before you travel.");
  }
  if (has("accura", "trust", "reliab", "correct", "how good", "model")) {
    const { test, split } = await getMetrics();
    const w = test.levels.Watch, d = test.levels.Danger;
    return reply(`The model was trained on ${split.train.floods} floods up to July 2023 and tested on ${split.test.floods} later ones it had never seen. ${w.floodsCaught} of those ${w.floods} fell on days marked Watch or higher, and ${d.floodsCaught} on days marked Danger. It also marks many summer days that stay calm: ${Math.round(w.alertDaysSummerPct)}% of them reach Watch. The Accuracy page has the full results.`);
  }
  if (has("histor", "past", "happened", "record", "when did", "last flood", "how many flood")) {
    const year = q.match(/\b(20\d\d)\b/)?.[1];
    const { count, floods } = (await getFacts("floods", { valley, year })) as { count: number; floods: { date: string; place: string; what: string }[] };
    const where = `${valley ? ` in ${valley}` : ""}${year ? ` in ${year}` : ""}`;
    if (!count) return reply(`No flood is recorded${where} in the reports this site uses. Small or remote floods are often missing.`);
    return reply(`${count} ${count === 1 ? "flood is" : "floods are"} recorded${where}. The most recent:\n${steps(floods.slice(-4).reverse().map((f) => `${f.date}, ${f.place}: ${f.what}`))}`);
  }
  if (has("lake", "glacier")) {
    const { lakes } = (await getFacts("lakes", { valley })) as { lakes: { valley: string; elevationM: number; change: string }[] };
    if (!lakes.length) return reply(`No lake above ${valley} is large enough to measure reliably from the satellite images used.`);
    const changed = lakes.filter((l) => /gone|smaller|larger/.test(l.change)).map((l) => `- Above ${l.valley}, at ${l.elevationM.toLocaleString("en-GB")} m: ${l.change.toLowerCase()}`);
    return reply(`${lakes.length} high ${lakes.length === 1 ? "lake" : "lakes"}${valley ? ` above ${valley}` : ""} ${lakes.length === 1 ? "is" : "are"} measured each summer from satellite images. ${changed.length ? `Clear changes since 2017:\n${changed.join("\n")}` : "None has clearly changed size since 2017."}`);
  }
  if (has("prepare", "what should", "what to do", "sign", "evacuat", "safety")) {
    return reply(`Signs that a lake has burst upstream:\n${steps(OUTBURST_SIGNS)}\n\nIf you see any of them, move to higher ground at once and call Rescue 1122.`);
  }

  const outlook = await getOutlook();
  if (!outlook) return reply("No weather forecast covers today, so there is no risk level right now. In an emergency call Rescue 1122.");
  if (valley) {
    const v = outlook.valleys.find((x) => x.id === valley)!;
    const ahead = v.peak.date !== v.today.date && v.peak.level !== v.today.level ? ` It is highest on ${longDate(v.peak.date)}, at ${v.peak.level}.` : "";
    return reply(`${valley} is at ${v.today.level} today. The chance of a flood is ${chanceText(v.today.chance)}, ${comparedToAverage(v.today.timesUsual)}.${ahead}\n${steps(LEVEL_ADVICE[v.today.level])}`);
  }
  const top = LEVELS.toReversed().find((l) => outlook.valleys.some((v) => v.today.level === l))!;
  const at = outlook.valleys.filter((v) => v.today.level === top).map((v) => v.id);
  const next = outlook.valleys.reduce((a, b) => (b.peak.chance > a.peak.chance ? b : a));
  return reply(`${at.length === VALLEYS.length ? "All eight valleys are" : `${at.join(", ")} ${at.length === 1 ? "is" : "are"}`} at ${top} today. The highest chance in the coming days is in ${next.id} on ${shortDate(next.peak.date)}, at ${next.peak.level}.\n\nYou can ask about one valley, past floods, the lakes, or how accurate the model is.`);
}

export async function ask(question: string, history: Turn[], conversation?: string): Promise<Reply> {
  for (const source of [() => askN8n(question, conversation), () => askGroq(question, history)]) {
    try {
      const reply = await source();
      if (reply) return reply;
    } catch (error) {
      console.error("[assistant]", error instanceof Error ? error.message : error);
    }
  }
  return answerFromData(question);
}
