import { env } from '../../config/env.js';
import { resolveTemplateValue } from '../templateResolver.js';

const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal']);

function validateTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid HTTP Request URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}". Only http and https are allowed.`);
  }

  if (BLOCKED_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Requests to blocked metadata host "${parsed.hostname}" are not permitted.`);
  }

  return parsed.toString();
}

export async function executeHttpNode(node, _input, executionContext) {
  const method = String(node.data?.method || 'GET').toUpperCase();
  const resolvedUrl = String(resolveTemplateValue(node.data?.url || '', executionContext)).trim();

  if (!resolvedUrl) {
    throw new Error('HTTP Request node requires a target URL');
  }

  const targetUrl = validateTargetUrl(resolvedUrl);
  const headers = resolveTemplateValue(node.data?.headers || {}, executionContext);
  const timeoutMs = Number(node.data?.timeoutMs) || env.HTTP_NODE_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const fetchOptions = {
    method,
    headers: { ...headers },
    signal: controller.signal,
  };

  if (!['GET', 'HEAD'].includes(method) && node.data?.body !== undefined && node.data?.body !== '') {
    const resolvedBody = resolveTemplateValue(node.data.body, executionContext);
    if (typeof resolvedBody === 'object') {
      fetchOptions.body = JSON.stringify(resolvedBody);
      if (!fetchOptions.headers['Content-Type'] && !fetchOptions.headers['content-type']) {
        fetchOptions.headers['Content-Type'] = 'application/json';
      }
    } else {
      fetchOptions.body = String(resolvedBody);
    }
  }

  try {
    const response = await fetch(targetUrl, fetchOptions);
    const contentType = response.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    return {
      status: response.status,
      ok: response.ok,
      url: targetUrl,
      data,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`HTTP Request timed out after ${timeoutMs}ms (${targetUrl})`);
    }
    throw new Error(`HTTP Request failed: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}
