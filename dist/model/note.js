function progressPercent(current, max) {
    return max > 0 ? Math.min(100, Math.max(0, Math.floor(current * 100 / max))) : 0;
}
export class Vitality {
    max;
    current;
    constructor(max, current) {
        this.max = max;
        this.current = current;
    }
    get finish() {
        return this.max > 0 && this.current >= this.max;
    }
    get percent() {
        return progressPercent(this.current, this.max);
    }
}
export class VhsSale {
    sale_state;
    constructor(sale_state) {
        this.sale_state = sale_state;
    }
    get state() {
        return this.sale_state === 'SaleStateDoing' || this.sale_state === 'Doing';
    }
    get state_label() {
        if (this.state)
            return '正在营业';
        if (this.sale_state === 'SaleStateDone')
            return '待结算';
        if (this.sale_state === 'SaleStateNo')
            return '尚未营业';
        return '—';
    }
}
function duration(seconds) {
    if (!(seconds > 0))
        return '';
    if (seconds < 60)
        return '不足 1 分钟';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    return [hours && hours + ' 小时', minutes && minutes + ' 分钟'].filter(Boolean).join(' ');
}
function refreshTime(seconds) {
    if (!(seconds > 0))
        return '—';
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds / 3600) % 24;
    const left = days ? days + ' 天 ' + hours + ' 小时' : duration(seconds);
    return left + '后刷新';
}
function recoveryTime({ day_type, hour, minute }) {
    const day = day_type === 1 ? '今天' : day_type === 2 ? '明天' : '';
    if (!day || !Number.isInteger(hour) || hour < 0 || hour > 23 ||
        !Number.isInteger(minute) || minute < 0 || minute > 59)
        return '';
    return day + ' ' + String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0') + ' 回满';
}
function membership(card) {
    if (!card?.is_open)
        return null;
    const claimed = card.member_card_state === 'MemberCardStateACK';
    const seconds = Number(card.exp_time);
    return {
        claimed,
        label: claimed ? '菲林已领取' : card.member_card_state === 'MemberCardStateNo' ? '菲林未领取' : '—',
        days: seconds > 0 ? Math.floor(seconds / 86400) : null
    };
}
function periodicTasks({ bounty_commission: bounty, weekly_task: weekly, temple_running: shop }) {
    const tasks = [];
    function add(name, current, max, seconds) {
        tasks.push({
            name, refresh: refreshTime(seconds),
            current: current >= 0 ? current : '—', max: max > 0 ? max : null,
            percent: progressPercent(current, max), done: max > 0 && current >= max
        });
    }
    if (bounty && !bounty.hide && bounty.unlock !== false) {
        add('悬赏委托进度', bounty.num, bounty.total, bounty.refresh_time);
    }
    if (weekly && weekly.unlock !== false) {
        add('丽都周纪获得积分', weekly.cur_point, weekly.max_point, weekly.refresh_time);
    }
    if (shop?.weekly_currency_max != null) {
        add('百通宝', Number(shop.current_currency), Number(shop.weekly_currency_max), Number(shop.currency_next_refresh_ts));
    }
    return tasks;
}
function templeTasks(shop) {
    if (!shop)
        return [];
    const auto = shop.auto_work;
    if (auto?.is_auto_work_running) {
        const left = duration(auto.left_ts);
        return [{
                name: '自动托管', active: !auto.auto_work_ended,
                status: auto.auto_work_ended ? '待结算' : '进行中',
                hint: auto.auto_work_ended ? '已完成' : left ? '剩余 ' + left : ''
            }];
    }
    const labels = {
        ExpeditionStateInProgress: '派遣中', ExpeditionStateInCanSend: '可派遣', ExpeditionStateEnd: '可领取',
        BenchStateProducing: '生产中', BenchStateCanProduce: '可生产',
        ShelveStateSelling: '售卖中', ShelveStateSoldOut: '待补货', ShelveStateCanSell: '可售卖'
    };
    const manual = [
        { name: '邦布派遣', state: shop.expedition_state, active: shop.expedition_state === 'ExpeditionStateInProgress' },
        { name: '生产', state: shop.bench_state, active: shop.bench_state === 'BenchStateProducing' },
        { name: '售卖', state: shop.shelve_state, active: shop.shelve_state === 'ShelveStateSelling' }
    ];
    return manual.filter(item => item.state).map(({ name, state, active }) => ({
        name, active, status: labels[state] || '—', hint: ''
    }));
}
export class EnergyProgress {
    max;
    current;
    percent;
    rest = '';
    constructor(max, current) {
        this.max = max;
        this.current = current;
        this.percent = progressPercent(current, max);
    }
}
export class Energy {
    progress;
    restore;
    constructor(progress, restore) {
        this.progress = new EnergyProgress(progress.max, progress.current);
        this.restore = restore;
        this.progress.rest = this.full ? '已回满' : duration(restore) || '暂无数据';
    }
    get full() {
        return this.progress.max > 0 && this.progress.current >= this.progress.max;
    }
}
export class ZZZNoteResp {
    energy;
    vitality;
    vhs_sale;
    card_sign;
    recovery;
    member;
    periodic;
    temple;
    constructor(data) {
        const { energy, vitality, vhs_sale, card_sign } = data;
        this.energy = new Energy(energy.progress, energy.restore);
        this.recovery = this.energy.full ? '' : recoveryTime(energy);
        this.member = membership(data.member_card);
        this.periodic = periodicTasks(data);
        this.temple = templeTasks(data.temple_running);
        this.vitality = new Vitality(vitality.max, vitality.current);
        this.vhs_sale = new VhsSale(vhs_sale.sale_state);
        this.card_sign = card_sign;
    }
    get completed() {
        return [this.vitality.finish, this.vhs_sale.state, this.sign].filter(Boolean).length;
    }
    get sign() {
        return this.card_sign === 'CardSignDone' || this.card_sign === 'Done';
    }
    get sign_label() {
        if (this.sign)
            return '已完成';
        return this.card_sign === 'CardSignNo' ? '未完成' : '—';
    }
}
//# sourceMappingURL=note.js.map