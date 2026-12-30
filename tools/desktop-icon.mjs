import fs from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const mark = fs.readFileSync('public/assets/mark.svg', 'utf8')
  .replace('viewBox="0 0 42 42"', 'viewBox="-6 -6 54 54"')
  .replace('<path', '<rect x="-6" y="-6" width="54" height="54" rx="12" fill="#121619"/><path')
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const header = Buffer.alloc(6 + sizes.length * 16)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
const images = sizes.map((size, i) => {
  const png = new Resvg(mark, {fitTo: {mode: 'width', value: size}}).render().asPng()
  const entry = 6 + 16 * i
  header[entry] = header[entry + 1] = size % 256
  header.writeUInt16LE(1, entry + 4)
  header.writeUInt16LE(32, entry + 6)
  header.writeUInt32LE(png.length, entry + 8)
  header.writeUInt32LE(offset, entry + 12)
  offset += png.length
  return png
})
fs.writeFileSync('desktop/RaidPath.ico', Buffer.concat([header, ...images]))
