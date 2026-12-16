export interface LlmRequest {
  system: string;
  prompt: string;
  maxTokens: number;
}

/** A model backend. Implement this to add a provider. */
export interface LlmProvider {
  name: string;
  model: string;
  complete(req: LlmRequest): Promise<string>;
}

/** A statement the model made, with the repo files that support it. */
export interface Evidenced {
  text: string;
  /** Repo-relative paths. Only paths that exist are kept. */
  evidence: string[];
}

export interface ModuleNote {
  id: string;
  purpose: string;
  evidence: string[];
}

/** LLM-written understanding of a project. Stored in `.sdlcopilot/enrichment.json`. */
export interface Enrichment {
  version: 1;
  model: string;
  /** Hash of everything sent to the model. Unchanged input means no new call. */
  inputHash: string;
  summary?: Evidenced;
  modules: ModuleNote[];
  conventions: Evidenced[];
}
