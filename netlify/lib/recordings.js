/* Member recordings Lisa approved on 2026-12-26. Only files that match these fingerprints can be stored or played.
   The audio itself is never in this repository. */
export const RECORDINGS = {
  'i-cant-make-myself-start': {
    title: 'I Can’t Make Myself Start', background: 'Gentle River',
    voice: 'fd4fe0dea8d9f2398e4b6326dc2cf5a1b19b7b8ff00541d5c6dd965b2e17d042',
    background_sound: 'e722429c6112d2184249b446c28c6157b4a7edcda970bd3af80c34ec08c25b42'
  },
  'i-dont-have-anything-left-today': {
    title: 'I Don’t Have Anything Left Today', background: 'Gentle Evening Rain',
    voice: '817a26acb5b0722a3861fd6a8f4583c97efaea4bd0859a7728f6fffcf2b3a81f',
    background_sound: 'c3d1701a460ac256dd27eb7eb13151d22a55650bf0f854d8f907ed014515e6ab'
  }
};
export const LAYERS = ['voice', 'background_sound'];
export const keyFor = (id, layer) => id + '/' + layer + '/' + RECORDINGS[id][layer] + '.m4a';
export function findByHash(hash) {
  for (const id of Object.keys(RECORDINGS)) for (const layer of LAYERS) if (RECORDINGS[id][layer] === hash) return { id, layer };
  return null;
}
