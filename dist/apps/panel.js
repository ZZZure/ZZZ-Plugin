import { rosterAssets } from '../lib/rosterAssets.js';
import { mergePanel, getPanelList, refreshPanel as refreshPanelFunction, getPanelOrigin, updatePanelData, formatPanelData, getPanelListOrigin, resolvePanelChar, splitPanelCharNames, } from '../lib/avatar.js';
import { parsePlayerInfo, refreshPanelFromEnka } from '../model/Enka/enkaApi.js';
import { rulePrefix } from '../lib/common.js';
import { refreshHighlights, getRegisteredGameAvatar, registerPanelRank } from '../lib/panelRank.js';
import { ZZZPlugin } from '../lib/plugin.js';
import { PanelButtons, appendPanelButtons } from '../lib/panelButtons.js';
import settings from '../lib/settings.js';
import { getCk } from '../lib/common.js';
import _ from 'lodash';
const rosterRender = { scale: ZZZPlugin.widePageScale };
export class Panel extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Panel',
            dsc: 'zzzpanel',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'panel', 70),
            rule: [
                {
                    reg: `${rulePrefix}(?!.*历史面板$)(.*)面板(展柜)?(刷新|更新|列表)?$`,
                    fnc: 'handleRule'
                },
                {
                    reg: `${rulePrefix}练度(统计)?$`,
                    fnc: 'proficiency'
                },
                {
                    reg: `${rulePrefix}原图$`,
                    fnc: 'getCharOriImage'
                }
            ],
            handler: [
                { key: 'zzz.tool.panel', fn: 'getCharPanelTool' },
                { key: 'zzz.tool.panelList', fn: 'getCharPanelListTool' }
            ]
        });
    }
    async handleRule() {
        if (!this.e.msg)
            return;
        const msg = this.e.msg;
        const fullUpdateReg = new RegExp(`${rulePrefix}(?:(?:刷新|更新)(?:展柜)?面板|(?:展柜)?面板(?:刷新|更新))$`);
        if (fullUpdateReg.test(msg)) {
            return await this.refreshPanel();
        }
        const charUpdateReg = new RegExp(`${rulePrefix}(?:刷新|更新)(.+)面板$`);
        const charUpdateMatch = msg.match(charUpdateReg);
        if (charUpdateMatch) {
            if (msg.includes('展柜')) {
                return this.reply('展柜更新不支持指定角色，请使用%更新展柜面板');
            }
            const names = splitPanelCharNames(charUpdateMatch[4] || '');
            if (!names.length)
                return false;
            return await this.refreshPanel(names);
        }
        const listReg = new RegExp(`${rulePrefix}(?:.*面板列表|面板)$`);
        if (listReg.test(msg))
            return await this.getCharPanelList();
        const queryPanelReg = new RegExp(`${rulePrefix}(.+)面板$`);
        if (queryPanelReg.test(msg))
            return await this.getCharPanel();
        return false;
    }
    async refreshPanel(charNames) {
        const buttons = new PanelButtons(this.e);
        const sender = this.e.user_id;
        const uid = await this.getUID();
        let targets;
        if (charNames?.length) {
            targets = [];
            const missing = [];
            for (const name of charNames) {
                const resolved = resolvePanelChar(name);
                if (!resolved) {
                    missing.push(name);
                    continue;
                }
                if (!targets.some(item => item.id === resolved.id)) {
                    targets.push(resolved);
                }
            }
            if (missing.length) {
                const label = missing.map(name => `【${name}】`).join('');
                return this.reply(`角色${label}不存在，请确保角色名称/别称存在`);
            }
        }
        const lastQueryTime = await redis.get(`ZZZ:PANEL:${uid}:LASTTIME`);
        const panelSettings = settings.getConfig('panel');
        const coldTime = _.get(panelSettings, 'interval', 300);
        if (lastQueryTime && Date.now() - Number(lastQueryTime) < 1000 * coldTime) {
            return this.reply(`${coldTime}秒内只能更新一次，请稍后再试`);
        }
        const hasCk = !!(await getCk(this.queryEvent));
        if (targets?.length && !hasCk) {
            return this.reply('指定角色更新需要绑定Cookie，请先绑定后重试，或使用%更新展柜面板 更新展柜角色');
        }
        let previous;
        try {
            previous = getPanelListOrigin(uid);
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 面板不可读', err);
            return this.reply('原面板文件不可读，已停止更新，请联系机器人主人检查');
        }
        const isEnka = this.e.msg.includes('展柜') || !hasCk;
        const targetLabel = targets?.map(item => item.name).join('、');
        let result = null;
        let profile;
        if (isEnka) {
            const data = await refreshPanelFromEnka(uid)
                .catch(err => err);
            if (data instanceof Error) {
                logger.warn(`Enka服务调用失败：`, data);
                return this.reply(`Enka服务调用失败：${data.message}`);
            }
            if (typeof data === 'object') {
                const { playerInfo, panelList } = data;
                profile = { profileId: data.profileId };
                if (!panelList.length) {
                    return this.reply('面板列表为空，请确保已于游戏中展示角色');
                }
                try {
                    result = await mergePanel(uid, panelList);
                }
                catch (error) {
                    logger.error('展柜面板保存或处理失败', error);
                    return this.reply('展柜面板保存或处理失败，请检查数据目录或稍后再试');
                }
                await this.getPlayerInfo(playerInfo);
            }
            else if (typeof data === 'number') {
                return this.reply(`Enka服务调用失败，状态码：${data}`);
            }
        }
        else {
            const oriReply = this.reply.bind(this);
            let errorMsg = '';
            this.reply = (msg) => {
                errorMsg += '\n' + msg;
                return Promise.resolve(null);
            };
            try {
                const { api, deviceFp } = await this.getAPI();
                profile = { api, deviceFp };
                await oriReply(targets?.length ? `正在更新${targetLabel}面板，请稍候...` : '正在更新面板列表，请稍候...');
                await this.getPlayerInfo();
                result = await refreshPanelFunction(api, deviceFp, targets?.map(item => item.id));
                if (targets?.length && !result) {
                    errorMsg = `未能获取角色${targetLabel}的面板数据，请确认已拥有该角色` + errorMsg;
                }
            }
            catch (err) {
                logger.error('面板列表更新失败：', err);
                errorMsg = (err.message || '') + errorMsg;
            }
            this.reply = oriReply;
            if (errorMsg && !result) {
                return this.reply(`面板列表更新失败，请稍后再试或尝试%更新展柜面板：\n${errorMsg.trim()}`);
            }
        }
        if (!result)
            return false;
        const newChar = result.filter(item => item.isNew);
        if (newChar.length)
            await redis.set(`ZZZ:PANEL:${uid}:LASTTIME`, Date.now());
        let gameAvatar;
        if (sender && String(sender) === String(this.queryUserId) && newChar.length) {
            gameAvatar = await registerPanelRank(this.e, uid, profile).catch(err => {
                logger.warn('[ZZZ-Plugin] 登记角色排名失败', err);
            });
        }
        const finalData = {
            gameAvatar: gameAvatar || newChar[0]?.square_icon,
            highlights: await refreshHighlights(previous, newChar),
            newChar: newChar.length,
            list: result
        };
        await this.renderRoster('panel/refresh.html', finalData, buttons.list([...newChar, ...result.filter(item => !item.isNew)], true));
    }
    async getCharPanelList() {
        const buttons = new PanelButtons(this.e);
        const uid = await this.getUID();
        const result = getPanelList(uid);
        if (!result.length) {
            return this.reply(`UID:${uid}无本地面板数据，请先%更新面板 或 %更新展柜面板`);
        }
        const data = await this.prepareRoster(uid, result);
        await this.renderRoster('panel/list.html', data, buttons.list(result));
    }
    async prepareRoster(uid, list, withWeapons = false) {
        const hasCk = !!(await getCk(this.queryEvent));
        await this.getPlayerInfo(hasCk ? undefined : parsePlayerInfo({ uid }));
        const timer = setTimeout(() => {
            this.reply('查询成功，正在下载图片资源，请稍候。');
        }, 5000);
        try {
            await rosterAssets(list, withWeapons);
        }
        finally {
            clearTimeout(timer);
        }
        const gameAvatar = await getRegisteredGameAvatar(this.e, uid, this.queryUserId);
        return { list, gameAvatar: gameAvatar || list[0]?.square_icon };
    }
    async getCharPanelListTool(uid, origin = false) {
        if (!uid) {
            return false;
        }
        if (origin) {
            const result = getPanelListOrigin(uid);
            return result;
        }
        const result = getPanelList(uid);
        return result;
    }
    async getCharPanel() {
        const buttons = new PanelButtons(this.e);
        const uid = await this.getUID();
        const reg = new RegExp(`${rulePrefix}(.+)面板$`);
        const match = this.e.msg.match(reg);
        if (!match)
            return false;
        const name = match[4];
        const data = getPanelOrigin(uid, name);
        if (data === false) {
            return this.reply(`角色${name}不存在，请确保角色名称/别称存在`);
        }
        else if (data === null) {
            return this.reply(`暂无角色${name}面板数据，请先%更新面板`);
        }
        const handler = this.e.runtime.handler || {};
        if (handler.has('zzz.tool.panel')) {
            const panelButtons = buttons.detail(name);
            await handler.call('zzz.tool.panel', this.e, {
                uid,
                data: data,
                needSave: false,
                ...(panelButtons ? { buttons: panelButtons } : {})
            });
        }
    }
    async getCharPanelTool(e, _data = {}) {
        if (e)
            this.e = e;
        if (e?.reply)
            this.reply = e.reply;
        const { uid = undefined, data = undefined, needSave = true, reply = true, needImg = true, buttons = undefined } = _data;
        if (!uid) {
            return this.reply('UID为空');
        }
        if (!data) {
            return this.reply('数据为空');
        }
        if (needSave) {
            updatePanelData(uid, [data]);
        }
        const timer = setTimeout(() => {
            const msg = '查询成功，正在下载图片资源，请稍候。';
            if (this?.reply && needImg) {
                this.reply(msg);
            }
            else {
                logger.mark(msg);
            }
        }, 5000);
        const parsedData = formatPanelData(data);
        await parsedData.get_detail_assets();
        clearTimeout(timer);
        const finalData = {
            uid,
            charData: parsedData
        };
        const image = needImg ? await this.render('panel/card.html', finalData, {
            retType: 'base64'
        }) : needImg;
        if (reply) {
            const replyButtons = needImg && buttons && new PanelButtons(this.e).enabled ? buttons : undefined;
            const res = await this.reply(appendPanelButtons(image, replyButtons));
            if (res?.message_id && parsedData.role_icon)
                await redis.set(`ZZZ:PANEL:IMAGE:${res.message_id}`, parsedData.role_icon, {
                    EX: 3600 * 3
                });
            return {
                message: res,
                image
            };
        }
        return image;
    }
    async renderRoster(renderPath, data, buttons) {
        if (!buttons)
            return this.render(renderPath, data, rosterRender);
        const image = await this.render(renderPath, data, { ...rosterRender, retType: 'base64' });
        if (!image)
            return false;
        return this.reply(appendPanelButtons(image, buttons));
    }
    async proficiency() {
        const uid = await this.getUID();
        const result = getPanelList(uid);
        if (!result.length) {
            return this.reply('未找到面板数据，请先%更新面板 或 %更新展柜面板');
        }
        const data = await this.prepareRoster(uid, result, true);
        result.sort((a, b) => {
            return b.proficiency_score - a.proficiency_score;
        });
        const WeaponCount = result.filter(item => item?.weapon).length;
        const SWeaponCount = result.filter(item => item?.weapon && item.weapon.rarity === 'S').length;
        const general = {
            total: result.length,
            SCount: result.filter(item => item.rarity === 'S').length,
            SWeaponRate: WeaponCount ? (SWeaponCount / WeaponCount) * 100 : 0,
            SSSCount: result.reduce((acc, item) => {
                if (item.equip) {
                    acc += item.equip.filter(equip => ['SSS', 'ACE', 'MAX'].includes(String(equip.comment))).length;
                }
                return acc;
            }, 0),
            highRank: result.filter(item => item.rank > 4).length
        };
        await this.renderRoster('proficiency/index.html', { ...data, general });
    }
    async getCharOriImage() {
        let source;
        if (this.e.getReply) {
            source = await this.e.getReply();
        }
        else if (this.e.source) {
            if (this.e.group?.getChatHistory) {
                source = (await this.e.group.getChatHistory(this.e.source?.seq, 1)).pop();
            }
            else if (this.e.friend?.getChatHistory) {
                source = (await this.e.friend.getChatHistory(this.e.source?.time + 1, 1)).pop();
            }
        }
        const id = source?.message_id;
        if (!id) {
            return this.reply('未找到消息源，请引用要查看的图片');
        }
        const image = await redis.get(`ZZZ:PANEL:IMAGE:${id}`);
        if (!image) {
            return this.reply('未找到原图');
        }
        await this.reply(segment.image(image));
    }
}
//# sourceMappingURL=panel.js.map