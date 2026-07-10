/**
 * adventures/index.ts — টেক্সট অ্যাডভেঞ্চার registry + types.
 *
 * Each adventure is a self-contained, offline story graph where the decision
 * points are Bengali grammar corrections (proofreading, not conversation —
 * the audience is fluent speakers improving correctness, school → BCS).
 *
 * Adding a new adventure = drop a file in this directory and list it here.
 *
 * Authoring rules (the pedagogy IS the feature):
 * - Every `correct` option is genuinely correct প্রমিত Bengali.
 * - Every wrong option carries ONE specific, real, explainable error, and its
 *   `explanation` names the rule (why it's right/wrong).
 * - Branches (nextOnWrong) always rejoin the main spine — no dead ends.
 */

export type SceneId = string;

export interface DecisionOption {
  text: string;
  correct: boolean;
  explanation: string;
}

export interface Scene {
  id: SceneId;
  kind: 'narrative' | 'decision';
  speaker?: string;      // optional character name for dialogue
  body?: string;         // narrative text (Bengali)
  setup?: string;        // decision: story lead-in
  excerpt?: string;      // decision: the manuscript text to fix
  prompt?: string;       // decision: e.g. "শুদ্ধ রূপটি বেছে নাও:"
  errorType?: string;    // 'বানান' | 'বিরামচিহ্ন' | 'কারক ও বিভক্তি' | 'সন্ধি' | 'সমাস' | 'বাক্য গঠন' | 'প্রমিত রূপ' …
  options?: DecisionOption[];  // 3–4; exactly one correct
  xp?: number;           // awarded on first-try-correct
  next: SceneId | null;  // next scene; null → completion
  nextOnWrong?: SceneId; // optional fork on a wrong pick — must reconverge
}

export interface Adventure {
  id: string;
  title: string;
  subtitle: string;
  intro: string;
  emoji: string;
  grammarFocus: string[];
  startScene: SceneId;
  scenes: Record<SceneId, Scene>;
}

import { EDITOR_FINAL_EDITION } from './editorFinalEdition';

export const ADVENTURES: Adventure[] = [EDITOR_FINAL_EDITION];
