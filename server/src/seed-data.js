// Demo data (Riyadh coordinates). Used by the in-memory store and by `npm run seed` for MongoDB.
export const merchants = [
  { id: 'm1', name: 'Al Noor Restaurant', phone: '0500000001', address: 'Olaya St, Riyadh', location: { lat: 24.6911, lng: 46.6853 } },
  { id: 'm2', name: 'Green Market', phone: '0500000002', address: 'King Fahd Rd, Riyadh', location: { lat: 24.7136, lng: 46.6753 } },
];

export const couriers = [
  { id: 'c1', name: 'Ahmed Ali', phone: '0550000001', status: 'AVAILABLE', location: { lat: 24.7001, lng: 46.6801 } },
  { id: 'c2', name: 'Omar Saleh', phone: '0550000002', status: 'AVAILABLE', location: { lat: 24.7200, lng: 46.6600 } },
  { id: 'c3', name: 'Khaled Hassan', phone: '0550000003', status: 'OFFLINE', location: { lat: 24.6800, lng: 46.7000 } },
];

export const orders = [
  {
    id: 'ord-1001', merchantId: 'm1', customerName: 'Sara Mohammed', customerPhone: '0540000001',
    address: 'Al Malqa, Riyadh', location: { lat: 24.8012, lng: 46.6201 }, amount: 85, notes: '',
  },
  {
    id: 'ord-1002', merchantId: 'm2', customerName: 'Fahad Nasser', customerPhone: '0540000002',
    address: 'Al Yasmin, Riyadh', location: { lat: 24.8250, lng: 46.6400 }, amount: 140, notes: 'Call on arrival',
  },
];
