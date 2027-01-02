import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate'

export const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const readUint32 = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0

const writeUint32 = (target: Uint8Array, offset: number, value: number) => {
  target[offset] = (value >>> 24) & 0xff
  target[offset + 1] = (value >>> 16) & 0xff
  target[offset + 2] = (value >>> 8) & 0xff
  target[offset + 3] = value & 0xff
}

let crcTable: Uint32Array | null = null

const getCrcTable = (): Uint32Array => {
  if (crcTable) return crcTable
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  crcTable = table
  return table
}

const crc32 = (bytes: Uint8Array): number => {
  const table = getCrcTable()
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export const isPng = (bytes: Uint8Array): boolean =>
  PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)

const createPngChunk = (type: Uint8Array, data: Uint8Array): Uint8Array => {
  const chunk = new Uint8Array(12 + data.length)
  writeUint32(chunk, 0, data.length)
  chunk.set(type, 4)
  chunk.set(data, 8)
  const crcInput = new Uint8Array(type.length + data.length)
  crcInput.set(type, 0)
  crcInput.set(data, type.length)
  writeUint32(chunk, 8 + data.length, crc32(crcInput))
  return chunk
}

const insertPngChunkAfterIhdr = (pngBytes: Uint8Array, chunk: Uint8Array): Uint8Array => {
  const ihdrLength = readUint32(pngBytes, 8)
  const insertOffset = 8 + 12 + ihdrLength
  const output = new Uint8Array(pngBytes.length + chunk.length)
  output.set(pngBytes.slice(0, insertOffset), 0)
  output.set(chunk, insertOffset)
  output.set(pngBytes.slice(insertOffset), insertOffset + chunk.length)
  return output
}

export const insertPngTextChunk = (
  pngBytes: Uint8Array,
  keyword: string,
  text: string,
): Uint8Array => {
  if (!isPng(pngBytes)) throw new Error('Not a PNG file')
  const encoder = new TextEncoder()
  const type = encoder.encode('tEXt')
  const data = encoder.encode(`${keyword}\u0000${text}`)
  return insertPngChunkAfterIhdr(pngBytes, createPngChunk(type, data))
}

export const insertPngInternationalTextChunk = (
  pngBytes: Uint8Array,
  keyword: string,
  text: string,
  options: {
    compressed?: boolean
    languageTag?: string
    translatedKeyword?: string
  } = {},
): Uint8Array => {
  if (!isPng(pngBytes)) throw new Error('Not a PNG file')
  const encoder = new TextEncoder()
  const type = encoder.encode('iTXt')
  const keywordBytes = encoder.encode(keyword)
  const languageBytes = encoder.encode(options.languageTag || '')
  const translatedKeywordBytes = encoder.encode(options.translatedKeyword || '')
  const textBytes = strToU8(text)
  const compressed = options.compressed !== false
  const encodedTextBytes = compressed ? zlibSync(textBytes) : textBytes
  const data = new Uint8Array(
    keywordBytes.length + 1 + 1 + 1 + languageBytes.length + 1 + translatedKeywordBytes.length + 1 + encodedTextBytes.length,
  )
  let offset = 0
  data.set(keywordBytes, offset)
  offset += keywordBytes.length
  data[offset++] = 0
  data[offset++] = compressed ? 1 : 0
  data[offset++] = 0
  data.set(languageBytes, offset)
  offset += languageBytes.length
  data[offset++] = 0
  data.set(translatedKeywordBytes, offset)
  offset += translatedKeywordBytes.length
  data[offset++] = 0
  data.set(encodedTextBytes, offset)
  return insertPngChunkAfterIhdr(pngBytes, createPngChunk(type, data))
}

const readPngInternationalTextData = (
  data: Uint8Array,
  expectedKeyword: string,
): string | null => {
  const decoder = new TextDecoder()
  const keywordEnd = data.indexOf(0)
  if (keywordEnd <= 0 || keywordEnd + 5 > data.length) return null
  const keyword = decoder.decode(data.slice(0, keywordEnd))
  if (keyword !== expectedKeyword) return null
  const compressionFlag = data[keywordEnd + 1]
  const compressionMethod = data[keywordEnd + 2]
  if ((compressionFlag !== 0 && compressionFlag !== 1) || compressionMethod !== 0) return null
  let offset = keywordEnd + 3
  const languageEnd = data.indexOf(0, offset)
  if (languageEnd < 0) return null
  offset = languageEnd + 1
  const translatedKeywordEnd = data.indexOf(0, offset)
  if (translatedKeywordEnd < 0) return null
  offset = translatedKeywordEnd + 1
  const textBytes = data.slice(offset)
  try {
    return compressionFlag === 1 ? strFromU8(unzlibSync(textBytes)) : strFromU8(textBytes)
  } catch {
    return null
  }
}

export const readPngTextChunk = (
  pngBytes: Uint8Array,
  keyword: string,
): string | null => {
  if (!isPng(pngBytes)) return null
  const decoder = new TextDecoder()
  let offset = 8
  while (offset + 12 <= pngBytes.length) {
    const length = readUint32(pngBytes, offset)
    const type = decoder.decode(pngBytes.slice(offset + 4, offset + 8))
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > pngBytes.length) return null
    if (type === 'tEXt') {
      const data = pngBytes.slice(dataStart, dataEnd)
      const separator = data.indexOf(0)
      if (separator > 0 && decoder.decode(data.slice(0, separator)) === keyword) {
        return decoder.decode(data.slice(separator + 1))
      }
    }
    if (type === 'iTXt') {
      const text = readPngInternationalTextData(pngBytes.slice(dataStart, dataEnd), keyword)
      if (text !== null) return text
    }
    offset = dataEnd + 4
  }
  return null
}
