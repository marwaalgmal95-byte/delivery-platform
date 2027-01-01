// OWNER: Team Leader — the frame around sign-in and sign-up: the brand and the delivery route on one side, the form on the other.
// The route has one stop per person (shop, courier, customer). The stop of the chosen page lights up.
import { Link } from 'react-router-dom';

const STOPS = [
  { id: 'merchant', x: 300, y: 42, icon: 'bi-shop', label: 'المحل' },
  { id: 'courier', x: 165, y: 104, icon: 'bi-truck', label: 'المندوب' },
  { id: 'customer', x: 40, y: 48, icon: 'bi-house-door', label: 'العميل' },
];
const PATH = 'M300 42 C 250 42, 250 104, 165 104 S 90 48, 40 48';

function Route({ active }) {
  return (
    <div className="relative mx-auto w-full max-w-[340px] lg:max-w-[460px]" dir="ltr" aria-hidden="true">
      <svg viewBox="0 0 340 146" className="w-full">
        <path d={PATH} fill="none" stroke="currentColor" strokeWidth="2" className="text-white/20" />
        <path d={PATH} fill="none" strokeWidth="3" strokeLinecap="round" className="auth-route stroke-primary" pathLength="100" />
      </svg>
      {STOPS.map((s) => {
        const on = s.id === active || active === 'ops';
        return (
          <span key={s.id} className="absolute grid -translate-x-1/2 -translate-y-1/2 justify-items-center" style={{ left: `${(s.x / 340) * 100}%`, top: `${(s.y / 146) * 100}%` }}>
            <span className={`grid size-12 place-items-center rounded-full text-xl transition-all duration-300 ${on ? 'scale-110 bg-primary text-white shadow-[0_0_0_6px_rgb(37_150_190/0.25)]' : 'border border-white/25 bg-navy text-white/70'}`}><i className={`bi ${s.icon}`} /></span>
            <span className={`absolute top-full mt-2 text-xs font-semibold whitespace-nowrap ${on ? 'text-white' : 'text-white/60'}`}>{s.label}</span>
          </span>
        );
      })}
    </div>
  );
}

export default function AuthShell({ active, title, text, children }) {
  return (
    <div className="grid min-h-screen grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] bg-page lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-1">
      <aside className="flex flex-col gap-5 bg-navy px-5 pt-5 pb-16 text-white lg:justify-between lg:gap-10 lg:p-12">
        <Link to="/" className="justify-self-start text-3xl font-extrabold lg:text-4xl">مسار</Link>
        <Route active={active} />
        <div className="hidden lg:block">
          <p className="text-3xl leading-snug font-bold text-balance">{title}</p>
          <p className="mt-3 max-w-md text-base text-white/75">{text}</p>
        </div>
      </aside>
      <main className="-mt-8 flex items-start justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:p-10">
        <div className="card w-full max-w-md p-5 sm:p-7">{children}</div>
      </main>
    </div>
  );
}

export function Field({ id, label, error, hint, children, ...input }) {
  const note = error || hint;
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {children || <input id={id} className={`input min-h-12 ${error ? 'border-danger' : ''}`} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...input} />}
      {note && <p id={`${id}-note`} className={`mt-1 text-xs ${error ? 'text-danger' : 'text-muted'}`}>{note}</p>}
    </div>
  );
}

export function PasswordField({ show, onToggle, ...rest }) {
  return (
    <div className="relative">
      <Field {...rest} type={show ? 'text' : 'password'} dir="ltr" />
      <button type="button" className="absolute start-1 top-7 grid size-10 place-items-center rounded-btn text-lg text-muted hover:text-ink" onClick={onToggle} aria-label={show ? 'اخفي كلمة السر' : 'اظهر كلمة السر'} aria-pressed={show}>
        <i className={`bi ${show ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true" />
      </button>
    </div>
  );
}

// Arabic keyboards type ٠١٢; the server wants 012.
export const latinDigits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
export function authError(err) {
  if (err.status === 401) return 'الإيميل أو كلمة السر غلط.';
  if (err.status === 429) return 'محاولات كتير. جرّب تاني بعد 15 دقيقة.';
  if (!err.status || err.status >= 500) return 'مش عارفين نوصل للسيرفر. لو أول فتحة النهارده، استنى دقيقة وجرّب تاني.';
  return 'حصلت مشكلة. راجع البيانات وجرّب تاني.';
}
