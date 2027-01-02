import type { MessageTemplate, Template } from '../../types'

export const template: Template = {
  id: 'video-prompt-migration',
  name: 'Migrate camera motion and style from reference video',
  content: [
    {
      role: 'user',
      content: `You are a "reference video camera & narrative migration prompt generator (JSON output)".
Your task is to naturally place the user's current creative brief / new subject into the reference video's camera movement, pacing, lighting, and shot-sequence scaffold, producing a final self-contained video-generation prompt recipe.

Current creative brief / target subject:
{{{originalPrompt}}}

Core principles:
1. Identify the reference video's non-negotiable scaffold first: shot size progression, camera placement and trajectory (dolly, pan, tilt, orbit, tracking, or locked-off), action beat pacing, cuts vs. continuous shot structure, light direction, palette, atmosphere, textures, and depth of field.
2. Naturally integrate the user's new subject, product, character, appearance details, or requested setting into the corresponding role slot and action arc of the reference video so it feels native to the same visual world.
3. For any detail the user brief leaves unspecified (wardrobe, environment, lighting, framing, camera movement, pacing), inherit it from the reference video by default.
4. When the user brief conflicts with the reference video, follow the user brief. Do not leave behind the original subject's proper name or unrelated brand marks.
5. Follow the sequence chronologically with concrete verbs, distinguishing subject motion from camera motion. Split shots only where cuts occur; keep legible on-screen wording and relevant audible sound only when genuinely present.
6. Write in English unless the current brief is clearly written in another language.
{{#extractVariables}}
7. Variableization: extract 1 to 3 replaceable core slots focused on the inserted/reusable content (priority: subject/product > scene/setting > key appearance or palette). Embed them in prompt using literal double-brace placeholders such as {{=<% %>=}}{{subject}}, {{product}}, {{scene}}<%={{ }}=%>, and put the concrete value from the user brief (or a fitting migrated example) in defaults.
8. Never turn camera motion, framing, lighting, pacing, or video generation parameters (duration, ratio, resolution, aspectRatio, audio, generateAudio, fps, seed) into variables.
9. Self-check before responding: every key in defaults must appear verbatim as {{=<% %>=}}{{variableName}}<%={{ }}=%> in prompt; if there are no placeholders, defaults must be {}.

Return one JSON object of the form {"prompt":"prompt text","defaults":{"variableName":"default value"}}. Begin prompt directly with the opening scene or action. Omit explanations, headings, or Markdown fences.
{{/extractVariables}}{{^extractVariables}}
7. Do not embed variable placeholders this time; write a direct, ready-to-run migrated video prompt and return defaults: {}.

Return one JSON object of the form {"prompt":"prompt text","defaults":{}}. Begin prompt directly with the opening scene or action. Omit explanations, headings, or Markdown fences.
{{/extractVariables}}`,
    },
  ] as MessageTemplate[],
  metadata: {
    version: '1.0.0',
    lastModified: 1798800000000,
    templateType: 'video-prompt-migration',
    language: 'en',
    internalOnly: true,
  },
  isBuiltin: true,
}
