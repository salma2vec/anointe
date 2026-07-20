import { archiveDatabase } from '../storage/archive';

export class CaptureManager {
  constructor(
    private readonly getImage: () => string,
    private readonly getSession: () => Record<string, unknown>,
  ) {}
  downloadPng(filename = 'anointe-still.png'): void {
    const link = document.createElement('a');
    link.download = filename;
    link.href = this.getImage();
    link.click();
  }
  downloadSession(): void {
    const blob = new Blob([JSON.stringify(this.getSession(), null, 2)], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.download = 'anointe-session.json';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async archive(seed: number): Promise<void> {
    const session = this.getSession();
    await archiveDatabase.entries.add({
      createdAt: new Date(),
      image: this.getImage(),
      seed,
      preset: typeof session.preset === 'string' ? session.preset : 'fairytale',
      session,
    });
  }
}
