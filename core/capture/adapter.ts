import type { Page } from 'playwright';
import type { Dictionary, Rect } from '../schema';

export type ProofResult = { passed: boolean; actual: Record<string, string>; rect?: Rect };
export type Proof = (page: Page, expect: Record<string, string>) => Promise<ProofResult>;

/**
 * For anything `project.json` cannot say. Write it in `projects/<id>/adapter.ts` as the default export.
 * Every part is optional, and most projects need none of them.
 */
export type Adapter = {
  /** Starts the app and returns its address, for an app the studio should run by itself. */
  start?: () => Promise<string>;
  stop?: () => Promise<void>;
  /** Dictionaries that are not plain JSON. */
  labels?: () => Promise<Dictionary>;
  /** Runs after signing in and before the recording starts, so none of it is in the film. */
  prepare?: (page: Page, as: string | undefined) => Promise<void>;
  /** Puts the test data back, when a command is not enough. */
  reset?: () => Promise<void>;
  /** Your own checks, for a result that is not simply visible on the page. */
  proofs?: Record<string, Proof>;
  /** One reason not to film right now, or `undefined` when filming is open. */
  closed?: () => string | undefined;
};

export const defineAdapter = (adapter: Adapter): Adapter => adapter;
