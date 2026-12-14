const TEMPLATE_EXACT_REGEX = /^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/;
const TEMPLATE_INLINE_REGEX = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

const BLOCKED_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

export function getValueByPath(source, dotPath) {
  if (!source || typeof dotPath !== 'string' || !dotPath.trim()) {
    return undefined;
  }

  const segments = dotPath.trim().split('.');
  let current = source;

  for (const segment of segments) {
    if (BLOCKED_PATH_SEGMENTS.has(segment)) {
      return undefined;
    }
    if (current === null || current === undefined) {
      return undefined;
    }
    current = current[segment];
  }

  return current;
}

export function resolveTemplateValue(value, context) {
  if (typeof value === 'string') {
    const exactMatch = value.match(TEMPLATE_EXACT_REGEX);
    if (exactMatch) {
      const resolved = getValueByPath(context, exactMatch[1]);
      return resolved !== undefined ? resolved : '';
    }

    return value.replace(TEMPLATE_INLINE_REGEX, (_full, path) => {
      const resolved = getValueByPath(context, path);
      if (resolved === undefined || resolved === null) return '';
      if (typeof resolved === 'object') return JSON.stringify(resolved);
      return String(resolved);
    });
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveTemplateValue(item, context));
  }

  if (value && typeof value === 'object') {
    const output = {};
    for (const [k, v] of Object.entries(value)) {
      output[k] = resolveTemplateValue(v, context);
    }
    return output;
  }

  return value;
}
