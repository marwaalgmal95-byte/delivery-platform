// OWNER: Member 1 — Merchant. Arabic wording for the plans. GET /plans gives prices and limits
// (those stay the source of truth); its feature list is English, so the extras are written here.
export const PLAN_COPY = {
  STARTER: { name: 'البداية', tagline: 'للتاجر اللي لسه بيجرّب التوصيل', extras: ['لينك تتبع مباشر لعميلك', 'دعم بالإيميل'] },
  GROWTH: { name: 'النمو', tagline: 'لمحل شغّال كل يوم', extras: ['أولوية عند المناديب', 'تقارير عن طلباتك'], recommended: true },
  BUSINESS: { name: 'الأعمال', tagline: 'لحجم كبير من غير ما تعدّ طلباتك', extras: ['أولوية عند المناديب', 'تقارير فورية عن الطلبات وآراء العملاء', 'دعم مخصص ليك'] },
  FLEET: { name: 'الأسطول', tagline: 'للشركات: مناديب شغّالين لك لوحدك', extras: ['مناديب مخصصين لشركتك', 'عقد شهري', 'متابعة من لوحة العمليات'] },
};

export const STATUS_COPY = {
  TRIAL: 'تجربة مجانية',
  ACTIVE: 'مفعّلة',
  CANCELLED: 'ملغية',
};

export const FLEET_MIN = 1;
export const FLEET_MAX = 50; // POST /merchants/me/subscription accepts 1–50 dedicated couriers

export const copyFor = (plan) => PLAN_COPY[plan.id] || { name: plan.name, tagline: '', extras: plan.features || [] };
