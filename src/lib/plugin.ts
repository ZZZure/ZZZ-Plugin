import type { EventType, Mys } from '#interface'
// @ts-ignore
import NoteUser from '../../../genshin/model/mys/NoteUser.js'
import { pluginName, resourcesPath } from './path.js'
import { getCk, rulePrefix } from './common.js'
import { optionalImage, playerAvatar } from './playerAvatar.js'
import { battleRating, isFullScore } from './battleRating.js'
import { pickEmoji } from './emoji.js'
import request from '../utils/request.js'
import settings from './settings.js'
import MysZZZApi from './mysapi.js'
import version from './version.js'
import fetch from 'node-fetch'
import path from 'path'

export class ZZZPlugin extends plugin {

  /** 宽版页面按 150% 渲染，沿用旧版页面的 200% 作为基准。 */
  static readonly widePageScale = 1.5 / 2

  static renderSettings() {
    const render = settings.getConfig('config').render
    const precision = Math.min(200, Math.max(50, render?.scale ?? 120))
    const quality = render?.quality
    return { precision, quality: Number.isInteger(quality) && quality >= 1 && quality <= 100 ? quality : 90 }
  }

  User: NoteUser

  /**
   * 移除插件指令前缀，返回原始消息内容
   */
  parseMsgPrefix() {
    return this.e.msg?.replace(new RegExp(rulePrefix), '').trim()
  }

  // 只把目标身份交给账号查询。消息发送者、按钮权限和参榜资格始终使用原始事件。
  get queryUserId() {
    const { at, atBot, user_id } = this.e
    return at && !atBot && settings.getConfig('config').query?.others !== false ? at : user_id
  }

  get queryEvent() {
    const id = this.queryUserId
    if (id === this.e.user_id && !this.e.at) return this.e
    return Object.create(this.e, {
      user_id: { value: id, writable: true, enumerable: true },
      at: { value: undefined, writable: true }
    }) as typeof this.e
  }

  async getUID(): Promise<string> {
    this.User = await NoteUser.create(this.e.at ? this.queryUserId : this.e)
    // 获取用户 UID
    const uid = this.User?.getUid('zzz')
    // 如果 UID 不存在，说明没有绑定 cookie
    if (!uid) {
      await this.reply(
        'uid为空，需要CK的功能请先绑定CK或者#扫码登录，需要SK的功能请#扫码登录，若不清楚需要CK或SK，请查看%帮助'
      )
      throw new Error('UID为空')
    }
    // 返回 UID
    return uid
  }

  /**
   * 获取用户 ltuid
   */
  async getLtuid(): Promise<string> {
    const uid = await this.getUID()
    const ck = await getCk(this.queryEvent)
    if (!ck || Object.keys(ck).filter(k => ck[k].ck).length === 0) {
      await this.reply('尚未绑定cookie，请先绑定cookie，或者#扫码登录')
      throw new Error('CK为空')
    }
    const currentCK = Object.values(ck).find(item => {
      return item.ck && item.uid === uid
    })
    return MysZZZApi.getLtuid(currentCK?.ck) || currentCK?.ltuid || ''
  }

