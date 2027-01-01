import { publicImage } from '../publicImages.js'
import request from '../../utils/request.js'
import path from 'path'
import fs from 'fs'

/**
 * 下载文件
 * @param url 下载地址
 * @param savePath 保存路径
 */
export const downloadFile = async (url: string, savePath: string) => {
  // 下载文件
  try {
    const image = /\.(png|webp|gif|avif|jpe?g)$/i.test(savePath)
    const buffer = image ? await publicImage(url) : Buffer.from(await (await request(url, {}, 3)).arrayBuffer())
    if (!buffer?.length) return null
    // 保存文件
    if (!fs.existsSync(path.dirname(savePath))) {
      fs.mkdirSync(path.dirname(savePath), { recursive: true })
    }
    const tmp = savePath + '.' + process.pid + '.tmp'
    try {
      fs.writeFileSync(tmp, buffer)
      fs.renameSync(tmp, savePath)
    } finally {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
    }
    // 返回保存路径
    return savePath
  } catch (error) {
    return null
  }
}

/**
 * 查看文件是否存在，如果存在则返回路径，否则下载文件
 * @param url 下载地址
 * @param savePath 保存路径
 */
export const checkFile = async (url: any, savePath: string) => {
  if (fs.existsSync(savePath)) {
    const stats = fs.statSync(savePath)
    if (stats.size > 0) {
      return savePath
    }
  }
  if (!url) return null
  const download = await downloadFile(url, savePath)
  return download
}
