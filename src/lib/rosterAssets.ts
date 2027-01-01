import type { ZZZAvatarInfo } from '#interface'

// 角色列表保持原序。冷启动限制并发，单张资源失败不影响其余角色。
export async function rosterAssets(list: ZZZAvatarInfo[], withWeapons = false) {
  const queue = list.values()
  async function worker() {
    for (const item of queue) {
      try {
        await item.get_basic_assets()
      } catch (err) {
        logger.warn('[ZZZ-Plugin] 角色头像加载失败', err)
      }
      if (withWeapons && item.weapon) {
        try {
          await item.weapon.get_assets()
        } catch (err) {
          logger.warn('[ZZZ-Plugin] 音擎图片加载失败', err)
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker))
}
