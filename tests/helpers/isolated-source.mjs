import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

// 仅复用编译结果。每次调用在测试自己的上下文中创建模块，避免成批创建实验性的 VM Modules。
const scripts = new Map()
export function loadSource(context, file, dependencies) {
  let script = scripts.get(file)
  if (!script) {
    const source = readFileSync(new URL('../../src/' + file, import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    })
    script = new vm.Script('(function(exports, require) {\n' + outputText + '\n})', { filename: file })
    scripts.set(file, script)
  }
  const exports = {}
  script.runInContext(context)(exports, key => {
    if (!Object.hasOwn(dependencies, key)) throw Error('Missing fixture in ' + file + ' for ' + key)
    return dependencies[key]
  })
  return exports
}
