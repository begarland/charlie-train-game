// Natural-sounding speech from Amazon Polly. Each phrase is generated once and kept in the database,
// so the same words are never paid for twice. Off unless the two POLLY_* keys are set; the games
// then fall back to the device's own voice.
import crypto from 'node:crypto';
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { one, q } from './db.js';

export const speechEnabled = () => !!(process.env.POLLY_ACCESS_KEY_ID && process.env.POLLY_SECRET_ACCESS_KEY);
const voice = () => process.env.POLLY_VOICE || 'Ivy';
const engine = () => process.env.POLLY_ENGINE || 'neural';

let client;
function polly() {
  client ??= new PollyClient({
    region: process.env.POLLY_REGION || 'us-east-1',
    endpoint: process.env.POLLY_ENDPOINT || undefined,
    credentials: { accessKeyId: process.env.POLLY_ACCESS_KEY_ID, secretAccessKey: process.env.POLLY_SECRET_ACCESS_KEY },
  });
  return client;
}

// Tidies a phrase so the same words always map to the same saved clip. Returns null if it is not speakable.
export function cleanPhrase(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= 140 && /^[A-Za-z0-9 .,!?'+:-]+$/.test(s) ? s : null;
}
const keyFor = phrase => crypto.createHash('sha256').update(`${voice()}|${engine()}|${phrase}`).digest('hex');

export async function savedClip(phrase) {
  const row = await one('select audio from speech_clips where key = $1', [keyFor(phrase)]);
  return row ? row.audio : null;
}

export async function makeClip(phrase) {
  const out = await polly().send(new SynthesizeSpeechCommand({
    Text: phrase, VoiceId: voice(), Engine: engine(), OutputFormat: 'mp3', SampleRate: '24000',
  }));
  const audio = Buffer.from(await out.AudioStream.transformToByteArray());
  await q('insert into speech_clips (key, phrase, audio) values ($1, $2, $3) on conflict (key) do nothing', [keyFor(phrase), phrase, audio]);
  return audio;
}
