/*
 * The content checks (src/lib/guess/content.ts) for the photo download
 * scripts: a new photo is kept only if it shows its answer, isn't a generic
 * scene and doesn't show the name. Loads the matcher once per run.
 */

import { CONTENT, checkContent } from "../../src/lib/guess/content.ts";
import { closeContentModels, measureContent, sectionPrompts } from "./content-metrics.ts";

type Answer = { id: string; name: string; aliases: string[] };
type Checks = { passed: boolean; failures: string[] };

/** A gate for one section's photos: returns the photo's checks with any content failures added. */
export async function contentGate(section: keyof typeof CONTENT & string, answers: Answer[]) {
  console.log("Loading the picture matcher and text reader…");
  const prompts = await sectionPrompts(section, answers);
  const names = new Map(answers.map((a) => [a.id, [a.name, ...a.aliases]]));
  return async (path: string, answerId: string, checks: Checks): Promise<Checks> => {
    // Photos that already failed don't need the slower check.
    if (!checks.passed) return checks;
    const failures = checkContent(await measureContent(path, answerId, prompts), names.get(answerId) ?? [], CONTENT[section].rules, CONTENT[section].scenes).map((f) => `content: ${f}`);
    return failures.length ? { passed: false, failures: [...checks.failures, ...failures] } : checks;
  };
}

export { closeContentModels };
