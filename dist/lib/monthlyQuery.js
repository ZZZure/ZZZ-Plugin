export const monthlyAlias = '(?:monthly|菲林|邦布券|收入|月报)';
export const monthlyPattern = monthlyAlias + String.raw `(?:(?:(\d{2}|\d{4})年)?(?:(上|\d{1,2})月)?|(\d{2}|\d{4})-(\d{1,2}))$`;
const queryPattern = new RegExp('^' + monthlyPattern);
export function parseMonthlyQuery(message, now = new Date()) {
    const match = queryPattern.exec(message);
    if (!match)
        return '日期格式有误，请使用 %月报26-12 或 %月报26年12月';
    const yearText = match[1] ?? match[3];
    const monthText = match[2] ?? match[4];
    if (yearText && !monthText)
        return '请指定月份，例如 %月报26年12月';
    const currentMonth = now.getMonth() + 1;
    let year = yearText ? Number(yearText.length === 2 ? '20' + yearText : yearText) : now.getFullYear();
    let month = Number(monthText ?? currentMonth);
    if (monthText === '上') {
        month = currentMonth === 1 ? 12 : currentMonth - 1;
        if (currentMonth === 1)
            year--;
    }
    if (month < 1 || month > 12)
        return '请输入 1 至 12 月之间的月份';
    const age = (now.getFullYear() - year) * 12 + currentMonth - month;
    if (age < 0)
        return '暂时无法查询未来月份的月报';
    return {
        key: monthText ? String(year).padStart(4, '0') + String(month).padStart(2, '0') : '',
        label: year + '年' + month + '月',
        localOnly: age >= 3
    };
}
//# sourceMappingURL=monthlyQuery.js.map