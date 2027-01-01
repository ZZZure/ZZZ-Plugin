import type { Mys } from '#interface'
import {
  getSquareAvatar,
  getSquareBangboo,
  getWeaponImage,
} from '../lib/download.js'

export async function getGachaIcon(item: Pick<Mys.Gacha['list'][number], 'item_type' | 'item_id'>) {
  const get = item.item_type === '音擎' ? getWeaponImage : item.item_type === '邦布' ? getSquareBangboo : getSquareAvatar
  return await get(item.item_id) || ''
}

export class SingleGachaLog {
  uid: string
  region_time_zone?: number
  gacha_id: string
  gacha_type: string
  item_id: string
  count: string
  time: string
  name: string
  lang: string
  item_type: string
  rank_type: string
  id: string
  square_icon: string

  constructor(data: Mys.Gacha['list'][number]) {
    const {
      uid,
      gacha_id,
      gacha_type,
      item_id,
      count,
      time,
      name,
      lang,
      item_type,
      rank_type,
      id,
    } = data
    this.uid = uid
    this.region_time_zone = data.region_time_zone
    this.gacha_id = gacha_id
    this.gacha_type = gacha_type
    this.item_id = item_id
    this.count = count
    this.time = time
    this.name = name
    this.lang = lang
    this.item_type = item_type
    this.rank_type = rank_type
    this.id = id

    this.square_icon = ''
  }

  async get_assets() {
    this.square_icon = await getGachaIcon(this)
  }
}

export class ZZZGachaLogResp {
  page: string
  size: string
  list: SingleGachaLog[]
  region: string
  region_time_zone: number

  constructor(data: Mys.Gacha) {
    const { page, size, list, region, region_time_zone } = data
    this.page = page
    this.size = size
    this.list = list.map(item => new SingleGachaLog({ ...item, region_time_zone }))
    this.region = region
    this.region_time_zone = region_time_zone
  }

}
