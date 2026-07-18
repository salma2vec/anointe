import Dexie, { type EntityTable } from 'dexie';

export interface ArchiveEntry {
  id?: number;
  createdAt: Date;
  image: string;
  seed: number;
  preset: string;
  session: Record<string, unknown>;
}
class AnointeDatabase extends Dexie {
  entries!: EntityTable<ArchiveEntry, 'id'>;
  constructor() {
    super('anointe-archive');
    this.version(1).stores({ entries: '++id,createdAt,preset,seed' });
  }
}
export const archiveDatabase = new AnointeDatabase();
