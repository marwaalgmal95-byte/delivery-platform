// OWNER: Member 1 — Merchant. Short FAQ at the bottom of /pricing. Plain <details>, so it works with
// the keyboard and screen readers without any script. The answers match how the server behaves today.
const FAQ = [
  {
    q: 'أقدر أغيّر باقتي في أي وقت؟',
    a: 'أيوه. الباقة الجديدة بتبدأ من يوم الدفع لمدة 30 يوم. ولو نزلت لباقة أقل، باقتك الحالية بتتلغي وبتدفع رسوم الباقة الجديدة.',
  },
  {
    q: 'إيه اللي بيحصل لو طلبات الباقة خلصت قبل آخر الشهر؟',
    a: 'مش هتقدر تعمل طلبات جديدة لحد أول الشهر الجاي، إلا لو رقّيت لباقة أكبر. الطلبات اللي مع المناديب بتكمل عادي.',
  },
  {
    q: 'العمولة بتتحسب إزاي؟',
    a: 'نسبة من قيمة الطلب، وبتتحسب بس على الطلب اللي اتسلّم للعميل. الطلب الملغي مالوش عمولة.',
  },
  {
    q: 'المرتجعات بتتحسب من طلبات الباقة؟',
    a: 'لو المرتجع بسبب المندوب، مش بيتحسب. غير كده بيتحسب زي أي طلب. العمليات هي اللي بتحدد السبب.',
  },
  {
    q: 'لو لغيت الاشتراك، فلوسي بتروح فين؟',
    a: 'بنسوّي حسابك ونبعتلك مستحقاتك خلال 10 أيام عمل. وتقدر ترجع تشترك في أي وقت.',
  },
  {
    q: 'باقة الأسطول مناسبة لمين؟',
    a: 'للشركات اللي عايزة مناديب شغّالين ليها لوحدها. بتدفع 1,500 جنيه في الشهر لكل مندوب، من مندوب واحد لـ 50، ومن غير عمولة على الطلبات.',
  },
  {
    q: 'التجربة المجانية بتاخد قد إيه؟',
    a: 'أول ما تسجّل بتبدأ على باقة البداية تجربة مجانية لمدة 14 يوم. اختار باقة قبل ما تخلص عشان طلباتك ماتقفش.',
  },
];

export default function PlanFaq() {
  return (
    <section className="card grid gap-2 p-5" aria-labelledby="faq-title">
      <h2 id="faq-title" className="mb-1 text-lg">أسئلة بتتسأل كتير</h2>
      {FAQ.map(({ q, a }) => (
        <details key={q} className="group rounded-btn border border-line px-4 open:bg-page">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            {q}
            <i className="bi bi-chevron-down text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="pb-3 text-muted">{a}</p>
        </details>
      ))}
    </section>
  );
}
