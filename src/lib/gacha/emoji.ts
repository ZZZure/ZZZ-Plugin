import type { HOMO_TAG } from './const.js'
import type { GachaReport } from './report.js'

// 使用公共图库文件名，增删其他表情时不受编号变化影响。
export const GACHA_EMOJI = {
  欧狗在此: [
    '爱丽丝-送你.png', '爱芮-兴奋.png', '菲欧妮-鼻血.png',
    '可琳-受宠若惊.png', '莱卡恩-赞赏.png', '丽都漫步-比利.png',
    '南宫-自信.png', '诺姆-哄骗.png', '千夏-自信.png',
    '薇薇安-打call.png', '星见雅-满足.png', '耀嘉音-亮晶晶.png'
  ],
  小欧一把: [
    '爱芮-微笑.png', '爱芮-自信.png', '爱芮wink.png',
    '蕾米埃尔-喝奶茶.png', '丽都漫步-安比.png', '丽都漫步-珂蕾妲.png',
    '月城柳-推眼镜.png', '琉音-礼貌微笑.png', '南宫-害羞.png',
    '千夏听歌.png', '叶瞬光 爱心便当.png', '伊埃斯-喜欢.png'
  ],
  平稳保底: [
    '11号-干饭.png', '柏妮思02.png', '本-自信.png',
    '丽都漫步-艾莲.png', '丽都漫步-妮可.png', '丽都漫步-哲.png',
    '诺姆-好奇.png', '千夏-思考.png', '席德_浇花.png',
    '席德_难道说.png', '星见雅-啊？.png', '伊德海莉-发呆.png'
  ],
  运气不好: [
    '爱芮-生气.png', '安比-啊···.png', '橘福福-嗷呜.png',
    '丽都漫步-可琳.png', '卢西娅-完美伪装.png', '洛克茜-不中了.png',
    '南宫-生气.png', '千夏-哈气.png', '千夏-生气.png',
    '千夏-心累.png', '浅羽悠真-阴险.png', '伊埃斯-伤心.png'
  ],
  非到极致: [
    '爱丽丝-惊.png', '比利-爆哭.png', '菲欧妮-虚弱.png',
    '橘福福-emo.png', '可琳-紧张.png', '丽都漫步-安东.png',
    '丽都漫步-苍角.png', '丽都漫步-格莉丝.png', '丽都漫步-铃.png',
    '千夏哭.png', '薇薇安-记仇.png', '伊埃斯-不行了.png'
  ]
} as const satisfies Record<typeof HOMO_TAG[number], readonly string[]>

export function gachaEmojiPool(report: GachaReport) {
  if (report.mode !== 'detail') return
  // 角色、音擎优先使用主频段评级，其次使用重映、回响的有效评级。
  const tag = report.pools.find(pool => pool.tag)?.tag
  return tag ? GACHA_EMOJI[tag] : undefined
}
