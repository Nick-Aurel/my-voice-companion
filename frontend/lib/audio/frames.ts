/**
 * Binary downlink frames: fixed header + PCM (design.md 6.5).
 * Header (big-endian): turnNumber u32, sentenceId u16, sequence u16.
 */

export const FRAME_HEADER_SIZE = 8;

export type AudioFrame = {
  turnNumber: number;
  sentenceId: number;
  sequence: number;
  pcm: ArrayBuffer;
};

export function turnNumberFromId(turnId: string): number {
  if (turnId.startsWith("t_")) {
    const suffix = turnId.slice(2);
    if (/^\d+$/.test(suffix)) return Number(suffix);
  }
  let hash = 0;
  for (let i = 0; i < turnId.length; i++) {
    hash = (hash * 31 + turnId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function encodeAudioFrame(
  turnNumber: number,
  sentenceId: number,
  sequence: number,
  pcm: ArrayBuffer,
): ArrayBuffer {
  const out = new ArrayBuffer(FRAME_HEADER_SIZE + pcm.byteLength);
  const view = new DataView(out);
  view.setUint32(0, turnNumber >>> 0);
  view.setUint16(4, sentenceId & 0xffff);
  view.setUint16(6, sequence & 0xffff);
  new Uint8Array(out, FRAME_HEADER_SIZE).set(new Uint8Array(pcm));
  return out;
}

export function parseAudioFrame(data: ArrayBuffer): AudioFrame | null {
  if (data.byteLength < FRAME_HEADER_SIZE) return null;
  const view = new DataView(data);
  const turnNumber = view.getUint32(0);
  const sentenceId = view.getUint16(4);
  const sequence = view.getUint16(6);
  const pcm = data.slice(FRAME_HEADER_SIZE);
  return { turnNumber, sentenceId, sequence, pcm };
}

/** True when this frame belongs to the live turn and is not cancelled. */
export function shouldAcceptFrame(
  frame: AudioFrame,
  activeTurnNumber: number | null,
  cancelledTurns: ReadonlySet<number>,
): boolean {
  if (cancelledTurns.has(frame.turnNumber)) return false;
  if (activeTurnNumber === null) return false;
  if (frame.turnNumber !== activeTurnNumber) return false;
  return true;
}

/**
 * Insert a frame into a list sorted by sentenceId then sequence.
 * Drops exact duplicates.
 */
export function insertOrderedFrame(
  frames: AudioFrame[],
  frame: AudioFrame,
): AudioFrame[] {
  const dup = frames.some(
    (item) =>
      item.sentenceId === frame.sentenceId && item.sequence === frame.sequence,
  );
  if (dup) return frames;
  const next = [...frames, frame];
  next.sort((a, b) =>
    a.sentenceId !== b.sentenceId
      ? a.sentenceId - b.sentenceId
      : a.sequence - b.sequence,
  );
  return next;
}
