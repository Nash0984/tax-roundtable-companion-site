import { ArrayUnion, Increment, ServerTimestamp } from "./field-values";

// The rules for changing one stored document, the same ones Cloud Firestore applies:
// - set replaces the whole document.
// - set with merge keeps fields that are not named and merges nested maps.
// - update changes the named fields only. A name like "helpful.yes" reaches into a map.
// Undefined values are dropped. Increment, ArrayUnion and ServerTimestamp are resolved
// against the value already stored.

export type Fields = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const definedEntries = (fields: Fields): [string, unknown][] => Object.entries(fields).filter(([, value]) => value !== undefined);

function resolveValue(value: unknown, current: unknown, now: Date): unknown {
  if (value instanceof Increment) return (typeof current === "number" ? current : 0) + value.by;
  if (value instanceof ServerTimestamp) return now.toISOString();
  if (value instanceof ArrayUnion) {
    const stored = Array.isArray(current) ? current : [];
    return value.items.reduce<unknown[]>((list, item) => (list.some((existing) => sameValue(existing, item)) ? list : [...list, item]), stored);
  }
  if (isPlainObject(value)) {
    const stored = isPlainObject(current) ? current : {};
    return Object.fromEntries(definedEntries(value).map(([key, inner]) => [key, resolveValue(inner, stored[key], now)]));
  }
  if (Array.isArray(value)) return value.filter((item) => item !== undefined).map((item) => resolveValue(item, undefined, now));
  return value;
}

function mergeFields(existing: Fields, data: Fields, now: Date): Fields {
  const changed = Object.fromEntries(
    definedEntries(data).map(([key, value]): [string, unknown] => {
      const current = existing[key];
      return [key, isPlainObject(value) && isPlainObject(current) ? mergeFields(current, value, now) : resolveValue(value, current, now)];
    }),
  );
  return { ...existing, ...changed };
}

function withValueAtPath(target: Fields, [head, ...rest]: string[], value: unknown, now: Date): Fields {
  if (rest.length === 0) return { ...target, [head]: resolveValue(value, target[head], now) };
  const child = isPlainObject(target[head]) ? target[head] : {};
  return { ...target, [head]: withValueAtPath(child, rest, value, now) };
}

/** The document after `set(data)` or `set(data, { merge: true })`. */
export function applySet(existing: Fields | undefined, data: Fields, merge: boolean, now: Date): Fields {
  return merge ? mergeFields(existing ?? {}, data, now) : (resolveValue(data, undefined, now) as Fields);
}

/** The document after `update(data)`. Names with dots reach into maps. */
export function applyUpdate(existing: Fields, data: Fields, now: Date): Fields {
  return definedEntries(data).reduce<Fields>((document, [name, value]) => withValueAtPath(document, name.split("."), value, now), existing);
}

/** Reads a field by name. "helpful.yes" reaches into a map. */
export function readField(document: Fields | undefined, name: string): unknown {
  return name.split(".").reduce<unknown>((current, part) => (isPlainObject(current) ? current[part] : undefined), document);
}
