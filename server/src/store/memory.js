// In-memory store: same interface as the Mongo store, used for local dev and tests.
const clone = (x) => (x == null ? x : structuredClone(x));
const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => v === undefined || doc[k] === v);

export function createMemoryStore() {
  let db = {};
  const col = (name) => (db[name] ||= []);
  return {
    kind: 'memory',
    async connect() {},
    async close() {},
    async reset() { db = {}; },
    async list(name, filter = {}, { sortBy = 'updatedAt', desc = true } = {}) {
      const rows = col(name).filter((d) => matches(d, filter));
      rows.sort((a, b) => String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')) * (desc ? -1 : 1));
      return clone(rows);
    },
    async count(name, filter = {}) { return col(name).filter((d) => matches(d, filter)).length; },
    async get(name, id) { return clone(col(name).find((d) => d.id === id) || null); },
    async findOne(name, filter) { return clone(col(name).find((d) => matches(d, filter)) || null); },
    async insert(name, doc) {
      if (col(name).some((d) => d.id === doc.id)) throw Object.assign(new Error(`duplicate id ${doc.id} in ${name}`), { code: 11000 });
      col(name).push(clone(doc));
      return clone(doc);
    },
    // Atomic compare-and-set: applies the patch only if the record still matches `expected`, else returns null.
    async updateWhere(name, id, expected, patch) {
      const rows = col(name);
      const i = rows.findIndex((d) => d.id === id && matches(d, expected));
      if (i < 0) return null;
      rows[i] = { ...rows[i], ...clone(patch) };
      return clone(rows[i]);
    },
    async update(name, id, patch) {
      const rows = col(name);
      const i = rows.findIndex((d) => d.id === id);
      if (i < 0) return null;
      rows[i] = { ...rows[i], ...clone(patch) };
      return clone(rows[i]);
    },
  };
}
