// The five governorates «مسار» serves. Centers are approximate city centers, for maps and new merchants.
export const GOVERNORATES = [
  { id: 'CAIRO', name: 'القاهرة', center: { lat: 30.0444, lng: 31.2357 } },
  { id: 'ALEXANDRIA', name: 'الإسكندرية', center: { lat: 31.2001, lng: 29.9187 } },
  { id: 'PORT_SAID', name: 'بورسعيد', center: { lat: 31.2653, lng: 32.3019 } },
  { id: 'SHARQIA', name: 'الشرقية', center: { lat: 30.5877, lng: 31.502 } },
  { id: 'LUXOR', name: 'الأقصر', center: { lat: 25.6872, lng: 32.6396 } },
];
export const GOVERNORATE_IDS = GOVERNORATES.map((g) => g.id);
export const governorateById = (id) => GOVERNORATES.find((g) => g.id === id);
