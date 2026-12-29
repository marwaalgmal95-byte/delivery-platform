// Same list as server/src/governorates.js (also in GET /api/meta).
export const GOVERNORATES = [
  { id: 'CAIRO', name: 'القاهرة', center: [30.0444, 31.2357] },
  { id: 'ALEXANDRIA', name: 'الإسكندرية', center: [31.2001, 29.9187] },
  { id: 'PORT_SAID', name: 'بورسعيد', center: [31.2653, 32.3019] },
  { id: 'SHARQIA', name: 'الشرقية', center: [30.5877, 31.502] },
  { id: 'LUXOR', name: 'الأقصر', center: [25.6872, 32.6396] },
];
export const governorateName = (id) => GOVERNORATES.find((g) => g.id === id)?.name || '—';
