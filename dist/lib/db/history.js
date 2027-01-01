import fs from 'node:fs';
import path from 'node:path';
function read(file) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    catch (err) {
        if (err.code !== 'ENOENT')
            throw err;
    }
}
function validate(id, value) {
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(value?.updated) ||
        !Array.isArray(value.entries) || value.entries.some(item => item?.panel?.id !== id)) {
        throw new Error('历史面板格式错误，已停止写入');
    }
    return value;
}
export function historyStore(root, uid) {
    if (!/^\d+$/.test(uid))
        throw new Error('UID 格式错误');
    const dir = path.join(root, uid);
    const legacy = dir + '.json';
    function file(id) {
        if (!Number.isSafeInteger(id) || id <= 0)
            throw new Error('角色 ID 格式错误');
        return path.join(dir, id + '.json');
    }
    function oldFile() {
        const data = read(legacy);
        if (data !== undefined && (!data || typeof data !== 'object' || Array.isArray(data))) {
            throw new Error('历史面板格式错误');
        }
        return data;
    }
    function get(id) {
        let value = read(file(id));
        if (value === undefined)
            value = oldFile()?.[id];
        return value === undefined ? undefined : validate(id, value);
    }
    function save(id, value) {
        const json = JSON.stringify(validate(id, value));
        fs.mkdirSync(dir, { recursive: true });
        const target = file(id);
        const temp = target + '.' + process.pid + '.tmp';
        try {
            fs.writeFileSync(temp, json);
            fs.renameSync(temp, target);
        }
        finally {
            fs.rmSync(temp, { force: true });
        }
    }
    function migrate() {
        if (!fs.existsSync(legacy))
            return;
        const data = oldFile();
        if (!data)
            return;
        for (const [key, value] of Object.entries(data)) {
            if (String(Number(key)) !== key)
                throw new Error('角色 ID 格式错误');
            validate(Number(key), value);
        }
        for (const key of Object.keys(data)) {
            const id = Number(key);
            const current = read(file(id));
            if (current === undefined)
                save(id, data[id]);
            else
                validate(id, current);
        }
        fs.unlinkSync(legacy);
    }
    function update(id, change) {
        migrate();
        const current = read(file(id));
        save(id, change(current === undefined ? undefined : validate(id, current)));
    }
    return { get, update };
}
//# sourceMappingURL=history.js.map