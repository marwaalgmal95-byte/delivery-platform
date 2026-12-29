// Shared map (Leaflet + OpenStreetMap data, CARTO tiles). Light by default, dark in the operations room.
//   <MasarMap dark markers={[{ id: 'c1', lat: 30.05, lng: 31.24, kind: 'available', label: 'أحمد' }]} />
// kind: available (green) · moving (blue, pulses) · late (red, pulses) · place (navy)
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { GOVERNORATES } from './governorates.js';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';

const KIND = { available: '#10B981', moving: '#2596BE', late: '#EF4444', place: '#1E2530' };
const icons = Object.fromEntries(Object.entries(KIND).map(([kind, color]) => [kind, L.divIcon({
  className: '', iconSize: [16, 16],
  html: `<div class="masar-marker ${kind === 'moving' || kind === 'late' ? 'pulse' : ''}" style="--dot:${color}"></div>`,
})]));

export default function MasarMap({ markers = [], center, zoom = 12, height = 420, dark = false }) {
  const start = center || (markers[0] ? [markers[0].lat, markers[0].lng] : GOVERNORATES[0].center);
  return (
    <div className="isolate overflow-hidden rounded-card border border-line" dir="ltr" style={{ height }}>
      <MapContainer center={start} zoom={zoom} style={{ height: '100%' }}>
        <TileLayer
          url={`https://{s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}{r}.png`}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        {markers.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]} icon={icons[m.kind] || icons.place} title={m.label}>
            {m.label && <Popup><div dir="rtl">{m.label}</div></Popup>}
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
