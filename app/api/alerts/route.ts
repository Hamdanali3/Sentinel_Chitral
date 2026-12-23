import { revalidatePath } from "next/cache";
import { getOperator } from "@/lib/admin";
import { sendAlert, type AlertLevel } from "@/lib/alerts";
import { isValley, LEVELS } from "@/lib/valleys";

export const maxDuration = 60;
const LONGEST = 500;

/** Send an alert. Operators only. Body: { valley, riskLevel, message }. */
export async function POST(request: Request) {
  const operator = await getOperator();
  if (!operator) return Response.json({ error: "Sign in again to send alerts." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (body?.valley !== "ALL" && !isValley(body?.valley)) return Response.json({ error: "Choose a valley." }, { status: 400 });
  if (body.riskLevel === "Low" || !LEVELS.includes(body.riskLevel)) return Response.json({ error: "Choose Watch, Warning or Danger." }, { status: 400 });
  if (!message || message.length > LONGEST) return Response.json({ error: `Write a message of 1 to ${LONGEST} characters.` }, { status: 400 });
  try {
    const result = await sendAlert({ valley: body.valley, riskLevel: body.riskLevel as AlertLevel, message, sentBy: operator.email });
    revalidatePath("/"); // shows the notice at the top of the Today page
    return Response.json(result);
  } catch (error) {
    console.error("[alerts]", error);
    return Response.json({ error: "The alert could not be sent. Check the log below before trying again, so nobody gets it twice." }, { status: 500 });
  }
}
