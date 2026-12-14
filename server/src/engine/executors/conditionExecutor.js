import { getValueByPath, resolveTemplateValue } from '../templateResolver.js';

function toComparableNumber(val) {
  if (typeof val === 'number') return val;
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val))) {
    return Number(val);
  }
  return NaN;
}

export async function executeConditionNode(node, _input, executionContext) {
  const field = node.data?.field || '';
  const operator = node.data?.operator || 'equals';
  const rawExpected = node.data?.value;
  const expected = resolveTemplateValue(rawExpected, executionContext);

  const actual = getValueByPath(executionContext, field);

  let matched = false;
  switch (operator) {
    case 'equals':
      matched = String(actual ?? '') === String(expected ?? '');
      break;
    case 'notEquals':
      matched = String(actual ?? '') !== String(expected ?? '');
      break;
    case 'contains':
      matched =
        actual !== undefined &&
        actual !== null &&
        String(actual).toLowerCase().includes(String(expected ?? '').toLowerCase());
      break;
    case 'gt': {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(expected);
      matched = !Number.isNaN(a) && !Number.isNaN(b) && a > b;
      break;
    }
    case 'lt': {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(expected);
      matched = !Number.isNaN(a) && !Number.isNaN(b) && a < b;
      break;
    }
    case 'gte': {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(expected);
      matched = !Number.isNaN(a) && !Number.isNaN(b) && a >= b;
      break;
    }
    case 'lte': {
      const a = toComparableNumber(actual);
      const b = toComparableNumber(expected);
      matched = !Number.isNaN(a) && !Number.isNaN(b) && a <= b;
      break;
    }
    case 'exists':
      matched = actual !== undefined && actual !== null && actual !== '';
      break;
    default:
      throw new Error(`Unsupported condition operator: ${operator}`);
  }

  return {
    field,
    operator,
    expected,
    actual: actual ?? null,
    matched,
    branch: matched ? 'true' : 'false',
  };
}
