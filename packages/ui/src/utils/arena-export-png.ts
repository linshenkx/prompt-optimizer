import { insertPngInternationalTextChunk } from './favorite-share-export'
import { isSvgDocument } from './html-preview'
import {
  ARENA_BENCHMARK_PNG_KEYWORD,
  ARENA_WATERMARK,
  buildArenaBenchmarkPayload,
  formatDurationMs,
  formatTokenSummary,
  formatTokensPerSecond,
  type ArenaExportColumn,
  type ArenaExportData,
  type ArenaExportLabels,
} from './arena-export-shared'

export interface ArenaPngExportOptions {
  data: ArenaExportData
  labels: ArenaExportLabels
  canvasFactory?: () => HTMLCanvasElement
}

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", sans-serif'
const MONO_STACK = '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

const PALETTE = {
  bg: '#eaecef',
  surface: '#f5f6f9',
  surfaceElevated: '#eff1f6',
  border: '#d6dbe6',
  primary: '#545bb8',
  primarySoft: '#e6e9f9',
  accent: '#9b5332',
  accentSoft: '#f4eee3',
  accentBorder: '#d9cbb6',
  ink: '#1d2331',
  muted: '#556074',
  error: '#b42318',
} as const

const ensureCanvas = (canvasFactory?: () => HTMLCanvasElement): HTMLCanvasElement => {
  const canvas = canvasFactory?.() || document.createElement('canvas')
  if (!canvas.getContext) throw new Error('Canvas is not available')
  return canvas
}

const wrapCanvasText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number,
): { lines: string[]; truncated: boolean } => {
  const lines: string[] = []
  let truncated = false
  const paragraphs = text.split(/\r?\n/)
  for (let p = 0; p < paragraphs.length; p += 1) {
    const tokens = paragraphs[p].split(/(\s+)/).filter(Boolean)
    if (tokens.length === 0) {
      lines.push('')
    } else {
      let current = ''
      for (const token of tokens) {
        if (ctx.measureText(token).width > maxWidth) {
          for (const char of Array.from(token)) {
            const next = `${current}${char}`
            if (current && ctx.measureText(next).width > maxWidth) {
              lines.push(current.trimEnd())
              current = char
            } else {
              current = next
            }
          }
          continue
        }
        const next = `${current}${token}`
        if (current && ctx.measureText(next).width > maxWidth) {
          lines.push(current.trimEnd())
          current = token.trimStart()
        } else {
          current = next
        }
      }
      if (current) lines.push(current)
    }
    if (maxLines !== undefined && lines.length >= maxLines) {
      truncated = p < paragraphs.length - 1 || lines.length > maxLines
      if (lines.length > maxLines) lines.length = maxLines
      if (truncated && lines.length > 0) {
        lines[lines.length - 1] = `${lines[lines.length - 1].replace(/\s+$/, '').slice(0, -1)}…`
      }
      break
    }
  }
  return { lines, truncated }
}

const loadCanvasImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null)
      return
    }
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })

const drawImageContain = (
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
) => {
  const naturalW = image.naturalWidth || image.width
  const naturalH = image.naturalHeight || image.height
  if (!naturalW || !naturalH) return
  const scale = Math.min(boxW / naturalW, boxH / naturalH)
  const drawW = naturalW * scale
  const drawH = naturalH * scale
  const drawX = x + (boxW - drawW) / 2
  const drawY = y + (boxH - drawH) / 2
  ctx.drawImage(image, drawX, drawY, drawW, drawH)
}

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Failed to render Arena PNG comparison card'))
    }, 'image/png')
  })