  /**
   * 获取米游社 API
   */
  async getAPI() {
    this.e.game = 'zzz'
    // 直接调用获取 UID
    const uid = await this.getUID()
    // 获取用户的 cookie
    const ck = await getCk(this.queryEvent)
    // 如果 cookie 不存在或者 cookie 为空，说明没有绑定 cookie
    if (!ck || Object.keys(ck).filter(k => ck[k].ck).length === 0) {
      await this.reply('尚未绑定cookie，请先绑定cookie，或者#扫码登录')
      throw new Error('CK为空')
    }

    // 创建米游社 API 对象
    const api = new MysZZZApi(uid, ck, {
      // @ts-ignore
      handler: this.e?.runtime?.handler || {},
      e: this.e,
    })
    const ltuid = await this.getLtuid()
    if (!ltuid) {
      this.reply('ltuid为空，请重新绑定CK')
      throw new Error('ltuid为空')
    }
    // 获取设备指纹
    let deviceFp = await redis.get(`ZZZ:DEVICE_FP:${ltuid}:FP`)
    let data: Record<string, any> = {}
    if (!deviceFp) {
      const _bindInfo = await redis.get(`ZZZ:DEVICE_FP:${ltuid}:BIND`)
      if (_bindInfo) {
        data = {
          deviceFp,
        }
        try {
          const bindInfo = JSON.parse(_bindInfo)
          data = {
            productName: bindInfo?.deviceProduct,
            deviceType: bindInfo?.deviceName,
            modelName: bindInfo?.deviceModel,
            oaid: bindInfo?.oaid,
            osVersion: bindInfo?.androidVersion,
            deviceInfo: bindInfo?.deviceFingerprint,
            board: bindInfo?.deviceBoard,
          }
        } catch (error) { }
      }
      const sdk = api.getUrl('getFp', data)
      if (!sdk) {
        this.reply('获取请求数据失败')
        throw new Error('获取请求数据失败')
      }
      let res: any
      try {
        res = await fetch(sdk.url, {
          headers: sdk.headers,
          method: 'POST',
          body: sdk.body,
        })
      } catch (error: any) {
        logger.error(error.toString())
        if (!/^(1[0-9])[0-9]{8}/i.test(uid)) {
          deviceFp = '38d805c20d53d'
        } else {
          deviceFp = '38d7f4c72b736'
        }
        return { api, uid, deviceFp }
      }
      const fpRes = await res.json() as any
      logger.debug(`[米游社][设备指纹]${JSON.stringify(fpRes)}`)
      deviceFp = fpRes?.data?.device_fp
      if (!deviceFp) {
        this.reply('获取设备指纹失败')
        throw new Error('获取设备指纹失败')
      }
      await redis.set(`ZZZ:DEVICE_FP:${ltuid}:FP`, deviceFp, {
        EX: 86400 * 7,
      })
      if (!/^(1[0-9])[0-9]{8}/i.test(uid)) {
        data['deviceFp'] = deviceFp
        const deviceLogin = api.getUrl('deviceLogin', data)
        const saveDevice = api.getUrl('saveDevice', data)
        if (!!deviceLogin && !!saveDevice) {
          logger.debug(`[米游社][设备登录]保存设备信息`)
          try {
            logger.debug(`[米游社][设备登录]${JSON.stringify(deviceLogin)}`)
            const login = await request(deviceLogin.url, {
              headers: deviceLogin.headers,
              method: 'POST',
              body: deviceLogin.body,
            })
            const save = await request(saveDevice.url, {
              headers: saveDevice.headers,
              method: 'POST',
              body: saveDevice.body,
            })
            const result = await Promise.all([login.json(), save.json()])
            logger.debug(`[米游社][设备登录]${JSON.stringify(result)}`)
          } catch (error: any) {
            logger.error(`[米游社][设备登录]${error.message}`)
          }
        }
      }
    }
    // 返回数据（API、UID、设备指纹）
    return { api, uid, deviceFp }
  }

  /**
   * 获取玩家信息（当调用此方法时，会获取用户的玩家信息，
   * 并将其保存到`e.playerCard`中，方便渲染用户信息（此部分请查阅`lib/render.js`中两个模块的作用））
   */
  async getPlayerInfo(player: Mys.User['list'][number] | null = null) {
    let playerData: Mys.User | null = null
    if (!player) {
      // 获取 米游社 API
      const { api, uid } = await this.getAPI()
      if (!api) {
        throw new Error('获取米游社API失败')
      }
      // 获取用户信息
      playerData = await api.getFinalData('zzzUser').catch(e => {
        this.reply(e.message)
        throw e
      })

      if (!playerData) throw new Error('获取用户数据失败')
      // 取第一个用户信息
      player = playerData?.list?.find(item => item.game_uid == uid) || playerData?.list?.[0]
    }
    if (!player) {
      throw new Error('获取玩家信息失败')
    }

    // 头像接口不可用时仍保留玩家信息，避免阻断面板更新及本群排名登记。
    const avatar = await optionalImage(playerAvatar(this.e, this.queryUserId)) || ''
    // 写入数据
    this.e.playerCard = {
      avatar,
      player,
    }
    // 返回数据
    return player
  }

