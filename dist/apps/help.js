import { rulePrefix } from '../lib/common.js';
import { getHelpPage, helpPattern, helpImages as images } from '../lib/help.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
export class Help extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Help',
            dsc: 'zzzhelp',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'help', 70),
            rule: [{ reg: rulePrefix + helpPattern, fnc: 'help' }]
        });
    }
    async help() {
        const page = getHelpPage(this.parseMsgPrefix(), Boolean(this.e.isMaster));
        if (typeof page === 'string')
            return this.reply(page);
        const { scale = 120, quality = 90 } = settings.getConfig('config')?.render ?? {};
        const { saveId } = page;
        let cached = images.get(saveId);
        if (!cached || cached.scale !== scale || cached.quality !== quality || cached.expires <= Date.now()) {
            cached = {
                scale,
                quality,
                expires: Date.now() + 10 * 60 * 1000,
                image: this.render('help/index.html', page, {
                    scale: ZZZPlugin.widePageScale, waitUntil: 'load', retType: 'base64'
                })
            };
            images.set(saveId, cached);
        }
        let image = false;
        try {
            image = await cached.image;
        }
        finally {
            if (!image && images.get(saveId) === cached)
                images.delete(saveId);
        }
        if (!image)
            return false;
        return this.reply({ ...image });
    }
}
//# sourceMappingURL=help.js.map