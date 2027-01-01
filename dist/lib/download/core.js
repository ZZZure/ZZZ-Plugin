import { publicImage } from '../publicImages.js';
import request from '../../utils/request.js';
import path from 'path';
import fs from 'fs';
export const downloadFile = async (url, savePath) => {
    try {
        const image = /\.(png|webp|gif|avif|jpe?g)$/i.test(savePath);
        const buffer = image ? await publicImage(url) : Buffer.from(await (await request(url, {}, 3)).arrayBuffer());
        if (!buffer?.length)
            return null;
        if (!fs.existsSync(path.dirname(savePath))) {
            fs.mkdirSync(path.dirname(savePath), { recursive: true });
        }
        const tmp = savePath + '.' + process.pid + '.tmp';
        try {
            fs.writeFileSync(tmp, buffer);
            fs.renameSync(tmp, savePath);
        }
        finally {
            if (fs.existsSync(tmp))
                fs.unlinkSync(tmp);
        }
        return savePath;
    }
    catch (error) {
        return null;
    }
};
export const checkFile = async (url, savePath) => {
    if (fs.existsSync(savePath)) {
        const stats = fs.statSync(savePath);
        if (stats.size > 0) {
            return savePath;
        }
    }
    if (!url)
        return null;
    const download = await downloadFile(url, savePath);
    return download;
};
//# sourceMappingURL=core.js.map