const buildColumnMetricChips = (column: ArenaExportColumn): string[] => {
  const chips: string[] = []
  if (column.metrics?.ttftMs !== null && column.metrics?.ttftMs !== undefined) {
    chips.push(`TTFT ${formatDurationMs(column.metrics.ttftMs)}`)
  }
  if (column.metrics?.totalDurationMs !== null && column.metrics?.totalDurationMs !== undefined) {
    chips.push(formatDurationMs(column.metrics.totalDurationMs))
  }
  if (column.metrics?.tokensPerSecond !== null && column.metrics?.tokensPerSecond !== undefined) {
    chips.push(`${formatTokensPerSecond(column.metrics.tokensPerSecond)} tok/s`)
  }
  if (column.tokenUsage) {
    const tokens = formatTokenSummary(column.tokenUsage)
    if (tokens !== '-') chips.push(`${tokens} tok`)
  }
  if (column.kind === 'video' && column.video) {
    if (column.video.specsSummary) chips.push(column.video.specsSummary)
    if (column.video.costLabel) chips.push(column.video.costLabel)
  }
  return chips
}

const uint8ArrayToArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

/**
 * Prepares a standalone pure SVG for safe Canvas 2D rasterization without tainting.
 * Returns null if the SVG contains scripts, foreignObject, or external network references.
 */
