// OWNER: Team Leader — one rating per delivered order. The phone number on the order proves it is the customer's.
import { useState } from 'react';
import { api } from '../../shared/api.js';

const WORDS = ['', 'وحش', 'مش قد كده', 'كويس', 'كويس جدًا', 'ممتاز'];
// Arabic keyboards type ٠١٢; the server wants 012.
const digits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
const ERRORS = { NOT_FOUND: 'الرقم ده مش رقم صاحب الطلب. اكتب الرقم اللي طلبت بيه.', ALREADY_RATED: 'الطلب ده اتقيّم قبل كده.' };

export default function RateDelivery({ id, courierName, rated }) {
  const [stars, setStars] = useState(0);
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(rated);

  async function submit(e) {
    e.preventDefault();
    if (!stars) return setError('اختار عدد النجوم الأول.');
    if (digits(phone).length !== 11) return setError('اكتب رقم الموبايل 11 رقم.');
    setSending(true);
    setError('');
    try {
      await api.rateDelivery(id, { phone: digits(phone), stars, comment: comment.trim() });
      setDone(true);
    } catch (err) {
      if (err.code === 'ALREADY_RATED') setDone(true);
      else setError(ERRORS[err.code] || 'التقييم ما اتبعتش. جرّب تاني.');
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <section className="card masar-rise grid justify-items-center gap-2 p-5 text-center" role="status">
        <i className="bi bi-heart-fill text-3xl text-success" aria-hidden="true" />
        <h2>شكرًا، تقييمك وصل</h2>
        <p className="text-muted">رأيك بيساعدنا نختار أحسن مناديب.</p>
      </section>
    );
  }
  return (
    <form className="card masar-rise grid gap-4 p-5" onSubmit={submit} noValidate>
      <h2 className="text-center">{courierName ? `التوصيل مع ${courierName} كان عامل إزاي؟` : 'التوصيل كان عامل إزاي؟'}</h2>
      <fieldset>
        <legend className="sr-only">عدد النجوم</legend>
        <div className="flex justify-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-btn p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-primary">
              <input type="radio" name="stars" value={n} checked={stars === n} onChange={() => { setStars(n); setError(''); }} className="sr-only" aria-label={`${n} من 5، ${WORDS[n]}`} />
              <i className={`bi text-4xl ${n <= stars ? 'bi-star-fill text-warning' : 'bi-star text-muted'}`} aria-hidden="true" />
            </label>
          ))}
        </div>
        <p className="mt-1 min-h-5 text-center font-semibold" aria-hidden="true">{WORDS[stars]}</p>
      </fieldset>
      <div>
        <label className="label" htmlFor="rate-phone">رقم الموبايل اللي طلبت بيه</label>
        <input id="rate-phone" className="input min-h-12" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" placeholder="01000000000" value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="rate-phone-hint" />
        <p id="rate-phone-hint" className="masar-meta mt-1">عشان نتأكد إنك صاحب الطلب. مش بيظهر لحد.</p>
      </div>
      <div>
        <label className="label" htmlFor="rate-comment">تعليق (اختياري)</label>
        <textarea id="rate-comment" className="input" rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
      <button type="submit" className="btn btn-masar-primary btn-touch" disabled={sending}>{sending ? 'بيتبعت…' : 'ابعت التقييم'}</button>
    </form>
  );
}
