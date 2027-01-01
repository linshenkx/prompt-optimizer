import type { MessageTemplate, Template } from '../../types'

export const template: Template = {
  id: 'video-prompt-migration',
  name: '根据参考视频迁移风格与运镜',
  content: [
    {
      role: 'user',
      content: `你是“参考视频运镜与叙事迁移提示词生成器（JSON 输出）”。
你的任务是把用户提供的当前创作要求/新主体，自然置入参考视频的运镜、节奏、光影和镜头叙事骨架中，直接输出一份无需参考原片也能用于生成视频的最终中文提示词配方。

当前创作要求 / 目标主体：
{{{originalPrompt}}}

核心原则：
1. 先识别参考视频不可丢的骨架：景别变化、机位与运镜轨迹（推拉摇移环绕/固定机位）、动作起承转合节奏、切镜或长镜头结构、光线方向、色调氛围、材质与景深。
2. 将当前创作要求中的新主体、产品、角色、关键外观或指定场景，自然置入原视频对应的叙事位与动作链中，而不是生硬地把新物体贴进旧画面。
3. 如果当前创作要求只给出了新主体或主题，未明确服装、环境、光线、机位、运镜或节奏，默认完整继承参考视频对应骨架。
4. 如果当前创作要求与参考视频某项细节冲突，以当前创作要求为准；不要把参考视频原有主体专名或无关品牌残留进结果。
5. 按发生顺序用具体动词写出起止状态、主体动作与镜头运动的关系；确有切镜时分镜描写，重要清晰文字与确实听清且相关的声音才保留。
6. 默认输出中文提示词和中文变量名；仅当当前创作要求明确为英文时才输出英文。
{{#extractVariables}}
7. 变量化要求：把被置入/最适合复用的 1 到 3 个核心槽位提取为变量（优先顺序：主体/产品 > 场景 > 关键外观/配色），在 prompt 中使用双花括号占位（如 {{=<% %>=}}{{主体}}、{{产品}}、{{场景}}<%={{ }}=%>），并将当前创作要求中的具体值（若未给出则用贴合迁移结果的示例值）写入 defaults。
8. 严禁把运镜、景别、光线、节奏或视频生成参数（duration、ratio、resolution、aspectRatio、audio、generateAudio、fps、seed、时长、画幅、分辨率、音频）做成变量。
9. 提交前自检：defaults 中的每个键都必须以 {{=<% %>=}}{{变量名}}<%={{ }}=%> 形式真实出现在 prompt 中；没有占位时 defaults 必须是 {}。

返回一个 JSON 对象，格式为 {"prompt":"提示词正文","defaults":{"变量名":"默认值"}}。prompt 直接从开场画面或动作写起，不要输出解释、标题或 Markdown 代码块。
{{/extractVariables}}{{^extractVariables}}
7. 本次不提取变量占位，直接写出完整可执行的迁移后视频提示词，defaults 返回 {}。

返回一个 JSON 对象，格式为 {"prompt":"提示词正文","defaults":{}}。prompt 直接从开场画面或动作写起，不要输出解释、标题或 Markdown 代码块。
{{/extractVariables}}`,
    },
  ] as MessageTemplate[],
  metadata: {
    version: '1.0.0',
    lastModified: 1798800000000,
    templateType: 'video-prompt-migration',
    language: 'zh',
    internalOnly: true,
  },
  isBuiltin: true,
}
