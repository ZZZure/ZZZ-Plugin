import guides from './guides.js';
const sections = [
    {
        id: 1, title: '角色面板', aliases: ['面板'], icon: 'Frost',
        tip: '把「雅」换成角色名或别名。首次使用先更新面板。',
        items: [
            { command: '更新面板', label: '同步角色', description: '更新全部角色，未绑定时读取展柜', hint: '也可用 %刷新面板' },
            { command: '雅面板', label: '属性评分', description: '查看角色属性、驱动盘评分和伤害' },
            { command: '雅面板对比', description: '与上次保存的面板比较，也可 @群友 或指定历史编号' },
            { command: '雅历史面板', description: '查看已保存的面板和编号', hint: '%雅历史面板详情2　%雅成长记录' },
            { command: '雅面板对比最高分', description: '与盘分最高的历史面板比较', hint: '也可用 %雅面板对比最高伤害' },
            { command: '锁定雅历史面板1', description: '锁定或解锁指定历史，锁定后不会自动淘汰', hint: '%删除雅历史面板 可清理未锁定记录' },
            { command: '雅伤害', label: '伤害详情', description: '查看技能伤害和词条收益', hint: '%雅伤害2 查看第 2 项伤害' },
            { command: '面板', description: '列出已保存的角色面板', hint: '也可用 %面板列表' },
            { command: '更新雅面板', description: '只更新指定角色，需绑定米游社', hint: '%更新雅、妮可面板 也可用空格或逗号分隔' },
            { command: '更新展柜面板', description: '通过 Enka 更新展柜，无需绑定', hint: '也可用 %刷新展柜面板' },
            { command: '练度', description: '统计角色练度，也可用 %练度统计' },
            { command: '查看雅面板图', description: '浏览自定义图片，末尾加页码翻页', hint: '%查看雅面板图2 或 %查看雅角色图2' },
            { command: '原图', description: '回复角色面板消息获取原图' }
        ]
    },
    {
        id: 2, title: '日常查询', aliases: ['日常'], icon: 'Electric',
        tip: '个人数据需绑定账号。月报可查菲林、邦布券和母带收入。',
        items: [
            { command: '体力', label: '实时便笺', description: '查看电量回满时间、会员领取与任务进度', hint: '%便笺  %便签  %每日  %note' },
            { command: '卡片', label: '角色邦布', description: '查看个人信息、角色和邦布列表', hint: '%卡片列表  %角色  %个人信息  %card' },
            { command: '月报', label: '菲林收入', description: '查看本月收入，可替换为下列指令', hint: '%菲林  %邦布券  %收入  %monthly' },
            { command: '月报上月', description: '近三个月可查，更早月份读取本地记录', hint: '%菲林9月  %收入26-12  %月报26年12月' },
            { command: '月报统计', description: '合并可查月份与已保存的历史数据', hint: '也可用 %菲林统计 或 %邦布券统计' },
            { command: '探索', description: '查看各区域的收集进度', hint: '%区域收集  %收集  %探索度' }
        ]
    },
    {
        id: 3, title: '抽卡与卡池', aliases: ['卡池', '调频'], icon: 'Ether',
        tip: '绑定账号后可直接刷新记录。抽卡链接请勿公开分享。',
        items: [
            { command: '更新抽卡记录', label: '同步记录', description: '国服优先同步历年 S 级记录与垫抽', hint: '绑定 Cookie 后可用，国际服沿用原接口' },
            { command: '抽卡记录', label: '出货统计', description: '查看各池垫抽和最近的 S 级记录', hint: '也可用 %抽卡统计' },
            { command: '抽卡分析', description: '按月查看抽数、出 S 和 UP，统计保底与出 S 抽数分布' },
            { command: '抽卡分析26-12', description: '按年月统计，也可用 %抽卡分析2026' },
            { command: '抽卡年度报告', description: '默认回顾上一年，指定年份可用 %抽卡年度报告2026' },
            { command: '雅抽卡记录', description: '按代理人查询历次获得记录', hint: '%3.4抽卡记录 查看国服限定池档期内抽卡' },
            { command: '抽卡数据状态', description: '查看各池已知日期、逐抽覆盖情况、最近同步时间' },
            { command: '角色抽卡记录', description: '按分类查看每次出 S 的抽数与日期', hint: '%音擎抽卡记录  %常驻抽卡记录  %邦布抽卡记录' },
            { command: '全部抽卡记录', description: '一张图查看所有卡池统计和完整 S 级记录' },
            { command: '卡池', label: '当期调频', description: '查看当期角色、音擎和已公布预告', hint: '发送 %下期卡池 仅查看尚未开放的频段' },
            { command: '2.5卡池', description: '按版本或上下半期查卡池', hint: '%1.0上半卡池 或 %2.5下半卡池' },
            { command: '卡池记录', description: '浏览历期卡池', hint: '%卡池历史  %卡池统计' },
            { command: '艾莲复刻记录', description: '按角色、音擎或星级查看复刻记录', hint: '%五星角色复刻记录  %四星音擎复刻记录' },
            { command: '抽卡帮助', description: '查看抽卡记录导入和刷新步骤' },
            { command: '抽卡链接', description: '私聊发送，按提示导入已有链接' },
            { command: '获取抽卡链接', description: '仅限私聊，国服需 Stoken 和逍遥插件', hint: '国际服需 HoYoLAB 的 CookieToken' }
        ]
    },
    {
        id: 4, title: '挑战战绩', aliases: ['战绩', '挑战'], icon: 'Fire',
        tip: '需绑定账号。五项挑战及综合战绩可加「上期」或「往期」查上期战绩。',
        items: [
            { command: '战绩', label: '综合战绩', description: '查看五项挑战成绩，支持 %上期战绩' },
            { command: '深渊', label: '式舆防卫战', description: '式舆防卫战，也可用 %式舆 或 %防卫战', hint: '%上期深渊  %上期式舆防卫战' },
            { command: '危局', label: '危局强袭战', description: '危局强袭战，也可用 %强袭 或 %强袭战', hint: '%上期危局  %上期危局强袭战' },
            { command: '拟境', description: '拟境湮灭战，也可用 %湮灭 或 %湮灭战', hint: '%上期拟境  %上期拟境湮灭战' },
            { command: '临界', description: '临界推演，也可用 %推演', hint: '%上期临界  %上期临界推演' },
            { command: '启幕', description: '启幕编演，也可用 %编演', hint: '%上期启幕  %上期启幕编演' },
            { command: '爬塔', description: '拟真鏖战试炼，也可用 %鏖战' },
            { command: '枯萎之都', description: '查看零号空洞的收集进度与通关阵容', hint: '%枯萎苗圃  %枯萎  %苗圃' },
            { command: '迷失之地', description: '零号空洞的迷失之地，也可用 %迷失' },
            { command: '迷宫', description: '迷宫诡域概览，也可用 %诡域' },
            { command: '迷宫战绩', description: '查询详细战绩，也可用 %迷宫详情' }
        ]
    },
    {
        id: 5, title: '群内排名', aliases: ['排名', '群排名'], icon: 'AuricInk',
        tip: '本人在本群更新面板参与角色榜，查询当期单项战绩参与对应活动榜。',
        items: [
            { command: '我的排名', description: '汇总自己在本群的角色榜和活动榜名次' },
            { command: '雅排名', label: '角色榜', description: '按主伤害排名，无伤害计算时按驱动盘总分', hint: '发送 %星见雅排名2 查看第 2 页' },
            { command: '深渊排名', label: '式舆榜', description: '式舆防卫战排名，也可用 %防卫战排名' },
            { command: '危局排名', label: '强袭榜', description: '危局强袭战排名，也可用 %强袭战排名' },
            { command: '绝境排名', description: '危局绝境排名，也可用 %危局绝境排名' },
            { command: '拟境排名', description: '拟境湮灭战排名，也可用 %湮灭战排名' },
            { command: '临界排名', description: '临界推演排名，也可用 %推演排名' },
            { command: '启幕排名', description: '按第四幕总分排名，同分先达成者优先' },
            { command: '爬塔排名', description: '查看爬塔赛季，可直接指定 S1 到 S4', hint: '%爬塔S1排名  %爬塔S2排名（末路）' },
            { command: '爬塔S3排名', description: '鏖战试炼荣耀，狂澜用 %爬塔S4排名' },
            { command: '显示深渊排名', description: '恢复本人参榜，发送 %深渊 更新成绩', hint: '可将「深渊」换成「危局」「拟境」「临界」「启幕」' },
            { command: '隐藏角色排名', description: '隐藏当前 UID 的本群角色榜，发送 %显示角色排名 恢复' },
            { command: '隐藏深渊排名', description: '隐藏自己在对应活动榜上的成绩' }
        ]
    },
    {
        id: 6, title: '角色攻略', aliases: ['图鉴'], icon: 'Ice',
        tip: '角色名支持别名。攻略末尾加数字可切换来源。',
        items: [
            { command: '雅攻略', label: '养成攻略', description: '查询默认来源的攻略', hint: '%雅攻略2 指定来源，范围 1 至 ' + guides.guideMaxNum },
            { command: '雅天赋', label: '技能倍率', description: '查看满级天赋，也可用 %雅技能' },
            { command: '雅影画', label: '意象影画', description: '查看各阶影画效果', hint: '%雅命座  %雅意象  %雅意象影画' },
            { command: '雅影画图', description: '单独发送该角色的满影原图' },
            { command: '雅攻略0', description: '查看攻略合集，也可用 %雅攻略all' },
            { command: '攻略帮助', description: '查看各攻略来源及编号' },
            { command: '更新雅攻略', description: '重新获取攻略，适用于内容过期或有误' },
            { command: '雅天赋6.12.11.10.9.6', description: '指定技能等级，用英文句点或空格分隔', hint: '依次为普攻、闪避、支援、特殊、连携、核心' },
            { command: '星见雅别名', description: '查询角色可用的全部别名' }
        ]
    },
    {
        id: 7, title: '挑战提醒', aliases: ['提醒'], icon: 'Physical',
        tip: '需绑定账号。式舆与危局可分开设置，阈值填 0 关闭该项提醒。',
        items: [
            { command: '开启挑战提醒', label: '订阅提醒', description: '提醒未完成的式舆防卫战和危局强袭战', hint: '发送 %关闭挑战提醒 取消' },
            { command: '个人提醒状态', label: '查看设置', description: '查看开关、提醒时间和阈值', hint: '也可用 %个人提醒时间' },
            { command: '查询挑战状态', label: '检查进度', description: '立即检查挑战完成情况' },
            { command: '设置式舆阈值5', description: '按 S 评价层数提醒，范围 0 至 6', hint: '设为 6 时还会检查第 5 层是否达到 S+' },
            { command: '设置危局阈值6', description: '按危局星数提醒，范围 0 至 9' },
            { command: '设置个人提醒时间每日20时', description: '可设为每日或每周，分钟填整十数或省略', hint: '%设置个人提醒时间每周六20时10分' },
            { command: '全局提醒时间', description: '查看默认提醒时间' },
            { command: '重置个人提醒时间', description: '恢复使用全局默认时间' }
        ]
    },
    {
        id: 8, title: '实用工具', aliases: ['工具', '其他'], icon: 'HonedEdge',
        tip: '遇到 10041 报错可查看设备绑定帮助，设备信息请私聊发送。',
        items: [
            { command: '日历', label: '活动日程', description: '活动按剩余时间排序，顶部展示最近截止的三项' },
            { command: '兑换码', label: '前瞻福利', description: '查询前瞻兑换码，也可用 %code' },
            { command: '版本', label: '更新内容', description: '查看新版变化，按编号或分类名查询详情', hint: '%版本1  %版本角色排名  %插件版本' },
            { command: '历史版本', description: '查看历次发布的版本号与更新条数', hint: '发送 %版本2.5.3 查看指定版本' },
            { command: '更新日志', description: '查看插件的提交记录', hint: '%更新日志2 翻页，也可用 %插件更新日志' },
            { command: '检查更新', description: '查看远端新增的提交', hint: '发送 %检查更新2 查看第 2 页' },
            { command: '绑定设备帮助', description: '查看设备绑定方法和注意事项' },
            { command: '绑定设备', description: '绑定账号后，按提示发送设备信息' },
            { command: '解绑设备', description: '解除当前账号的设备绑定' }
        ]
    },
    {
        id: 9, title: '插件设置', aliases: ['设置'], icon: 'Electric', masterOnly: true,
        tip: '仅主人可用。数字是示例值，发送前请按需调整。',
        items: [
            { command: '插件状态', description: '查看运行环境、数据存储、缓存及服务状态' },
            { command: '插件设置', description: '查看当前配置、排名管理、缓存清理与恢复默认设置入口', hint: '也可发送 %设置' },
            { command: '插件更新', description: '更新插件，强制更新用 %强制更新' },
            { command: '开启更新推送', description: '仅推送给第一主人', hint: '发送 %关闭更新推送 停止推送' },
            { command: '设置检查更新时间0 0/10 * * * ?', description: '使用 cron 表达式设置检查频率，示例为每 10 分钟一次' },
            { command: '下载全部资源', description: '预先下载所需资源，减少首次查询等待' },
            { command: '删除全部资源', description: '清空资源缓存，下次查询将重新下载' },
            { command: '设置渲染精度120', description: '范围 50 至 200，默认 120' },
            { command: '设置撤回时间10', description: '提示消息保留 0 至 120 秒，0 不撤回' },
            { command: '刷新抽卡间隔300', description: '同一 UID 更新和链接导入共用冷却，范围 0 至 1000 秒，0 不限制' },
            { command: '开启抽卡明细补充', description: '同步国服逐抽明细，默认开启', hint: '关闭用 %关闭抽卡明细补充' },
            { command: '刷新面板间隔300', description: '面板刷新冷却，范围 0 至 1000 秒' },
            { command: '刷新角色间隔500', description: '逐个更新角色的间隔，100 至 10000 毫秒' },
            { command: '开启面板按钮', description: '仅 TRSS + QQBot 生效，默认关闭', hint: '发送 %关闭面板按钮 关闭' },
            { command: '设置默认设备', description: '为未绑定设备的用户设置默认设备' }
        ]
    },
    {
        id: 10, title: '功能管理', aliases: ['管理'], icon: 'Fire', masterOnly: true,
        tip: '仅主人可用。总开关关闭时，所有群的角色榜和活动榜均停用。',
        items: [
            { command: '关闭全局排名', description: '用 %开启全局排名 恢复原有群设置' },
            { command: '关闭角色排名', description: '仅本群生效，%开启角色排名 恢复' },
            { command: '设置角色排名每页20条', description: '所有群共用，范围 1 至 30 条，默认 15 条' },
            { command: '关闭群活动排名', description: '所有活动榜仅限白名单群', hint: '%开启群活动排名 改为仅排除黑名单群' },
            { command: '重置深渊排名', description: '清空指定活动榜，也可重置角色排名、全部排名', hint: '%重置启幕排名  %重置全部排名' },
            { command: '开启全局挑战提醒', description: '全局开关，关闭用 %关闭全局挑战提醒' },
            { command: '设置全局提醒时间每日20时', description: '未单独设置个人时间时使用，也可改为每周六20时10分' },
            { command: '设置全局式舆阈值5', description: '式舆默认阈值为 0 至 6，0 不提醒' },
            { command: '设置全局危局阈值6', description: '危局默认阈值为 0 至 9，0 不提醒' },
            { command: '设置默认攻略1', description: '来源编号 1 至 ' + guides.guideMaxNum + '，0 或 all 为合集' },
            { command: '设置所有攻略显示个数5', description: '合集展示数量，范围 1 至 ' + guides.guideMaxNum },
            { command: '添加星见雅别名小雅', description: '为角色增加别名，查询用 %星见雅别名', hint: '移除别名用 %删除别名小雅' },
            { command: '上传雅面板图', description: '附图或回复图片，也可用 %添加雅角色图' },
            { command: '删除雅面板图1', description: '按图片编号删除，多张用逗号分隔', hint: '增删后编号会变，请先用 %查看雅面板图 核对' }
        ]
    }
];
const topics = new Map();
for (const section of sections) {
    for (const name of [section.title, ...(section.aliases ?? [])]) {
        topics.set(name + '帮助', section.id);
    }
}
export const helpPattern = '(?:(?:帮助|help)\\s*\\d{0,2}|' + [...topics.keys()].join('|') + ')$';
export function getHelpPage(message, isMaster) {
    const id = topics.get(message) ?? Number(message.replace(/^(?:帮助|help)/i, ''));
    const visible = sections.filter(section => !section.masterOnly || isMaster);
    if (id === 0) {
        return {
            saveId: isMaster ? 'owner' : 'directory',
            categories: visible.filter(section => !section.masterOnly).map(({ id, title, icon, items }) => ({
                id, title, icon, items: items.filter(item => item.label)
            })),
            management: visible.filter(section => section.masterOnly).map(({ id, title }) => ({ id, title }))
        };
    }
    const section = visible.find(section => section.id === id);
    if (!section)
        return '请选择 %帮助1 至 %帮助' + visible.length + '，发送 %帮助 查看目录。';
    return { saveId: 'section-' + section.id, section };
}
export const helpImages = new Map();
export function clearHelpCache() {
    helpImages.clear();
}
//# sourceMappingURL=help.js.map