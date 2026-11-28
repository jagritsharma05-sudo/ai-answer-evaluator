// Minimal browser client for the Google Gemini REST API.
// The API key is supplied by the user and kept only in this browser's localStorage.
// It is sent directly to Google's endpoint and nowhere else.

export const DEFAULT_MODEL = 'gemini-2.5-flash';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export function createKeyStore(namespace, storage = globalThis.localStorage) {
  const keyName = `${namespace}:gemini-api-key`;
  const modelName = `${namespace}:gemini-model`;
  const get = (k) => { try { return storage?.getItem(k) || ''; } catch { return ''; } };
  const set = (k, v) => { try { storage?.setItem(k, v); } catch { /* ignore */ } };
  const del = (k) => { try { storage?.removeItem(k); } catch { /* ignore */ } };
  return {
    getKey: () => get(keyName),
    setKey: (v) => set(keyName, String(v).trim()),
    clearKey: () => del(keyName),
    getModel: () => get(modelName) || DEFAULT_MODEL,
    setModel: (v) => (String(v).trim() ? set(modelName, String(v).trim()) : del(modelName)),
  };
}

/** Pull the first JSON object out of a model reply (handles ```json fences and chatter). */
export function extractJSON(text) {
  if (typeof text !== 'string') throw new Error('Empty response from model');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('Model did not return JSON');
  return JSON.parse(body.slice(start, end + 1));
}

/**
 * Call generateContent and return parsed JSON.
 * parts: array of { text } or { inline_data: { mime_type, data } }.
 */
export async function generateJSON({ apiKey, model = DEFAULT_MODEL, parts, temperature = 0.4, signal }) {
  if (!apiKey) throw new Error('Add your Gemini API key in Settings, or switch on Demo mode.');
  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature, responseMimeType: 'application/json' },
    }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed (${res.status})`;
    throw new Error(res.status === 400 || res.status === 403 ? `Gemini rejected the request: ${msg}` : msg);
  }
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
    throw new Error(reason ? `No answer from Gemini (${reason}).` : 'No answer from Gemini.');
  }
  return extractJSON(text);
}