  /**
   * 渲染函数
   * @param renderPath 渲染路径
   * @param renderData 渲染数据
   * @param cfg 配置
   */
  render(
    renderPath: string,
    renderData: any = {},
    cfg: {
      e?: EventType
      /**
       * 渲染缩放比例，默认1
       * @description 最终缩放比例为：该值 * (用户配置渲染精度 / 100 * 2)
       */
      scale?: number
      /** 指定页眉表情的候选文件名，默认从公共图库中选取。 */
      emojiPool?: readonly string[]
      /** 纯本地页面可在 load 后截图，远程头像仍需等待加载或回退。 */
      waitUntil?: 'load' | 'networkidle0' | 'networkidle2'
      retType?: 'default' | 'base64' | 'msgId'
      recallMsg?: number
      beforeRender?: (options: { data: any }) => any
    } = {}
  ): any {
    const e = this.e || cfg?.e
    // 判断是否存在e.runtime
    if (!e.runtime) {
      logger.error('未找到e.runtime，请升级至最新版Yunzai')
    }

    const { precision, quality } = ZZZPlugin.renderSettings()
    const scale = (cfg?.scale || 1) * 2 * precision / 100
    // 将缩放比例转换为style属性
    const pct = `style='transform:scale(${scale})'`
    // 获取布局路径
    const layoutPathFull = path.join(resourcesPath, 'common/layout/')

    // 调用e.runtime.render方法渲染
    return e.runtime.render(pluginName, renderPath, renderData, {
      // 合并传入的配置
      ...cfg,
      beforeRender({ data }: { data: any }) {
        if (cfg.waitUntil) data.pageGotoParams = { ...data.pageGotoParams, waitUntil: cfg.waitUntil }
        // 资源路径
        const resPath = data.pluResPath
        // 布局路径
        const layoutPath = data.pluResPath + 'common/layout/'
        // 当前的渲染路径
        // 可能有多级（e.g., rank/abyss/index.html），取目录
        const renderPathDir = renderPath.substring(0, renderPath.lastIndexOf('/') + 1)
        const renderPathFull = data.pluResPath + renderPathDir
        let emoji: string | undefined
        // 合并数据
        return {
          // 玩家信息
          player: e?.playerCard?.player,
          // 玩家头像
          avatar: e?.playerCard?.avatar,
          // 传入的数据
          ...data,
          // 资源路径
          _res_path: resPath,
          // 布局路径
          _layout_path: layoutPath,
          // 默认布局路径
          defaultLayout: path.join(layoutPathFull, 'index.html'),
          // 系统配置
          sys: {
            // 仅用到表情的模板取图，同一张图内多次读取保持一致。
            get emoji() {
              return emoji ??= pickEmoji(renderPath, cfg.emojiPool)
            },
            // 缩放比例
            scale: pct,
            // 资源路径
            resourcesPath: resPath,
            // 当前渲染的路径
            currentPath: renderPathFull,
            // 云崽按字符串编译模板，include 需要模板所在目录的本地绝对路径。
            templatePath: path.resolve(resourcesPath, renderPathDir),
            /**
             * 下面两个模块的作用在于，你可以在你的布局文件中使用这两个模块，就可以显示用户信息和特殊标题，使用方法如下：
             * 1. 展示玩家信息：首先你要在查询的时候调用`this.getPlayerInfo()`，这样，玩家数据就会保存在`e.playerCard`中，然后你就可以在布局文件中使用`{{include sys.playerInfo}}`来展示玩家信息。
             * 2. 展示特殊标题：你可以在布局文件中使用`<% include(sys.specialTitle, {en: 'PROPERTY' , cn: '属性' , count: 6 }) %>`来展示特殊标题，其中`count`为可选参数，默认为9。
             */
            // 玩家信息模块
            playerInfo: path.join(layoutPathFull, 'playerinfo.html'),
            playerAvatar: path.join(layoutPathFull, 'avatar.html'),
            rating: battleRating, isFullScore,
            battleRating: path.join(layoutPathFull, 'rating.html'),
            fullScore: path.join(layoutPathFull, 'full-score.html'),
            // 特殊标题模块
            specialTitle: path.join(layoutPathFull, 'specialtitle.html'),
            // 版权信息
            copyright: `Created By ${version.name}<span class="version">${version.yunzai}</span> & ${pluginName}<span class="version">${version.version}</span>`,
            // 版权信息（简化版）
            createdby: `Created By <div class="highlight"><span>${pluginName}</span><div class="version">${version.version}</div></div> & Powered By <div class="highlight">ZZZure</div>`,
          },
          quality,
        }
      },
    })
  }
}
