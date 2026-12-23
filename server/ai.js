import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APPLE_AI_SCRIPT = path.join(__dirname, '..', 'macos', 'apple-ai.swift');
const APPLE_AI_BUNDLED = '/Applications/Figregator.app/Contents/MacOS/apple-ai';

// Round-robin counter for distributing requests across multiple API keys
let rrCounter = 0;

function getOrderedKeys(aiConfig) {
  const raw = Array.isArray(aiConfig?.apiKeys) ? aiConfig.apiKeys : [];
  const keys = raw.map((k) => String(k || '').trim()).filter(Boolean);
  if (keys.length === 0 && aiConfig?.apiKey) {
    keys.push(String(aiConfig.apiKey).trim());
  }
  if (keys.length <= 1) return keys;
  const start = rrCounter % keys.length;
  rrCounter = (rrCounter + 1) % keys.length;
  return [...keys.slice(start), ...keys.slice(0, start)];
}

function runAppleIntelligence(prompt) {
  return new Promise((resolve, reject) => {
    const useCompiled = fs.existsSync(APPLE_AI_BUNDLED);
    const cmd = useCompiled ? APPLE_AI_BUNDLED : 'swift';
    const args = useCompiled ? [] : [APPLE_AI_SCRIPT];

    const child = execFile(cmd, args, { timeout: 60_000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr?.trim() || err.message || 'Apple Intelligence failed'));
      }
      resolve(stdout.trim());
    });
    child.stdin.write(prompt);
    child.stdin.end();
  });
}

async function callOpenAICompat(baseUrl, apiKey, model, prompt, extraHeaders = {}) {
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error?.message || `AI API ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function callProviderWithKey(provider, apiKey, model, customBaseUrl, prompt) {
  if (provider === 'gemini') {
    if (!apiKey) throw new Error('Gemini API Key is required.');
    const m = model || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error?.message || `Gemini API ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  }

  if (provider === 'groq') {
    if (!apiKey) throw new Error('Groq API Key is required.');
    return callOpenAICompat('https://api.groq.com/openai/v1', apiKey, model || 'llama-3.3-70b-versatile', prompt);
  }

  if (provider === 'openai') {
    if (!apiKey) throw new Error('OpenAI API Key is required.');
    return callOpenAICompat('https://api.openai.com/v1', apiKey, model || 'gpt-4o-mini', prompt);
  }

  if (provider === 'anthropic') {
    if (!apiKey) throw new Error('Anthropic API Key is required.');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-3-5-haiku-latest',
        max_tokens: 2048,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error?.message || `Anthropic API ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data.content?.[0]?.text?.trim() || '';
  }

  if (provider === 'openrouter') {
    if (!apiKey) throw new Error('OpenRouter API Key is required.');
    return callOpenAICompat(
      'https://openrouter.ai/api/v1',
      apiKey,
      model || 'meta-llama/llama-3.3-70b-instruct:free',
      prompt,
      { 'HTTP-Referer': 'https://github.com/arashpush/figregator', 'X-Title': 'Figregator' }
    );
  }

  if (provider === 'custom') {
    if (!customBaseUrl) throw new Error('Custom Base URL is required.');
    return callOpenAICompat(customBaseUrl, apiKey, model || 'llama3.2', prompt);
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

export async function callAI(prompt, aiConfig) {
  const provider = aiConfig?.provider || 'apple';
  const model = String(aiConfig?.model || '').trim();
  const customBaseUrl = String(aiConfig?.customBaseUrl || '').trim();

  if (provider === 'apple') {
    return runAppleIntelligence(prompt);
  }

  const keys = getOrderedKeys(aiConfig);
  if (keys.length === 0 && provider !== 'custom') {
    throw new Error(`Please add at least one API key for ${provider}.`);
  }
  if (keys.length === 0 && provider === 'custom') {
    return callProviderWithKey(provider, '', model, customBaseUrl, prompt);
  }

  let lastErr;
  for (const key of keys) {
    try {
      return await callProviderWithKey(provider, key, model, customBaseUrl, prompt);
    } catch (err) {
      lastErr = err;
      // Rotate to next key on rate limit / quota / transient errors
      if (err.status === 429 || err.status >= 500) continue;
      throw err;
    }
  }
  throw lastErr || new Error('All API keys failed.');
}

export async function fetchProviderModels(aiConfig) {
  const provider = aiConfig?.provider || 'apple';
  const customBaseUrl = String(aiConfig?.customBaseUrl || '').trim();
  const keys = getOrderedKeys(aiConfig);
  const apiKey = keys[0] || '';

  if (provider === 'apple') {
    return ['apple-intelligence-on-device'];
  }

  if (provider === 'gemini') {
    const presets = ['gemini-3.8-pro', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'];
    if (!apiKey) return presets;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `Gemini Models ${res.status}`);
    const fetched = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(Boolean);
    return [...new Set([...presets, ...fetched])];
  }

  if (provider === 'anthropic') {
    const presets = ['claude-3-5-haiku-latest', 'claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest'];
    if (!apiKey) return presets;
    const res = await fetch('https://api.anthropic.com/v1/models', {
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    });
    if (!res.ok) return presets;
    const data = await res.json();
    const fetched = (data.data || []).map((m) => m.id).filter(Boolean);
    return fetched.length ? fetched : presets;
  }

  const baseMap = {
    groq: 'https://api.groq.com/openai/v1',
    openai: 'https://api.openai.com/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    custom: customBaseUrl.replace(/\/+$/, ''),
  };
  const baseUrl = baseMap[provider];
  if (!baseUrl) return [];

  const res = await fetch(`${baseUrl}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `Models API ${res.status}`);
  return (data.data || []).map((m) => m.id).filter(Boolean).sort();
}

export function extractJSON(text) {
  const cleaned = String(text || '')
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (match) return JSON.parse(match[1]);
    throw new Error('AI returned invalid JSON format.');
  }
}
