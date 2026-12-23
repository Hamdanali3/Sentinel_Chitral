import type { Metadata } from "next";
import AlertsForm from "@/components/AlertsForm";

export const metadata: Metadata = { title: "Get alerts", description: "Get a notification on your phone or computer when an alert is sent for your valley in Chitral." };

export default function SubscribePage() {
  return (
    <div className="wrap pt-8">
      <div className="max-w-2xl">
        <h1>Get an alert for your valley</h1>
        <p className="mt-4 text-lg">A notification appears on this device when an alert is sent for a valley you choose. It is free, and no name, number or email is asked for.</p>
        <div className="mt-8"><AlertsForm /></div>
        <h2 className="mt-14">Before you rely on it</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>The phone must be switched on and have internet. Many flooded valleys lose signal first, so agree on a second way to warn each other.</li>
          <li>Alerts go out as notifications only. There is no SMS or WhatsApp message.</li>
          <li>If the stream turns muddy or goes quiet, or you hear a roar upstream, move up the slope at once. Do not wait for an alert.</li>
        </ul>
      </div>
    </div>
  );
}
