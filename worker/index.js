import {exchangeRealtimeOffer, isVoiceOffer} from '../realtime-session.js';

const maxOfferBytes = 65_536;
const perAccountDaily = 8;
const siteDaily = 40;
const cooldownMs = 15_000;
const defaultModel = 'gpt-realtime-2.1-mini';

const reserveSession = `
  INSERT INTO voice_session_quota (day, user_id, starts, last_started_at)
  SELECT ?1, ?2, 1, ?3
  WHERE (
    SELECT COALESCE(SUM(starts), 0) FROM voice_session_quota WHERE day = ?1
  ) < ?4
  ON CONFLICT (day, user_id) DO UPDATE SET
    starts = starts + 1,
    last_started_at = excluded.last_started_at
  WHERE starts < ?5 AND last_started_at <= ?3 - ?6
`;

function apiResponse(status, body, headers = {}) {
  const responseHeaders = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  };
  return status === 200 && typeof body === 'string'
    ? new Response(body, {status, headers: {...responseHeaders, 'Content-Type': 'application/sdp'}})
    : Response.json(body, {status, headers: responseHeaders});
}

async function readOffer(request) {
  if (Number(request.headers.get('content-length')) > maxOfferBytes) return null;
  if (!request.body) return '';

  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxOfferBytes);
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) return new TextDecoder().decode(buffer.subarray(0, size));
      if (size + value.byteLength > maxOfferBytes) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

export function createSitesWorker({fetchImpl = fetch, now = Date.now} = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const isConfig = url.pathname === '/api/voice-config';
      if (!isConfig && url.pathname !== '/api/realtime/session') {
        return env.ASSETS.fetch(request);
      }

      const method = isConfig ? 'GET' : 'POST';
      if (request.method !== method) {
        return apiResponse(405, {error: 'Method not allowed.'}, {Allow: method});
      }

      const userId = request.headers.get('oai-authenticated-user-id');
      if (!userId || !request.headers.get('oai-authenticated-user-email')) {
        return apiResponse(401, {code: 'sign_in_required', error: 'Sign in with ChatGPT to use OpenAI voice.'});
      }

      const apiKey = env.OPENAI_API_KEY?.trim();
      const model = env.OPENAI_REALTIME_MODEL?.trim() || defaultModel;
      if (!apiKey || !env.DB) {
        return apiResponse(503, {
          code: 'voice_unavailable',
          error: 'OpenAI voice is unavailable. Choose Browser speech in the field guide.',
        });
      }
      if (isConfig) return apiResponse(200, {configured: true, model});

      if (request.headers.get('origin') !== url.origin) {
        return apiResponse(403, {error: 'Voice sessions must start from this game.'});
      }
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/sdp') {
        return apiResponse(415, {error: 'Expected an SDP offer.'});
      }

      let sdp;
      try {
        sdp = await readOffer(request);
      } catch {
        return apiResponse(400, {error: 'Could not read the voice session offer.'});
      }
      if (sdp === null) return apiResponse(413, {error: 'Voice session offer is too large.'});
      if (!isVoiceOffer(sdp)) return apiResponse(400, {error: 'Invalid voice session offer.'});

      try {
        const timestamp = now();
        const day = new Date(timestamp).toISOString().slice(0, 10);
        const cutoff = new Date(timestamp - 86_400_000).toISOString().slice(0, 10);
        const [reservation] = await env.DB.batch([
          env.DB.prepare(reserveSession).bind(day, userId, timestamp, siteDaily, perAccountDaily, cooldownMs),
          env.DB.prepare('DELETE FROM voice_session_quota WHERE day < ?').bind(cutoff),
        ]);
        if (reservation.meta.changes !== 1) {
          return apiResponse(429, {error: 'Voice session limit reached. Try again later or choose Browser speech.'});
        }
      } catch {
        return apiResponse(503, {error: 'Voice sessions are temporarily unavailable. Try again later.'});
      }

      const {status, body} = await exchangeRealtimeOffer({
        apiKey, model, sdp, fetchImpl, signal: request.signal,
      });
      return apiResponse(status, body);
    },
  };
}

export default createSitesWorker();
