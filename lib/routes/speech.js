import { HttpError, bad } from '../http.js';
import { limit, note } from '../limits.js';
import { speechEnabled, cleanPhrase, savedClip, makeClip } from '../speech.js';

// GET /api/speech?t=Find%20cat  ->  an MP3 of that phrase.
// A phrase already made is served to anyone (it is only a word read aloud). Making a new one
// costs a little, so that needs a signed-in player and is capped per family per day.
export async function speak({ session, query }) {
  if (!speechEnabled()) throw new HttpError(404, 'Cloud voice is not set up');
  const phrase = cleanPhrase(query.get('t'));
  if (!phrase) throw bad('Cannot say that');
  let audio = await savedClip(phrase);
  if (!audio) {
    if (!session) throw new HttpError(401, 'Please sign in', 'signed_out');
    const key = `speech:${session.familyId}`;
    await limit(key, 3000, 1440);
    await note(key);
    audio = await makeClip(phrase);
  }
  return { raw: audio, type: 'audio/mpeg', cache: 'public, max-age=31536000, immutable' };
}
