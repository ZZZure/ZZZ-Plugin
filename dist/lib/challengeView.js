import { modes } from './challenge.js';
import { ZZZPlugin } from './plugin.js';
import { getSquareAvatar, getSquareBangboo } from './download.js';
import { idToName } from './convert/char.js';
import { idToName as buddyName } from './convert/bangboo.js';
import { optionalImage } from './playerAvatar.js';
import { getRegisteredGameAvatar } from './panelRank.js';
import { battleIcon } from './publicImages.js';
import { agentColor } from './agentColor.js';
function leaders(report) {
    const squads = report.stages.flatMap(stage => stage.teams.map(t => t.members.filter(m => !m.pet)));
    const units = [...squads.flatMap(s => s.slice(0, 1)), ...squads.flat()];
    return units.filter((unit, i) => units.findIndex(u => u.id === unit.id) === i).slice(0, 3);
}
async function portrait(member, featured = false) {
    const { id, pet } = member;
    member.name = (id && (pet ? buddyName(id) : idToName(id, false))) || (pet ? '邦布' : '代理人');
    const source = member.icon?.match(/(?:^|\/)role_square_avatar_(\d+)(?:_(\d+))?\.png(?:[?#]|$)/);
    const matched = source && source[1] === String(id);
    const skin = matched && source[2] ? Number(source[2]) : undefined;
    if (id && !pet)
        member.color = agentColor(id, { skin_id: skin });
    const crop = featured && matched && id ? await optionalImage(getSquareAvatar(id, skin)) : null;
    const icon = crop || await battleIcon(member.icon);
    member.icon = icon || (id && await optionalImage(pet ? getSquareBangboo(id) : getSquareAvatar(id))) || '';
    return member.icon;
}
const options = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' };
export async function showBattle(app, report, previous, userRankAllowed) {
    const cover = leaders(report);
    await Promise.all([
        battleIcon(report.ending).then(pic => { report.ending = pic; }),
        ...report.stages.map(async (stage) => {
            await Promise.all([
                battleIcon(stage.art).then(pic => { stage.art = pic; }),
                battleIcon(stage.emblem).then(pic => { stage.emblem = pic; }),
                ...(stage.bonds ?? []).map(async (bond) => { bond.icon = await battleIcon(bond.icon); }),
                ...[...stage.teams, ...(stage.support ?? [])].map(async (team) => {
                    await Promise.all([
                        battleIcon(team.icon).then(pic => { team.icon = pic; }),
                        ...team.members.map(member => portrait(member, cover.includes(member)))
                    ]);
                })
            ]);
        })
    ]);
    const uid = app.e.playerCard?.player.game_uid;
    const gameAvatar = report.avatar || (uid && await getRegisteredGameAvatar(app.e, uid, app.queryUserId));
    return app.render('challenge/index.html', {
        report, ...modes[report.mode], previous, userRankAllowed, gameAvatar,
        cover: cover.map(m => m.icon).filter(Boolean),
        saveId: [report.mode, uid, previous ? 'previous' : 'current'].join('-')
    }, options);
}
export async function showSummary(app, rows, previous) {
    const chosen = new Set();
    const cards = await Promise.all(rows.map(async ({ mode, report, error }) => {
        const unit = report && leaders(report).find(m => m.id && !chosen.has(m.id));
        if (unit?.id)
            chosen.add(unit.id);
        const boss = report?.stages.find(s => s.art)?.art;
        const [face, art] = await Promise.all([unit && portrait(unit, true), battleIcon(boss)]);
        return { mode, ...modes[mode], report, error, face, art };
    }));
    const cover = cards.map(card => card.face).filter(Boolean).slice(0, 3);
    const completed = cards.filter(card => card.report).length;
    return app.render('challenge/summary.html', {
        cards, previous, cover, completed, gameAvatar: rows.find(row => row.report?.avatar)?.report?.avatar,
        saveId: [app.e.playerCard?.player.game_uid, previous ? 'previous' : 'current'].join('-')
    }, options);
}
//# sourceMappingURL=challengeView.js.map