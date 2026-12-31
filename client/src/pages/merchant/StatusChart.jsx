// OWNER: Member 1 — Merchant. Donut of the merchant's orders by status, today or all time.
// Colors and names come from shared/statusColors.js, so the chart matches every badge and map marker.
import { useState } from 'react';
import { ArcElement, Chart as ChartJS, Tooltip } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { STATUS } from '../../shared/statusColors.js';
import { countByStatus, isToday } from './orderStats.js';
import { useMerchantTheme } from './merchantSession.js';

ChartJS.register(ArcElement, Tooltip);

const PERIODS = [['today', 'النهارده'], ['all', 'كل الطلبات']];
// 2px gap between slices, same as the card behind them (--masar-card in masar-theme.css; the canvas can't read CSS)
const CARD_BG = { light: '#FFFFFF', dark: '#1B202B' };

export default function StatusChart({ orders, loading, failed }) {
  const [period, setPeriod] = useState('today');
  const { dark } = useMerchantTheme();
  const shown = period === 'today' ? orders.filter((o) => isToday(o.createdAt)) : orders;
  const counts = countByStatus(shown);
  const total = shown.length;
  const rows = Object.entries(STATUS).map(([status, s]) => ({ status, ...s, n: counts[status] || 0 }));
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  const data = {
    labels: rows.map((r) => r.label),
    datasets: [{
      data: rows.map((r) => r.n),
      backgroundColor: rows.map((r) => r.color),
      borderColor: dark ? CARD_BG.dark : CARD_BG.light,
      borderWidth: 2,
      hoverOffset: 6,
    }],
  };
  const options = {
    cutout: '68%',
    maintainAspectRatio: false,
    animation: { duration: 300 },
    plugins: {
      legend: { display: false }, // the list next to the chart is the legend and the table
      tooltip: {
        rtl: true,
        textDirection: 'rtl',
        bodyFont: { family: 'Cairo' },
        titleFont: { family: 'Cairo' },
        // title = status name, line = "5 طلب · 63%"
        callbacks: { label: (ctx) => ` ${ctx.raw} طلب · ${pct(ctx.raw)}%` },
      },
    },
  };

  return (
    <section className="card p-4" aria-labelledby="status-chart-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="status-chart-title">حالات الطلبات</h2>
        <div className="inline-flex rounded-btn border border-line p-0.5" role="group" aria-label="الفترة">
          {PERIODS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
              className={`min-h-8 rounded-[6px] px-3 text-xs font-semibold transition-colors ${period === id ? 'bg-primary text-white' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading || failed ? (
        <p className="mt-4 text-muted">{failed ? 'ماقدرناش نجيب الطلبات.' : 'بنحمّل…'}</p>
      ) : (
        <div className="mt-4 grid items-center gap-5 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="relative mx-auto size-[200px]">
            {total > 0 ? (
              <Doughnut data={data} options={options} aria-label={`حالات ${total} طلب`} role="img" />
            ) : (
              <div className="size-full rounded-full border-[22px] border-line" aria-hidden="true" />
            )}
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="masar-kpi">{total}</span>
              <span className="masar-meta">طلب</span>
            </div>
          </div>

          {/* Legend + numbers: identity never depends on color alone */}
          <table className="w-full max-w-64 justify-self-center sm:justify-self-start">
            <caption className="sr-only">عدد الطلبات ونسبتها لكل حالة</caption>
            <thead className="sr-only">
              <tr><th scope="col">الحالة</th><th scope="col">العدد</th><th scope="col">النسبة</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.status} className={`border-b border-line last:border-0 ${r.n ? '' : 'opacity-50'}`}>
                  <th scope="row" className="py-1.5 text-start font-normal">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-2.5 flex-none rounded-full" style={{ background: r.color }} aria-hidden="true" />
                      {r.label}
                    </span>
                  </th>
                  <td className="w-10 py-1.5 text-center font-bold">{r.n}</td>
                  <td className="masar-meta w-12 py-1.5 text-end">{pct(r.n)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && !failed && total === 0 && (
        <p className="mt-3 text-muted">{period === 'today' ? 'مفيش طلبات النهارده لسه.' : 'لسه مفيش طلبات.'}</p>
      )}
    </section>
  );
}
