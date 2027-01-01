function imageUrl(value) {
    return typeof value === 'string' && value.trim() || null;
}
export async function optionalImage(request) {
    let timer;
    const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(null), 4000); });
    try {
        const url = await Promise.race([request, timeout]);
        return imageUrl(url);
    }
    catch (err) {
        logger.debug('[ZZZ-Plugin] 获取图片失败', err);
        return null;
    }
    finally {
        clearTimeout(timer);
    }
}
async function readAvatar(id, source) {
    if (!source || (source.user_id != null && String(source.user_id) !== String(id)))
        return null;
    if (typeof source.getAvatarUrl === 'function') {
        try {
            const url = imageUrl(await source.getAvatarUrl());
            if (url)
                return url;
        }
        catch (err) {
            logger.debug('[ZZZ-Plugin] 获取成员头像失败', err);
        }
    }
    return imageUrl(source.avatar);
}
export async function playerAvatar(e, id = e.user_id) {
    const sender = e.sender?.user_id;
    const isSender = sender != null
        ? String(id) === String(sender)
        : String(id) === String(e.user_id) && String(id) !== String(e.at);
    const member = await e.group?.pickMember?.(id);
    if (!isSender && member && member.user_id == null && member === e.member)
        return null;
    const avatar = await readAvatar(id, member);
    if (avatar || !isSender)
        return avatar;
    const own = member === e.member ? null : await readAvatar(id, e.member);
    if (own || e.group_id || e.group || e.isGroup || e.isGuild)
        return own;
    return await readAvatar(id, e.friend) || (e.bot && 'avatar' in e.bot ? imageUrl(e.bot.avatar) : null);
}
//# sourceMappingURL=playerAvatar.js.map