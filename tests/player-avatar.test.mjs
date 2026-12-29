import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// 只传入已有的玩家信息，不连接 QQ 或米游社。
const source = readFileSync(new URL('../src/lib/plugin.ts', import.meta.url), 'utf8')
const context = vm.createContext({ plugin: class {} })
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
})
const mod = new vm.SourceTextModule(outputText, { context })
const exports = ['default', 'pluginName', 'resourcesPath', 'getCk', 'rulePrefix']
await mod.link(() => new vm.SyntheticModule(exports, () => {}, { context }))
await mod.evaluate()

async function avatarFor(event) {
  const instance = new mod.namespace.ZZZPlugin()
  const player = { nickname: '测试绳匠' }
  instance.e = { user_id: 123, bot: { avatar: 'default.png' }, ...event }
  assert.equal(await instance.getPlayerInfo(player), player)
  assert.equal(instance.e.playerCard.player, player)
  return instance.e.playerCard.avatar
}

test('频道成员没有头像方法或不存在时使用默认头像', async () => {
  for (const member of [{}, undefined]) {
    const group = { pickMember: () => member }
    assert.equal(await avatarFor({ group }), 'default.png')
  }
})

test('频道成员只提供头像字段时保留该头像', async () => {
  const group = { pickMember: () => ({ avatar: 'channel.png' }) }
  assert.equal(await avatarFor({ group }), 'channel.png')
  assert.equal(await avatarFor({ member: { avatar: 'channel.png' } }), 'channel.png')
})

test('查询其他群成员时使用查询对象的头像，不回退到发送者', async () => {
  const member = { getAvatarUrl: () => 'sender.png' }
  const event = { at: 456, user_id: 456, member }
  const group = { pickMember: id => ({ getAvatarUrl: async () => `${id}.png` }) }
  assert.equal(await avatarFor({ ...event, group }), '456.png')
  assert.equal(await avatarFor({ ...event, group: { pickMember: () => ({}) } }), 'default.png')
})

test('普通群聊和私聊继续使用原有的头像方法', async () => {
  assert.equal(await avatarFor({ member: { getAvatarUrl: () => 'member.png' } }), 'member.png')
  assert.equal(await avatarFor({ friend: { getAvatarUrl: () => 'friend.png' } }), 'friend.png')
})
