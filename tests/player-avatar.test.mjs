import assert from 'node:assert/strict'
import { test } from 'node:test'
import { optionalImage, playerAvatar } from '../dist/lib/playerAvatar.js'

function avatar(event, id) {
  return optionalImage(playerAvatar({ user_id: 11, bot: { avatar: 'bot.png' }, ...event }, id))
}

test('频道、群聊、私聊支持仅提供 avatar 的适配器，头像方法仍优先', async () => {
  const group = { pickMember: async id => ({ user_id: id, avatar: ' channel.png ' }) }
  assert.equal(await avatar({ group, isGuild: true }), 'channel.png')
  assert.equal(await avatar({ group_id: 1, member: { avatar: 'member.png' } }), 'member.png')
  assert.equal(await avatar({ friend: { avatar: 'friend.png' } }), 'friend.png')
  assert.equal(await avatar({ member: { avatar: 'field.png', getAvatarUrl: async () => 'method.png' } }), 'method.png')
  assert.equal(await avatar({ friend: { getAvatarUrl: () => 'friend-url.png' } }), 'friend-url.png')
})

test('头像方法返回空白或抛错时仍可使用同一成员的头像字段', async t => {
  globalThis.logger = { debug() {} }
  t.after(() => { delete globalThis.logger })
  for (const getAvatarUrl of [() => ' ', () => { throw Error('offline') }, async () => { throw Error('offline') }]) {
    const group = { pickMember: () => ({ getAvatarUrl, avatar: 'member.png' }) }
    assert.equal(await avatar({ group }), 'member.png')
  }
  assert.equal(await avatar({ group_id: 1, member: { avatar: 123 } }), null)
  assert.equal(await avatar({ group: { pickMember() { throw Error('unsupported') } } }), null)
})

test('查询被 @ 的成员时仅采用目标头像，缺少 sender 也不会回退到发送者', async () => {
  const member = { avatar: 'sender.png', getAvatarUrl: () => 'sender.png' }
  const event = { at: '22', user_id: 22, member, friend: { avatar: 'sender.png' } }
  const group = { pickMember: id => ({ user_id: String(id), avatar: id + '.png' }) }
  assert.equal(await avatar({ ...event, group }), '22.png')
  assert.equal(await avatar(event), null)
  assert.equal(await avatar({ ...event, group: { pickMember: () => ({}) } }), null)
  assert.equal(await avatar({ ...event, group: { pickMember: () => member } }), null)
  assert.equal(await avatar({ ...event, group: { pickMember: () => ({ user_id: 11, avatar: 'sender.png' }) } }), null)
  assert.equal(await avatar({ ...event, sender: { user_id: 11 } }), null)
})

test('群成员查询为空时仅本人能用消息自带的头像，排名其他行继续回退到游戏头像', async () => {
  const event = { group_id: 1, group: { pickMember: () => null }, member: { avatar: 'sender.png' } }
  assert.equal(await avatar(event, '11'), 'sender.png')
  assert.equal(await avatar(event, 22), null)
  assert.equal(await avatar({ ...event, at: 22 }), 'sender.png')
  assert.equal(await avatar({ ...event, member: undefined }), null)
})
