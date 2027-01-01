// OWNER: Member 1 — Merchant. The merchant's points, always in view at the top of the dashboard.
// `standing` comes with GET /merchants/me (server/src/standing.js); nothing shows until the server sends it.
import { Link } from 'react-router-dom';
import { LEVEL, standingMessage } from './points.js';

// 0–100 bar with the warning (60) and suspension (50) lines on it
export function PointsBar({ standing: s, tall = false }) {
  const lvl = LEVEL[s.level] || LEVEL.GOOD;
  const mark = (at, label) => (
    <span className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ insetInlineStart: `${(at / s.max) * 100}%` }} title={label} />
  );
  return (
    <div className={`relative w-full overflow-hidden rounded-full bg-page ${tall ? 'h-3' : 'h-2'}`} role="meter" aria-valuemin={0} aria-valuemax={s.max} aria-valuenow={s.points} aria-label={`نقاطك ${s.points} من ${s.max}`}>
      <div className={`h-full rounded-full ${lvl.bar}`} style={{ width: `${(s.points / s.max) * 100}%` }} />
      {mark(s.suspendAt, `${s.suspendAt}: إيقاف`)}
      {mark(s.warnAt, `${s.warnAt}: تحذير`)}
    </div>
  );
}

export default function PointsCard({ standing: s, onRatingPage }) {
  if (!s) return null;
  const lvl = LEVEL[s.level] || LEVEL.GOOD;
  const alarm = s.level !== 'GOOD';
  return (
    <section
      className={`card grid gap-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center ${alarm ? (s.level === 'WARNING' || s.level === 'PROBATION' ? 'border-warning' : 'border-danger') : ''}`}
      aria-labelledby="points-title"
      role={alarm ? 'status' : undefined}
    >
      <div className="flex items-center gap-3">
        <i className={`bi ${lvl.icon} text-3xl ${s.level === 'GOOD' ? 'text-success' : s.level === 'WARNING' || s.level === 'PROBATION' ? 'text-warning' : 'text-danger'}`} aria-hidden="true" />
        <div>
          <h2 id="points-title" className="text-sm font-semibold text-muted">نقاطك</h2>
          <p className="text-3xl leading-tight font-extrabold" dir="ltr">{s.points}<span className="text-base text-muted"> / {s.max}</span></p>
        </div>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${lvl.chip}`}>{lvl.label}</span>
          <p className={`text-sm ${alarm ? 'font-semibold' : 'text-muted'}`}>{standingMessage(s)}</p>
        </div>
        <PointsBar standing={s} />
      </div>
      {!onRatingPage && (
        <Link to="/merchant?view=rating" className="btn btn-masar-outline min-h-9 justify-self-start text-sm">
          <i className="bi bi-list-check" aria-hidden="true" />إزاي بتتحسب
        </Link>
      )}
    </section>
  );
}
