import { calendarPage } from '../lib/calendar.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { officialCalendar } from '../lib/officialCalendar.js';
import { publicIcon } from '../lib/publicImages.js';
async function getPage() {
    const schedule = await officialCalendar();
    if (!schedule)
        return;
    const page = calendarPage(schedule.data, schedule.now);
    await Promise.all(page.rows.map(async (row) => {
        const [images, rarity] = await Promise.all([
            Promise.all(row.images.map(publicIcon)),
            row.rarity ? publicIcon(row.rarity) : undefined
        ]);
        row.images = images.filter(Boolean);
        row.rarity = rarity;
    }));
    return { ...page, stale: schedule.stale };
}
export class Calendar extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Calendar',
            dsc: 'zzzCalendar',
            event: 'message',
            priority: settings.getConfig('priority').calendar ?? 70,
            rule: [{ reg: `${rulePrefix}(cal|日历)$`, fnc: 'calendar' }]
        });
    }
    async calendar() {
        const page = await getPage();
        if (!page)
            return this.reply('暂时无法获取官方活动日历，请稍后再试。');
        if (!page.rows.length)
            return this.reply('当前版本暂无已公布的活动和限时频段。');
        return this.render('calendar/index.html', page, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' });
    }
}
//# sourceMappingURL=calendar.js.map