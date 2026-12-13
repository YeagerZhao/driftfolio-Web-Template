import type { AboutTimelineItem, Locale } from "@/types";
import { toneVar } from "@/ui/content/presentation";
import { ymd } from "./period-format";

function formatRange(start: string | null, end: string | null, lang: Locale): string {
  const s = ymd(start);
  if (!s) return "";
  if (!end) return `${s} – ${lang === "zh" ? "至今" : "Present"}`;
  const e = ymd(end);
  if (!e) return s;
  if (s === e) return s;
  // Same year, just show "YYYY.MM – MM"
  if (s.slice(0, 4) === e.slice(0, 4)) return `${s} – ${e.slice(5)}`;
  return `${s} – ${e}`;
}

function startMs(iso: string | null) {
  if (!iso) return -Infinity;
  return new Date(iso).getTime();
}

export function AboutResumeAxis({
  items,
  lang,
}: {
  items: AboutTimelineItem[];
  lang: Locale;
}) {
  const sorted = [...items].sort(
    (a, b) => startMs(b.periodStart) - startMs(a.periodStart)
  );

  if (sorted.length === 0) return null;

  return (
    <div className="resume-axis" role="list">
      {sorted.map((item) => {
        const side = item.itemType === "education" ? "left" : "right";
        return (
          <div
            key={item.id}
            className={`resume-axis-row resume-axis-${side}`}
            role="listitem"
          >
            <div
              className="resume-axis-dot"
              style={{ background: toneVar(item.tone) }}
              aria-hidden="true"
            />
            <div className="resume-axis-card">
              <span className="resume-axis-period">
                {formatRange(item.periodStart, item.periodEnd, lang)}
              </span>
              <h3 className="resume-axis-title">{item.title}</h3>
              {item.place ? <span className="resume-axis-place">{item.place}</span> : null}
              {item.description ? (
                <p className="resume-axis-desc">{item.description}</p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
