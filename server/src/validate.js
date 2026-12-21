import { badRequest } from './errors.js';

const PHONE = /^\+?[0-9]{8,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Collects every field error, then throws once so the UI can show them all.
export function check(body, rules) {
  const b = body || {};
  const errors = {};
  const out = {};
  for (const [field, rule] of Object.entries(rules)) {
    const v = b[field];
    const missing = v === undefined || v === null || v === '';
    if (missing) {
      if (rule.required) errors[field] = 'is required';
      else if (rule.default !== undefined) out[field] = rule.default;
      continue;
    }
    switch (rule.type) {
      case 'string':
        if (typeof v !== 'string' || !v.trim()) errors[field] = 'must be text';
        else if (rule.max && v.length > rule.max) errors[field] = `must be at most ${rule.max} characters`;
        else out[field] = v.trim();
        break;
      case 'email':
        if (typeof v !== 'string' || !EMAIL.test(v.trim())) errors[field] = 'must be a valid email';
        else out[field] = v.trim().toLowerCase();
        break;
      case 'password':
        if (typeof v !== 'string' || v.length < 8) errors[field] = 'must be at least 8 characters';
        else out[field] = v;
        break;
      case 'phone': {
        const p = typeof v === 'string' ? v.replace(/[\s-]/g, '') : '';
        if (!PHONE.test(p)) errors[field] = 'must be a phone number (8–15 digits)';
        else out[field] = p;
        break;
      }
      case 'number':
        if (typeof v !== 'number' || Number.isNaN(v) || (rule.min !== undefined && v < rule.min) || (rule.max !== undefined && v > rule.max)) {
          errors[field] = `must be a number${rule.min !== undefined ? ` ≥ ${rule.min}` : ''}${rule.max !== undefined ? ` ≤ ${rule.max}` : ''}`;
        } else out[field] = v;
        break;
      case 'int':
        if (!Number.isInteger(v) || v < (rule.min ?? -Infinity) || v > (rule.max ?? Infinity)) errors[field] = `must be a whole number from ${rule.min} to ${rule.max}`;
        else out[field] = v;
        break;
      case 'enum':
        if (!rule.values.includes(v)) errors[field] = `must be one of ${rule.values.join(', ')}`;
        else out[field] = v;
        break;
      case 'boolean':
        if (typeof v !== 'boolean') errors[field] = 'must be true or false';
        else out[field] = v;
        break;
      case 'location': {
        const ok = v && typeof v.lat === 'number' && typeof v.lng === 'number' && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180;
        if (!ok) errors[field] = 'must be { lat, lng }';
        else out[field] = { lat: v.lat, lng: v.lng };
        break;
      }
      case 'date':
        if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) errors[field] = 'must be an ISO date';
        else out[field] = new Date(v).toISOString();
        break;
      default:
        out[field] = v;
    }
  }
  if (Object.keys(errors).length) throw badRequest('Some fields are invalid', errors);
  return out;
}
