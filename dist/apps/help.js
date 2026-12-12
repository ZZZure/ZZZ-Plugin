import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
const helpData = [
    {
        title: '信息查询',
        icon: 'Fire',
        items: [
            {
                title: '基本信息',
                desc: '查看玩家的角色和邦布列表',
                needCK: true,
                needSK: false,
                commands: ['card', '卡片', '角色', '个人信息'],
            },
            {
                title: '便签',
                desc: '查看体力、刮刮卡、营业、每日任务完成情况等信息',
                needCK: true,
                needSK: false,
                commands: ['note', '便签', '便笺', '体力', '每日'],
            },
            {
                title: '单月月报/菲林/邦布券/母带统计',
                desc: '查看单月菲林、邦布券、加密/原装母带的收入情况（查询结果也会写入数据库）。其中，参数可以为空（默认为本月），也可以为年份月份或者月份，例如：2024年9月、9月、上月',
                needCK: true,
                needSK: false,
                commands: [
                    'monthly+[参数]',
                    '菲林+[参数]',
                    '邦布券+[参数]',
                    '收入+[参数]',
                    '月报+[参数]',
                ],
            },
            {
                title: '查看全部月报/菲林/邦布券/母带统计',
                desc: '查看菲林、邦布券、加密/原装母带的收入总情况（会查询全部可查询月份+已保存数据，新旧数据会进行合并）。',
                needCK: true,
                needSK: false,
                commands: [
                    'monthly统计',
                    '菲林统计',
                    '邦布券统计',
                    '收入统计',
                    '月报统计',
                ],
            },
            {
                title: '区域收集',
                desc: '查看在每个区域的收集进度',
                needCK: true,
                needSK: false,
                commands: ['区域收集', '探索'],
            },
        ],
    },
    {
        title: '抽卡记录',
        icon: 'Ice',
        items: [
            {
                title: '刷新抽卡记录',
                desc: '使用当前 UID 绑定的 Cookie 直接更新抽卡记录，不生成链接。记录较多时请等待更新完成后再查看',
                needCK: true,
                needSK: false,
                commands: ['刷新/更新抽卡', '刷新/更新抽卡链接', '刷新/更新抽卡记录'],
            },
            {
                title: '获取抽卡记录链接',
                desc: '仅私聊。国服需要 Stoken 和逍遥插件，国际服需要含 CookieToken 的 HoYoLAB Cookie。链接可用于第三方抽卡工具，请勿公开分享',
                needCK: true,
                needSK: true,
                commands: ['获取抽卡链接'],
            },
            {
                title: '查看抽卡记录',
                desc: '查看抽卡记录，需要手动%刷新抽卡记录，否则读取的是缓存数据',
                needCK: false,
                needSK: false,
                commands: ['抽卡分析', '抽卡记录', '抽卡统计'],
            },
        ],
    },
    {
        title: '角色面板',
        icon: 'Electric',
        items: [
            {
                title: '刷新角色面板',
                desc: '%更新展柜面板 通过Enka接口获取游戏内展柜角色，无需CK；%更新角色名面板 仅米游社可指定角色更新（需CK），多名角色可用空格/逗号/顿号分隔',
                needCK: true,
                needSK: false,
                commands: ['刷新面板', '更新面板', '刷新/更新展柜面板', '更新角色名面板', '更新角色A、角色B面板'],
            },
            {
                title: '查看角色面板列表',
                desc: '查看已保存的角色面板列表',
                needCK: false,
                needSK: false,
                commands: ['面板', '面板列表'],
            },
            {
                title: '查看角色面板',
                desc: '查看角色详细面板/技能伤害信息',
                needCK: false,
                needSK: false,
                commands: ['角色名+面板', '角色名+伤害'],
            },
            {
                title: '查看角色面板图',
                desc: '查看自定义角色面板图，在添加或者删除角色图后，会导致角色图的ID发生变化，此时需要重新获取图片列表来查看ID，否则可能会删除错误的图片',
                needCK: false,
                needSK: false,
                commands: ['查看+角色名+面板图[+页码]', '查看+角色名+角色图[+页码]'],
            },
            {
                title: '获取角色面板图',
                desc: '获取自定义角色面板图原图片，可以用于下载图片，直接回复面板图片的消息并携带指令即可',
                needCK: false,
                needSK: false,
                commands: ['原图'],
            },
            {
                title: '练度统计',
                desc: '查看角色练度统计（如果更新需要先%刷新面板）',
                needCK: false,
                needSK: false,
                commands: ['练度', '练度统计'],
            },
        ],
    },
    {
        title: '战绩查询',
        icon: 'Ether',
        items: [
            {
                title: '查看式舆防卫战',
                desc: '查看式舆防卫战(深渊)信息',
                needCK: true,
                needSK: false,
                commands: ['式舆防卫战', '防卫战', '式舆', '深渊', '防卫'],
            },
            {
                title: '查看上期式舆防卫战',
                desc: '查看上期式舆防卫战(深渊)信息',
                needCK: true,
                needSK: false,
                commands: [
                    '上期式舆防卫战',
                    '上期防卫战',
                    '上期式舆',
                    '上期深渊',
                    '上期防卫',
                ],
            },
            {
                title: '查看危局强袭战',
                desc: '查看危局强袭战信息',
                needCK: true,
                needSK: false,
                commands: ['危局强袭战', '危局', '强袭', '强袭战'],
            },
            {
                title: '查看上期危局强袭战',
                desc: '查看上期危局强袭战信息',
                needCK: true,
                needSK: false,
                commands: ['上期式舆防卫战', '上期危局', '上期强袭', '上期强袭战'],
            },
            {
                title: '查看拟境湮灭战',
                desc: '查看拟境湮灭战信息',
                needCK: true,
                needSK: false,
                commands: ['拟境湮灭战', '拟境', '湮灭', '湮灭战'],
            },
            {
                title: '查看上期拟境湮灭战',
                desc: '查看上期拟境湮灭战信息',
                needCK: true,
                needSK: false,
                commands: ['上期拟境湮灭战', '上期拟境', '上期湮灭', '上期湮灭战'],
            },
            {
                title: '查看临界推演数据',
                desc: '查看临界推演战斗数据',
                needCK: true,
                needSK: false,
                commands: ['临界推演', '临界', '推演'],
            },
            {
                title: '查看上期临界推演数据',
                desc: '查看上期临界推演战斗数据',
                needCK: true,
                needSK: false,
                commands: ['上期临界推演', '上期临界', '上期推演'],
            },
            {
                title: '查看启幕编演数据',
                desc: '查看启幕编演第四幕最佳总得分、排名与各幕挑战详情',
                needCK: true,
                needSK: false,
                commands: ['启幕编演', '启幕', '编演'],
            },
            {
                title: '查看上期启幕编演数据',
                desc: '查看上期启幕编演战斗数据',
                needCK: true,
                needSK: false,
                commands: ['上期启幕编演', '上期启幕', '上期编演'],
            },
            {
                title: '查看拟真鏖战试炼数据',
                desc: '查看拟真鏖战试炼战斗数据',
                needCK: true,
                needSK: false,
                commands: ['拟真鏖战试炼', '爬塔', '鏖战'],
            },
            {
                title: '查看零号空洞：枯萎苗圃数据',
                desc: '查看零号空洞：枯萎苗圃的执照等级、任务进度等数据',
                needCK: true,
                needSK: false,
                commands: ['枯萎苗圃', '苗圃'],
            },
            {
                title: '查看零号空洞：迷失之地数据',
                desc: '查看零号空洞：迷失之地的执照等级、任务进度等数据',
                needCK: true,
                needSK: false,
                commands: ['迷失之地', '迷失'],
            },
            {
                title: '查看迷宫诡域数据',
                desc: '查看迷宫诡域的赛季等级、周常委托、珍品图鉴等数据',
                needCK: true,
                needSK: false,
                commands: ['迷宫诡域', '迷宫'],
            },
            {
                title: '查看迷宫诡域战绩/详情',
                desc: '查看迷宫诡域的高危模式地图与详细探索记录',
                needCK: true,
                needSK: false,
                commands: ['迷宫战绩', '迷宫详情'],
            },
        ],
    },
    {
        title: '排名查询',
        icon: 'Fire',
        items: [
            {
                title: '查看式舆防卫战排名',
                desc: '查看式舆防卫战(深渊)群排名',
                needCK: false,
                needSK: false,
                commands: ['式舆防卫战排名', '深渊排名', '防卫战排名'],
            },
            {
                title: '查看危局强袭战排名',
                desc: '查看危局强袭战群排名',
                needCK: false,
                needSK: false,
                commands: ['危局强袭战排名', '危局排名', '强袭战排名'],
            },
            {
                title: '查看危局绝境排名',
                desc: '查看危局强袭战绝境群排名',
                needCK: false,
                needSK: false,
                commands: ['绝境排名', '危局绝境排名', '危局强袭战绝境排名', '绝境危局排名'],
            },
            {
                title: '查看拟境湮灭战排名',
                desc: '查看拟境湮灭战群排名',
                needCK: false,
                needSK: false,
                commands: ['拟境湮灭战排名', '拟境排名', '湮灭战排名'],
            },
            {
                title: '查看临界推演排名',
                desc: '查看临界推演战斗群排名',
                needCK: false,
                needSK: false,
                commands: ['临界推演排名', '临界排名', '推演排名'],
            },
            {
                title: '查看拟真鏖战试炼排名',
                desc: '查看拟真鏖战试炼战斗群排名',
                needCK: false,
                needSK: false,
                commands: ['拟真鏖战试炼排名', '爬塔S1排名'],
            },
            {
                title: '查看鏖战试炼末路排名',
                desc: '查看鏖战试炼末路战斗群排名',
                needCK: false,
                needSK: false,
                commands: ['鏖战试炼末路排名', '爬塔S2排名'],
            },
            {
                title: '查看鏖战试炼荣耀排名',
                desc: '查看鏖战试炼荣耀战斗群排名',
                needCK: false,
                needSK: false,
                commands: ['鏖战试炼荣耀排名', '爬塔S3排名'],
            },
            {
                title: '查看鏖战试炼狂澜排名',
                desc: '查看鏖战试炼狂澜战斗群排名',
                needCK: false,
                needSK: false,
                commands: ['鏖战试炼狂澜排名', '爬塔S4排名'],
            },
            {
                title: '显示/隐藏深渊排名',
                desc: '显示/隐藏自己的深渊群排名',
                needCK: false,
                needSK: false,
                commands: ['显示深渊排名', '隐藏深渊排名'],
            },
        ]
    },
    {
        title: '卡池记录',
        icon: 'Frost',
        items: [
            {
                title: '复刻记录',
                desc: '查看角色/音擎复刻记录',
                needCK: false,
                needSK: false,
                commands: [
                    '五星角色复刻记录',
                    '四星音擎复刻记录',
                    '艾莲复刻记录',
                ],
            },
            {
                title: '当前卡池',
                desc: '查看当前版本卡池信息',
                needCK: false,
                needSK: false,
                commands: [
                    '卡池',
                    '本期卡池',
                    '当前卡池',
                ],
            },
            {
                title: '历史版本卡池',
                desc: '查看指定/全部版本卡池信息',
                needCK: false,
                needSK: false,
                commands: [
                    '2.5卡池',
                    '1.0上半卡池',
                    '卡池记录',
                    '卡池历史',
                ],
            },
        ]
    },
    {
        title: '挑战提醒',
        icon: 'HonedEdge',
        items: [
            {
                title: '开关挑战提醒',
                desc: '开启或关闭式舆防卫战/危局强袭战未完成提醒功能',
                needCK: true,
                needSK: false,
                commands: ['开启挑战提醒', '关闭挑战提醒'],
            },
            {
                title: '开关全局挑战提醒',
                desc: '开启或关闭全局式舆防卫战/危局强袭战未完成提醒功能',
                needCK: true,
                needSK: false,
                commands: ['开启全局挑战提醒', '关闭全局挑战提醒'],
            },
            {
                title: '设置全局提醒时间',
                desc: '设置全局提醒时间，所有未单独设置个人提醒时间的用户将使用此时间。格式同上，仅限主人可用。',
                needCK: true,
                needSK: false,
                commands: ['设置全局提醒时间+时间'],
            },
            {
                title: '设置全局提醒阈值',
                desc: '设置全局默认防卫战检查层数阈值(0~6)，或全局默认危局强袭战星星阈值(0~9)，0为不提醒',
                needCK: true,
                needSK: false,
                commands: ['设置全局式舆阈值+数字', '设置全局危局阈值+数字'],
            },
            {
                title: '设置提醒阈值',
                desc: '设置防卫战检查层数阈值(0~6)，或危局强袭战星星阈值(0~9)，0为不提醒。例如：设置危局阈值6',
                needCK: true,
                needSK: false,
                commands: ['设置防卫战阈值+数字', '设置危局阈值+数字'],
            },
            {
                title: '设置个人提醒时间',
                desc: '设置每日或每周的个人提醒时间，格式如“每日20时”或“每周六20时10分”，分钟需为整十数，可不加分钟。',
                needCK: true,
                needSK: false,
                commands: ['设置个人提醒时间+时间'],
            },
            {
                title: '查看提醒状态',
                desc: '查看个人提醒时间、提醒开关状态和提醒阈值，或全局提醒时间',
                needCK: true,
                needSK: false,
                commands: ['个人提醒状态', '个人提醒时间', '全局提醒时间']
            },
            {
                title: '重置个人提醒时间',
                desc: '重置已设置的个人提醒时间为全局默认时间',
                needCK: true,
                needSK: false,
                commands: ['重置个人提醒时间'],
            },
            {
                title: '查询挑战状态',
                desc: '主动查询当前式舆防卫战/危局强袭战完成情况',
                needCK: true,
                needSK: false,
                commands: ['查询挑战状态'],
            },
        ],
    },
    {
        title: '角色攻略',
        icon: 'Ice',
        items: [
            {
                title: '查看角色攻略',
                desc: '查看角色攻略，后面可以加0~7查看不同来源的攻略，其中0或者all为攻略合集',
                needCK: false,
                needSK: false,
                commands: ['角色名+攻略[+0~7]'],
            },
            {
                title: '更新角色攻略',
                desc: '当需要更新某个角色的攻略，或者某个角色攻略出现错误对不上时，可以使用此命令更新攻略',
                needCK: false,
                needSK: false,
                commands: ['更新+角色名+攻略[+0~7]'],
            },
            {
                title: '角色天赋图鉴',
                desc: '查看角色天赋，默认满级，自定义等级以空格或英文句号点分隔，顺序为：普攻、闪避、支援技、特殊技、连携技、核心技。如：%猫又天赋6.12.11.10.9.6',
                needCK: false,
                needSK: false,
                commands: ['角色名+天赋[+等级]', '角色名+技能[+等级]'],
            },
            {
                title: '角色意象影画图鉴',
                desc: '查看角色命座图鉴',
                needCK: false,
                needSK: false,
                commands: ['角色名+命座', '角色名+意象', '角色名+影画'],
            },
        ],
    },
    {
        title: '其他',
        icon: 'Fire',
        items: [
            {
                title: '兑换码',
                desc: '获取前瞻兑换码',
                needCK: false,
                needSK: false,
                commands: ['code', '兑换码'],
            },
            {
                title: '绑定设备',
                desc: '用于尝试解决10041报错等问题（无法100%解决），需要发送设备信息，具体方法请发送%绑定设备帮助查看',
                needCK: true,
                needSK: false,
                commands: ['绑定设备'],
            },
            {
                title: '绑定设备帮助',
                desc: '查看如何绑定设备',
                needCK: false,
                needSK: false,
                commands: ['绑定设备帮助'],
            },
            {
                title: '解绑设备',
                desc: '解除绑定设备',
                needCK: false,
                needSK: false,
                commands: ['解绑设备'],
            },
            {
                title: '更新日志',
                desc: '查看插件的Commit日志',
                needCK: false,
                needSK: false,
                commands: ['[插件]更新日志'],
            },
            {
                title: '版本',
                desc: '查看插件版本日志',
                needCK: false,
                needSK: false,
                commands: ['[插件]版本'],
            },
            {
                title: '检查更新',
                desc: '检查插件是否更新',
                needCK: false,
                needSK: false,
                commands: ['[插件]检查更新'],
            },
        ],
    },
];
export class Help extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Help',
            dsc: 'zzzhelp',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'help', 70),
            rule: [
                {
                    reg: `${rulePrefix}(帮助|help)$`,
                    fnc: 'help'
                }
            ]
        });
    }
    async help() {
        if (this.e?.isMaster) {
            const _helpData = [
                ...helpData,
                {
                    title: '管理功能',
                    icon: 'AuricInk',
                    items: [
                        {
                            title: '更新',
                            desc: '更新绝区零插件',
                            needCK: false,
                            needSK: false,
                            commands: ['[插件][强制]更新'],
                        },
                        {
                            title: '下载资源',
                            desc: '提前下载插件所需资源，查询时无需再次下载',
                            needCK: false,
                            needSK: false,
                            commands: ['下载全部/所有资源'],
                        },
                        {
                            title: '删除资源（需注意）',
                            desc: '删除已经下载的资源，查询时需要再次下载（用于删除错误下载缓存）。',
                            needCK: false,
                            needSK: false,
                            commands: ['删除全部/所有资源'],
                        },
                        {
                            title: '设置默认攻略',
                            desc: '设置查询的默认攻略来源，数字0~7对应不同的攻略来源，其中0或者all为攻略合集',
                            needCK: false,
                            needSK: false,
                            commands: ['设置默认攻略+0~7'],
                        },
                        {
                            title: '设置所有攻略显示个数',
                            desc: '当查询攻略为0或者all时，设置发送的攻略个数，最大为7',
                            needCK: false,
                            needSK: false,
                            commands: ['设置所有攻略显示个数+1~7'],
                        },
                        {
                            title: '设置渲染精度',
                            desc: '设置插件的渲染精度，可选值50~200，建议100',
                            needCK: false,
                            needSK: false,
                            commands: ['设置渲染精度+50~200'],
                        },
                        {
                            title: '设置撤回时间',
                            desc: '设置提示类消息的自动撤回时间，单位为秒，取值范围为0~120，0为不撤回',
                            needCK: false,
                            needSK: false,
                            commands: ['设置撤回时间+0~120'],
                        },
                        {
                            title: '刷新抽卡间隔',
                            desc: '设置刷新抽卡记录的冷却时间，单位为秒，取值范围为0～1000',
                            needCK: false,
                            needSK: false,
                            commands: ['刷新抽卡间隔+0~1000'],
                        },
                        {
                            title: '刷新面板间隔',
                            desc: '设置刷新面板的冷却时间，单位为秒，取值范围为0～1000',
                            needCK: false,
                            needSK: false,
                            commands: ['刷新面板间隔+0~1000'],
                        },
                        {
                            title: '开启/关闭面板按钮',
                            desc: '开启/关闭 QQBot 面板操作按钮（默认关闭，仅 TRSS + QQBot 环境生效）',
                            needCK: false,
                            needSK: false,
                            commands: ['开启/关闭面板按钮', '开启/关闭QQBot面板按钮'],
                        },
                        {
                            title: '添加角色别名',
                            desc: '添加角色别名，方便查询角色信息',
                            needCK: false,
                            needSK: false,
                            commands: ['添加+角色名+别名+角色别名'],
                        },
                        {
                            title: '删除角色别名',
                            desc: '删除角色别名',
                            needCK: false,
                            needSK: false,
                            commands: ['删除别名+角色别名'],
                        },
                        {
                            title: '查看角色别名',
                            desc: '查看某个角色当前可用的全部别名',
                            needCK: false,
                            needSK: false,
                            commands: ['角色名+别名'],
                        },
                        {
                            title: '上传角色面板图',
                            desc: '上传自定义角色面板图，可以随消息附带图片，可以通过引用消息中的图片上传',
                            needCK: false,
                            needSK: false,
                            commands: [
                                '上传+角色名+面板图',
                                '上传+角色名+角色图',
                                '添加+角色名+面板图',
                                '添加+角色名+角色图',
                            ],
                        },
                        {
                            title: '删除角色面板图',
                            desc: '删除自定义角色面板图，在添加或者删除角色图后，会导致角色图的ID发生变化，此时需要重新获取图片列表来查看ID，否则可能会删除错误的图片',
                            needCK: false,
                            needSK: false,
                            commands: ['删除+角色名+面板图', '删除+角色名+角色图'],
                        },
                        {
                            title: '设置默认设备',
                            desc: '设置默认设备信息，当用户没有绑定设备时，会使用默认设备信息',
                            needCK: false,
                            needSK: false,
                            commands: ['设置默认设备'],
                        },
                        {
                            title: '开启/关闭更新推送',
                            desc: '开启/关闭更新推送，更新仅推送给第一个主人',
                            needCK: false,
                            needSK: false,
                            commands: ['开启/关闭更新推送'],
                        },
                        {
                            title: '设置检查自动更新时间',
                            desc: '设置检查自动更新时间，cron表达式，如0 0/10 * * * ?',
                            needCK: false,
                            needSK: false,
                            commands: ['设置检查更新时间+cron表达式'],
                        },
                        {
                            title: '设置检查自动更新时间',
                            desc: '设置检查自动更新时间，cron表达式，如0 0/10 * * * ?',
                            needCK: false,
                            needSK: false,
                            commands: ['设置检查更新时间+cron表达式'],
                        },
                        {
                            title: '开启/关闭深渊群排名',
                            desc: '开启/关闭深渊群排名',
                            needCK: false,
                            needSK: false,
                            commands: ['开启深渊群排名', '关闭深渊群排名'],
                        },
                        {
                            title: '重置深渊排名',
                            desc: '重置深渊排名数据',
                            needCK: false,
                            needSK: false,
                            commands: ['重置深渊排名'],
                        }
                    ],
                },
            ];
            return await this.render('help/index.html', {
                helpData: _helpData
            });
        }
        await this.render('help/index.html', {
            helpData
        });
    }
}
//# sourceMappingURL=help.js.map