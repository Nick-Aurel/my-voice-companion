/**
 * Track which assistant sentences actually started playing.
 * heardText is only those sentences (design 6.3 / 6.4).
 */

export class HeardTextTracker {
  private readonly texts = new Map<number, string>();
  private readonly started = new Set<number>();

  noteSentence(sentenceId: number, text: string): void {
    this.texts.set(sentenceId, text);
  }

  noteStarted(sentenceId: number): void {
    this.started.add(sentenceId);
  }

  heardText(): string {
    const ids = [...this.started].sort((a, b) => a - b);
    return ids
      .map((id) => this.texts.get(id))
      .filter((text): text is string => Boolean(text?.trim()))
      .join(" ");
  }

  clear(): void {
    this.texts.clear();
    this.started.clear();
  }
}
