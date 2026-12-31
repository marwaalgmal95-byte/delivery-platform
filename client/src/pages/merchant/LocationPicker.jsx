// OWNER: Member 1 — Merchant. Click the map to place the customer's pin (drag it to adjust).
// Same «مسار» markers as shared/MasarMap.jsx, which has no click-to-pick.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { GOVERNORATES } from '../../shared/governorates.js';

const pin = (color, pulse) => L.divIcon({
  className: '', iconSize: [16, 16],
  html: `<div class="masar-marker ${pulse ? 'pulse' : ''}" style="--dot:${color}"></div>`,
});
const CUSTOMER = pin('#EF4444', true); // red pin like the design
const STORE = pin('#1E2530', false); // navy = the merchant's own place

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export default function LocationPicker({ value, onChange, store, governorate, height = 200 }) {
  const center = value
    ? [value.lat, value.lng]
    : store ? [store.lat, store.lng] : (GOVERNORATES.find((g) => g.id === governorate) || GOVERNORATES[0]).center;

  return (
    <div className="isolate overflow-hidden rounded-btn border border-line" dir="ltr" style={{ height }}>
      {/* key: re-center once the merchant's own location has loaded */}
      <MapContainer key={store ? 'store' : governorate || 'default'} center={center} zoom={13} style={{ height: '100%', cursor: 'crosshair' }}>
        {/* Standard OpenStreetMap tiles (allowed for light mode in the design guide):
            CARTO's light tiles answered "API KEY REQUIRED" when tested on 31 Dec. */}
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <ClickToPick onPick={onChange} />
        {store && <Marker position={[store.lat, store.lng]} icon={STORE} title="المحل" interactive={false} />}
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            icon={CUSTOMER}
            title="موقع العميل"
            draggable
            eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange({ lat: p.lat, lng: p.lng }); } }}
          />
        )}
      </MapContainer>
    </div>
  );
}
