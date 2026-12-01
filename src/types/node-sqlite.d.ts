/*
 * Types for Node's built-in SQLite driver (node:sqlite, Node 22.5+), which
 * the installed @types/node (v20) doesn't describe yet. Only the parts the
 * Guess engine uses. Delete this file after upgrading @types/node to v22+.
 */
declare module "node:sqlite" {
  type Value = null | number | bigint | string | Uint8Array;

  export class StatementSync {
    run(...params: Value[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    get(...params: Value[]): unknown;
    all(...params: Value[]): unknown[];
  }

  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean; readOnly?: boolean });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
