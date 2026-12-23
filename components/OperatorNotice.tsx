import { getNotice } from "@/lib/notice";
import { pakistanTime } from "@/lib/text";
import { LevelIcon, tint } from "./Level";

export default async function OperatorNotice() {
  const notice = await getNotice();
  if (!notice) return null;
  const place = notice.valley === "ALL" ? "all valleys" : notice.valley;
  return (
    <div role="alert" className={tint(notice.riskLevel)}>
      <div className="wrap flex gap-3 py-3">
        <LevelIcon level={notice.riskLevel} className="mt-1 size-5" />
        <p><strong>{notice.riskLevel} for {place}.</strong> {notice.message || "Follow the instructions of the local authorities."} <span className="text-base">Sent {pakistanTime(notice.sentAt)}.</span></p>
      </div>
    </div>
  );
}
