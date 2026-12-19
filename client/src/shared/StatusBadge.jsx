import { STATUS_COLORS } from './statusColors.js';

export default function StatusBadge({ status }) {
  return (
    <span className="badge" style={{ background: STATUS_COLORS[status] || '#6b7280' }}>
      {status}
    </span>
  );
}
