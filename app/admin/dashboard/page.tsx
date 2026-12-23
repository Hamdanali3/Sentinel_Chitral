import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LevelBadge } from "@/components/Level";
import SendAlert from "@/components/SendAlert";
import SignOut from "@/components/SignOut";
import { getOperator } from "@/lib/admin";
import { countSubscribers, recentAlerts } from "@/lib/alerts";
import { getOutlook } from "@/lib/live";
import { chanceText, pakistanTime, shortDate } from "@/lib/text";

export const metadata: Metadata = { title: "Send alerts", robots: { index: false } };

export default async function DashboardPage() {
  const operator = await getOperator();
  if (!operator) redirect("/admin/login");
  const [outlook, alerts, subscribers] = await Promise.all([getOutlook(), recentAlerts(), countSubscribers()]);
  return (
    <div className="wrap pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1>Send alerts</h1><p className="mt-1 text-soft">Signed in as {operator.email}. {subscribers} {subscribers === 1 ? "device has" : "devices have"} alerts on.</p></div>
        <SignOut />
      </div>
      <div className="mt-10 grid gap-12 lg:grid-cols-2">
        <section><h2 className="mb-4">New alert</h2><SendAlert subscribers={subscribers} /></section>
        <section>
          <h2>What the model says</h2>
          {outlook ? (
            <>
              <p className="mt-2 text-base text-soft">{outlook.source === "live" ? "Live forecast" : "Saved forecast, the live one could not be reached"}, {pakistanTime(outlook.updated)}.</p>
              <div className="mt-2 overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Valley</th><th>Today</th><th>Chance today</th><th>Highest ahead</th></tr></thead>
                  <tbody>{outlook.valleys.map((v) => <tr key={v.id}><td className="font-semibold">{v.id}</td><td><LevelBadge level={v.today.level} /></td><td>{chanceText(v.today.chance)}</td><td>{v.peak.level === "Low" ? "Low throughout" : `${v.peak.level}, ${shortDate(v.peak.date)}`}</td></tr>)}</tbody>
                </table>
              </div>
            </>
          ) : <p className="mt-3">No forecast covers today.</p>}
        </section>
      </div>
      <section className="mt-14">
        <h2>Alerts sent</h2>
        {alerts.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="table min-w-[44rem]">
              <thead><tr><th>Sent</th><th>Level</th><th>Valley</th><th>Message</th><th>By</th><th>Devices reached</th></tr></thead>
              <tbody>{alerts.map((a) => <tr key={a.id}><td className="whitespace-nowrap">{pakistanTime(a.sentAt)}</td><td><LevelBadge level={a.riskLevel} /></td><td>{a.valley === "ALL" ? "All valleys" : a.valley}</td><td>{a.message}</td><td>{a.sentBy}</td><td>{a.successCount}{a.failureCount > 0 && ` of ${a.successCount + a.failureCount}`}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="mt-3">No alert has been sent yet.</p>}
      </section>
    </div>
  );
}
