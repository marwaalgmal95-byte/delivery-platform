import { STATUS } from './statusColors.js';

export default function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.CANCELLED;
  return (
    <span className="badge-status" style={{ background: s.soft, color: s.text, '--dot': s.color }}>
      {STATUS[status]?.label || status}
    </span>
  );
}