export const sanitizeSvgForCanvas = (raw: string): string | null => {
  const source = raw.trim()
  if (!source || !isSvgDocument(source)) return null
  if (/<(?:script|foreignObject)\b/iu.test(source)) return null
  if (/\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:|\/\/|javascript:)/iu.test(source)) return null
  if (/url\(\s*["']?\s*(?:https?:|\/\/)/iu.test(source)) return null
  const svgTagMatch = source.match(/<svg\b[^>]*>/iu)
  if (!svgTagMatch) return null
  let openTag = svgTagMatch[0]
  if (!/\bxmlns\s*=/iu.test(openTag)) {
    openTag = openTag.replace(/<svg\b/iu, '<svg xmlns="http://www.w3.org/2000/svg"')
  }
  const hasWidth = /\bwidth\s*=/iu.test(openTag)
  const hasHeight = /\bheight\s*=/iu.test(openTag)
  if (!hasWidth || !hasHeight) {
    const viewBox = openTag.match(/\bviewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/iu)
    const w = viewBox ? Math.max(1, Math.round(Number(viewBox[1]))) : 480
    const h = viewBox ? Math.max(1, Math.round(Number(viewBox[2]))) : 320
    const dims = `${hasWidth ? '' : ` width="${w}"`}${hasHeight ? '' : ` height="${h}"`}`
    openTag = openTag.replace(/\/?>$/u, (end) => `${dims}${end}`)
  }
  return source.slice(0, svgTagMatch.index) + openTag + source.slice((svgTagMatch.index || 0) + svgTagMatch[0].length)
}

/** Line-based fence strip to keep readable prose outside HTML/SVG code blocks without fragile regexes. */
export const extractProseOutsideCodeFence = (content: string): string => {
  const lines = content.split(/\r?\n/u)
  const prose: string[] = []
  let activeClose: RegExp | null = null
  let sawHtmlOrSvgFence = false
  for (const line of lines) {
    if (activeClose) {
      if (activeClose.test(line)) activeClose = null
      continue
    }
    const opening = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/u)
    if (opening) {
      const lang = opening[2].trim().toLowerCase()
      if (lang === 'html' || lang === 'html5' || lang === 'svg') {
        sawHtmlOrSvgFence = true
        activeClose = new RegExp(`^ {0,3}${opening[1][0]}{${opening[1].length},}[ \\t]*$`, 'u')
        continue
      }
    }
    prose.push(line)
  }
  return sawHtmlOrSvgFence ? prose.join('\n').trim() : ''
}

export const extractHtmlArtifactSubtitle = (html: string): string => {
  const titleMatch = html.match(/<title\b[^>]*>([^<]+)<\/title>/iu)
  const headingMatch = html.match(/<h[1-3]\b[^>]*>([^<]+)<\/h[1-3]>/iu)
  const raw = (titleMatch?.[1] || headingMatch?.[1] || '').replace(/\s+/gu, ' ').trim()
  return raw.length > 48 ? `${raw.slice(0, 48)}…` : raw
}

interface HtmlArtifactBox {
  subtitle: string
  lineCount: number
  height: number
}

interface MeasuredCard {
  column: ArenaExportColumn
  titleLines: string[]
  paramLines: string[]
  chips: string[]
  bodyLines: string[]
  truncated: boolean
  images: HTMLImageElement[]
  videoCover: HTMLImageElement | null
  videoPlaceholder: boolean
  svgPreview: HTMLImageElement | null
  htmlArtifact: HtmlArtifactBox | null
  height: number
}

export const createArenaComparisonPng = async (
  options: ArenaPngExportOptions,
): Promise<{ blob: Blob; embeddedPayloadBytes: number }> => {
  const { data, labels, canvasFactory } = options
  const canvas = ensureCanvas(canvasFactory)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is not available')

  const colCount = Math.max(1, data.columns.length)
  const colsPerRow = colCount >= 4 ? (colCount === 4 ? 4 : 3) : colCount
  const canvasWidth = colsPerRow >= 4 ? 1680 : colsPerRow === 3 ? 1440 : 1200
  const padding = 48
  const gap = 18
  const innerWidth = canvasWidth - padding * 2
  const cardWidth = (innerWidth - gap * (colsPerRow - 1)) / colsPerRow
  const cardPad = 20
  const cardInnerW = cardWidth - cardPad * 2

  const refImages = (
    await Promise.all(
      data.referenceImages.filter((s) => s.startsWith('data:image/')).slice(0, 6).map(loadCanvasImage),
    )
  ).filter((img): img is HTMLImageElement => Boolean(img))

  const columnImagesList = await Promise.all(
    data.columns.map(async (col) =>
      (
        await Promise.all(
          col.images.filter((s) => s.startsWith('data:image/')).slice(0, 2).map(loadCanvasImage),
        )
      ).filter((img): img is HTMLImageElement => Boolean(img)),
    ),
  )

  const columnVideoCovers = await Promise.all(
    data.columns.map(async (col) => {
      const cover = col.kind === 'video' ? col.video?.coverImage : ''
      if (!cover || !cover.startsWith('data:image/')) return null
      return loadCanvasImage(cover)
    }),
  )

  const columnSvgPreviews = await Promise.all(
    data.columns.map(async (col) => {
      if (!col.htmlCandidate || !isSvgDocument(col.htmlCandidate)) return null
      const safeSvg = sanitizeSvgForCanvas(col.htmlCandidate)
      if (!safeSvg) return null
      return loadCanvasImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`)
    }),
  )

  ctx.font = `400 18px ${FONT_STACK}`
  const promptMeasured = wrapCanvasText(ctx, data.prompt || '-', innerWidth - 40, 10)

  const measuredCards: MeasuredCard[] = data.columns.map((column, index) => {
    ctx.font = `700 20px ${FONT_STACK}`
    const titleLines = wrapCanvasText(ctx, column.displayName, cardInnerW - 44, 2).lines
    ctx.font = `500 13px ${MONO_STACK}`
    const paramLines = column.parameterSummary
      ? wrapCanvasText(ctx, column.parameterSummary, cardInnerW, 2).lines
      : []
    const chips = buildColumnMetricChips(column)
    const images = columnImagesList[index] || []
    const videoCover = columnVideoCovers[index] || null
    const videoPlaceholder = Boolean(column.kind === 'video' && column.video && !videoCover && !column.errorText)
    const svgPreview = columnSvgPreviews[index] || null
    const isHtmlArtifact = Boolean(column.htmlCandidate && !svgPreview && !column.errorText)
    const htmlArtifact: HtmlArtifactBox | null = isHtmlArtifact
      ? {
          subtitle: extractHtmlArtifactSubtitle(column.htmlCandidate),
          lineCount: column.htmlCandidate.split(/\r?\n/u).length,
          height: extractHtmlArtifactSubtitle(column.htmlCandidate) ? 128 : 104,
        }
      : null

    const rawBody = column.errorText
      ? `${labels.errorPrefix}: ${column.errorText}`
      : (svgPreview || htmlArtifact)
        ? extractProseOutsideCodeFence(column.resultText)
        : (column.resultText || (column.images.length || videoCover || videoPlaceholder ? '' : labels.emptyOutput))
    ctx.font = `400 15px ${FONT_STACK}`
    const bodyMaxLines = svgPreview || htmlArtifact ? 8 : 18
    const bodyMeasured = rawBody ? wrapCanvasText(ctx, rawBody, cardInnerW, bodyMaxLines) : { lines: [], truncated: false }

    let height = cardPad + Math.max(28, titleLines.length * 26)
    if (column.providerName) height += 18
    if (paramLines.length > 0) height += 6 + paramLines.length * 18
    if (chips.length > 0) height += 36
    height += 14
    if (videoCover) height += 248 + 10
    else if (videoPlaceholder) height += 120 + 10
    if (images.length > 0) height += images.length * 240 + (images.length - 1) * 10 + 10
    if (svgPreview) height += 248 + 10
    if (htmlArtifact) height += htmlArtifact.height + 10
    if (bodyMeasured.lines.length > 0) height += bodyMeasured.lines.length * 23 + 4
    if (bodyMeasured.truncated) height += 20
    height += cardPad

    return {
      column,
      titleLines,
      paramLines,
      chips,
      bodyLines: bodyMeasured.lines,
      truncated: bodyMeasured.truncated,
      images,
      videoCover,
      videoPlaceholder,
      svgPreview,
      htmlArtifact,
      height,
    }
  })

  const rows: MeasuredCard[][] = []
  for (let i = 0; i < measuredCards.length; i += colsPerRow) {
    rows.push(measuredCards.slice(i, i + colsPerRow))
  }
  const rowHeights = rows.map((row) => Math.max(220, ...row.map((card) => card.height)))

  const eyebrowHeight = 32
  const headerHeight = 14 + padding + eyebrowHeight + 16 + 22
  const refHeight = refImages.length > 0 ? 116 : 0
  const promptHeight = 52 + promptMeasured.lines.length * 27 + refHeight + 16
  const cardsTotalHeight = rowHeights.reduce((sum, h) => sum + h, 0) + gap * Math.max(0, rows.length - 1)
  const footerHeight = 68

  canvas.width = canvasWidth
  canvas.height = Math.ceil(headerHeight + promptHeight + 18 + cardsTotalHeight + footerHeight + 24)

  // Background and top Precision Studio accent strip
  ctx.fillStyle = PALETTE.bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = PALETTE.border
  ctx.fillRect(0, 0, canvas.width, 10)
  ctx.fillStyle = PALETTE.primary
  ctx.fillRect(0, 0, 260, 10)
  ctx.fillStyle = PALETTE.accent
  ctx.fillRect(260, 0, 120, 10)

  let y = 10 + padding
  const badgeText = data.anonymous ? labels.eyebrowBlind : labels.eyebrow
  ctx.font = `700 15px ${FONT_STACK}`
  const badgeW = Math.min(innerWidth, ctx.measureText(badgeText).width + 30)
  drawRoundedRect(ctx, padding, y, badgeW, eyebrowHeight, 16)
  ctx.fillStyle = data.anonymous ? PALETTE.accentSoft : PALETTE.primarySoft
  ctx.fill()
  ctx.fillStyle = data.anonymous ? PALETTE.accent : PALETTE.primary
  ctx.fillText(badgeText, padding + 15, y + 21)

  const dateText = new Date(data.createdAt).toLocaleString(labels.htmlLang)
  ctx.font = `500 13px ${MONO_STACK}`
  ctx.fillStyle = PALETTE.muted
  ctx.fillText(dateText, padding + badgeW + 16, y + 20)
  y += eyebrowHeight + 18

  // Prompt task card
  drawRoundedRect(ctx, padding, y, innerWidth, promptHeight - 16, 10)
  ctx.fillStyle = PALETTE.surface
  ctx.fill()
  ctx.strokeStyle = PALETTE.border
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = PALETTE.primary
  ctx.fillRect(padding, y, 5, promptHeight - 16)

  ctx.font = `700 13px ${FONT_STACK}`
  ctx.fillStyle = PALETTE.primary
  ctx.fillText(labels.promptTitle.toUpperCase(), padding + 20, y + 26)
  ctx.font = `400 18px ${FONT_STACK}`
  ctx.fillStyle = PALETTE.ink
  let py = y + 54
  for (const line of promptMeasured.lines) {
    ctx.fillText(line, padding + 20, py)
    py += 27
  }
  if (refImages.length > 0) {
    const thumbSize = 86
    let rx = padding + 20
    const ry = py + 6
    for (const image of refImages) {
      drawRoundedRect(ctx, rx, ry, thumbSize, thumbSize, 8)
      ctx.fillStyle = PALETTE.surfaceElevated
      ctx.fill()
      ctx.strokeStyle = PALETTE.border
      ctx.stroke()
      drawImageContain(ctx, image, rx + 4, ry + 4, thumbSize - 8, thumbSize - 8)
      rx += thumbSize + 10
    }
  }
  y += promptHeight + 12

  // Comparison cards
  rows.forEach((row, rowIndex) => {
    const rowH = rowHeights[rowIndex]
    row.forEach((card, colIndex) => {
      const cx = padding + colIndex * (cardWidth + gap)
      const cy = y
      drawRoundedRect(ctx, cx, cy, cardWidth, rowH, 10)
      ctx.fillStyle = PALETTE.surface
      ctx.fill()
      ctx.strokeStyle = PALETTE.border
      ctx.lineWidth = 1
      ctx.stroke()

      // Column letter badge
      const badgeSize = 26
      drawRoundedRect(ctx, cx + cardPad, cy + cardPad, badgeSize, badgeSize, 6)
      ctx.fillStyle = data.anonymous ? PALETTE.accentSoft : PALETTE.primarySoft
      ctx.fill()
      ctx.font = `700 13px ${MONO_STACK}`
      ctx.fillStyle = data.anonymous ? PALETTE.accent : PALETTE.primary
      const letterW = ctx.measureText(card.column.letter).width
      ctx.fillText(card.column.letter, cx + cardPad + (badgeSize - letterW) / 2, cy + cardPad + 18)

      let ty = cy + cardPad + 20
      ctx.font = `700 19px ${FONT_STACK}`
      ctx.fillStyle = PALETTE.ink
      for (const line of card.titleLines) {
        ctx.fillText(line, cx + cardPad + badgeSize + 10, ty)
        ty += 24
      }
      if (card.column.providerName) {
        ctx.font = `500 12px ${FONT_STACK}`
        ctx.fillStyle = PALETTE.muted
        ctx.fillText(card.column.providerName, cx + cardPad + badgeSize + 10, ty - 4)
        ty += 16
      }
      if (card.paramLines.length > 0) {
        ty += 4
        ctx.font = `500 12.5px ${MONO_STACK}`
        ctx.fillStyle = PALETTE.muted
        for (const line of card.paramLines) {
          ctx.fillText(line, cx + cardPad, ty)
          ty += 17
        }
      }
      if (card.chips.length > 0) {
        ty += 8
        let chipX = cx + cardPad
        ctx.font = `600 12px ${MONO_STACK}`
        for (const chip of card.chips) {
          const cw = ctx.measureText(chip).width + 14
          if (chipX + cw > cx + cardWidth - cardPad) break
          drawRoundedRect(ctx, chipX, ty, cw, 22, 11)
          ctx.fillStyle = PALETTE.surfaceElevated
          ctx.fill()
          ctx.strokeStyle = PALETTE.border
          ctx.stroke()
          ctx.fillStyle = PALETTE.muted
          ctx.fillText(chip, chipX + 7, ty + 15)
          chipX += cw + 6
        }
        ty += 30
      }

      // Divider
      ctx.strokeStyle = PALETTE.border
      ctx.beginPath()
      ctx.moveTo(cx + cardPad, ty)
      ctx.lineTo(cx + cardWidth - cardPad, ty)
      ctx.stroke()
      ty += 14

      if (card.videoCover) {
        drawRoundedRect(ctx, cx + cardPad, ty, cardInnerW, 248, 8)
        ctx.fillStyle = '#111622'
        ctx.fill()
        drawImageContain(ctx, card.videoCover, cx + cardPad + 4, ty + 4, cardInnerW - 8, 240)
        const vBadge = labels.videoPreviewBadge || 'VIDEO'
        ctx.font = `700 11px ${MONO_STACK}`
        const vBadgeW = ctx.measureText(vBadge).width + 14
        drawRoundedRect(ctx, cx + cardPad + 10, ty + 10, vBadgeW, 20, 10)
        ctx.fillStyle = 'rgba(29, 35, 49, 0.78)'
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(vBadge, cx + cardPad + 17, ty + 24)
        const playCx = cx + cardPad + cardInnerW / 2
        const playCy = ty + 124
        ctx.beginPath()
        ctx.arc(playCx, playCy, 22, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(29, 35, 49, 0.68)'
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(playCx - 6, playCy - 9)
        ctx.lineTo(playCx + 10, playCy)
        ctx.lineTo(playCx - 6, playCy + 9)
        ctx.closePath()
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ty += 258
      } else if (card.videoPlaceholder) {
        drawRoundedRect(ctx, cx + cardPad, ty, cardInnerW, 120, 8)
        ctx.fillStyle = PALETTE.surfaceElevated
        ctx.fill()
        ctx.strokeStyle = PALETTE.border
        ctx.stroke()
        const vBadge = labels.videoPreviewBadge || 'VIDEO'
        ctx.font = `700 12px ${MONO_STACK}`
        ctx.fillStyle = PALETTE.primary
        ctx.fillText(vBadge, cx + cardPad + 14, ty + 30)
        ctx.font = `500 13px ${FONT_STACK}`
        ctx.fillStyle = PALETTE.ink
        ctx.fillText(card.column.video?.specsSummary || labels.statusSuccess, cx + cardPad + 14, ty + 58)
        if (card.column.video?.costLabel) {
          ctx.font = `500 12px ${MONO_STACK}`
          ctx.fillStyle = PALETTE.muted
          ctx.fillText(card.column.video.costLabel, cx + cardPad + 14, ty + 84)
        }
        ty += 130
      }

      for (const image of card.images) {
        drawRoundedRect(ctx, cx + cardPad, ty, cardInnerW, 240, 8)
        ctx.fillStyle = PALETTE.surfaceElevated
        ctx.fill()
        drawImageContain(ctx, image, cx + cardPad + 4, ty + 4, cardInnerW - 8, 232)
        ty += 250
      }

      if (card.svgPreview) {
        drawRoundedRect(ctx, cx + cardPad, ty, cardInnerW, 248, 8)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.strokeStyle = PALETTE.border
        ctx.stroke()
        drawImageContain(ctx, card.svgPreview, cx + cardPad + 12, ty + 28, cardInnerW - 24, 208)
        ctx.font = `600 11px ${MONO_STACK}`
        const svgBadgeW = ctx.measureText(labels.svgPreviewBadge).width + 14
        drawRoundedRect(ctx, cx + cardPad + 8, ty + 8, svgBadgeW, 20, 10)
        ctx.fillStyle = PALETTE.primarySoft
        ctx.fill()
        ctx.fillStyle = PALETTE.primary
        ctx.fillText(labels.svgPreviewBadge, cx + cardPad + 15, ty + 22)
        ty += 258
      }

      if (card.htmlArtifact) {
        const boxH = card.htmlArtifact.height
        drawRoundedRect(ctx, cx + cardPad, ty, cardInnerW, boxH, 8)
        ctx.fillStyle = PALETTE.surfaceElevated
        ctx.fill()
        ctx.strokeStyle = PALETTE.border
        ctx.stroke()
        ctx.fillStyle = PALETTE.primary
        ctx.fillRect(cx + cardPad, ty, 4, boxH)

        drawRoundedRect(ctx, cx + cardPad + 14, ty + 14, 48, 22, 6)
        ctx.fillStyle = PALETTE.primarySoft
        ctx.fill()
        ctx.font = `700 11.5px ${MONO_STACK}`
        ctx.fillStyle = PALETTE.primary
        ctx.fillText('HTML', cx + cardPad + 23, ty + 29)

        ctx.font = `700 15px ${FONT_STACK}`
        ctx.fillStyle = PALETTE.ink
        ctx.fillText(labels.htmlArtifactTitle, cx + cardPad + 70, ty + 30)

        let ay = ty + 56
        if (card.htmlArtifact.subtitle) {
          ctx.font = `500 13px ${FONT_STACK}`
          ctx.fillStyle = PALETTE.ink
          ctx.fillText(card.htmlArtifact.subtitle, cx + cardPad + 14, ay)
          ay += 24
        }
        ctx.font = `500 12px ${MONO_STACK}`
        ctx.fillStyle = PALETTE.muted
        ctx.fillText(labels.htmlArtifactLines(card.htmlArtifact.lineCount), cx + cardPad + 14, ay)
        ay += 22
        ctx.font = `400 12.5px ${FONT_STACK}`
        ctx.fillStyle = PALETTE.primary
        ctx.fillText(labels.htmlArtifactHint, cx + cardPad + 14, ay)
        ty += boxH + 10
      }

      if (card.bodyLines.length > 0) {
        ctx.font = `400 15px ${FONT_STACK}`
        ctx.fillStyle = card.column.errorText ? PALETTE.error : PALETTE.ink
        for (const line of card.bodyLines) {
          ctx.fillText(line, cx + cardPad, ty + 14)
          ty += 23
        }
      }
      if (card.truncated) {
        ctx.font = `500 12px ${FONT_STACK}`
        ctx.fillStyle = PALETTE.muted
        ctx.fillText(labels.truncatedNote, cx + cardPad, ty + 16)
      }
    })
    y += rowH + gap
  })

  // Footer
  y += 8
  ctx.font = `500 13px ${FONT_STACK}`
  ctx.fillStyle = PALETTE.muted
  ctx.fillText(labels.pngImportNote, padding, y + 18)
  if (data.watermark) {
    const watermarkText = `${ARENA_WATERMARK.projectName} · ${ARENA_WATERMARK.displayUrl}`
    ctx.font = `600 14px ${MONO_STACK}`
    ctx.fillStyle = PALETTE.primary
    const ww = ctx.measureText(watermarkText).width
    ctx.fillText(watermarkText, canvasWidth - padding - ww, y + 18)
  }

  const rendered = await canvasToPngBlob(canvas)
  const pngBytes = new Uint8Array(await rendered.arrayBuffer())
  const payload = buildArenaBenchmarkPayload(data)
  const payloadJson = JSON.stringify(payload)
  const withMetadata = insertPngInternationalTextChunk(pngBytes, ARENA_BENCHMARK_PNG_KEYWORD, payloadJson)

  return {
    blob: new Blob([uint8ArrayToArrayBuffer(withMetadata)], { type: 'image/png' }),
    embeddedPayloadBytes: payloadJson.length,
  }
}
