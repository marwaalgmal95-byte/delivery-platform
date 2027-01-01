// OWNER: Team Leader — wrong or expired tracking link. Takes another number, or a whole pasted link.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function OrderNotFound({ id }) {
  const [value, setValue] = useState('');
  const nav = useNavigate();
  function submit(e) {
    e.preventDefault();
    const key = value.trim().split(/[?#]/)[0].split('/').filter(Boolean).at(-1);
    if (key) nav(`/track/${encodeURIComponent(key)}`);
  }
  return (
    <section className="card grid justify-items-center gap-3 p-6 text-center">
      <i className="bi bi-search text-4xl text-muted" aria-hidden="true" />
      <h1>الطلب مش موجود</h1>
      <p className="text-muted">مالقيناش طلب برقم <bdi className="font-semibold break-all text-ink">{id}</bdi>. ممكن اللينك ناقص، أو مدته خلصت.</p>
      <form className="mt-2 grid w-full gap-2 text-start" onSubmit={submit}>
        <label className="label" htmlFor="track-id">رقم الطلب أو لينك التتبع</label>
        <div className="flex gap-2">
          <input id="track-id" className="input min-h-12" dir="ltr" value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="submit" className="btn btn-masar-primary btn-touch">دوّر</button>
        </div>
      </form>
    </section>
  );
}
