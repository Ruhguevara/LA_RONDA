import Dexie, { type Table } from 'dexie';
import type { Foto } from './tipos';

/** Única puerta a los datos. Para pasar a Supabase/PostGIS basta otra clase que cumpla esta interfaz. */
export interface FotoStore {
  todas(): Promise<Foto[]>;
  guardar(fotos: Foto[]): Promise<void>;
  cambiar(id: string, cambios: Partial<Foto>): Promise<void>;
  borrar(id: string): Promise<void>;
  borrarTodo(): Promise<void>;
}

export class StoreLocal implements FotoStore {
  private tabla: Table<Foto, string>;

  constructor(nombre = 'la-ronda') {
    const db = new Dexie(nombre);
    db.version(1).stores({ fotos: 'id' });
    this.tabla = db.table('fotos');
  }

  todas() { return this.tabla.toArray(); }
  async guardar(fotos: Foto[]) { await this.tabla.bulkPut(fotos); }
  async cambiar(id: string, cambios: Partial<Foto>) { await this.tabla.update(id, cambios); }
  async borrar(id: string) { await this.tabla.delete(id); }
  async borrarTodo() { await this.tabla.clear(); }
}
