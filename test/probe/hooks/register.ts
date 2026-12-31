import type { Register } from 'claude-code'
export const register: Register = on => {
  on('session.start', async ($, e, next) => { await $.command.register({ name: 'probe', description: 'probe' }); return next(e) })
  on('command.run', { command: 'probe' }, async ($, e) => {
    const out: Record<string, unknown> = {}, args = String((e as { args?: string }).args ?? '').trim()
    const go = async (name: string, f: () => Promise<unknown>) => { const t = Date.now(); try { out[name] = await f() } catch (error) { out[name] = `NO: ${String(error).slice(0, 300)}` } out[name] = [out[name], `${Date.now() - t}ms`] }
    const home = await (($ as any).env?.get?.('USERPROFILE') ?? Promise.resolve('no env')).catch((x: unknown) => String(x))
    const slashed = String(home).replace(/\\/g, '/')
    await go('info', async () => { const { platform } = await $.session.info(); return { platform, root: $.plugin.root, cwd: await $.session.cwd(), home, args } })
    await go('list back', async () => (await $.fs.list(String(home))).length)
    await go('list forward', async () => (await $.fs.list(slashed)).slice(0, 4))
    await go('stat forward', () => $.fs.stat(`${slashed}/probe folder/a.ts`, { resolve: true }))
    await go('list forward file', async () => (await $.fs.list(`${slashed}/probe folder`)))
    await go('stat lower case', () => $.fs.stat(`${slashed}/probe folder/a.ts`.toLowerCase(), { resolve: true }))
    await go('stat short', () => $.fs.stat(`${slashed}/PROBEF~1/a.ts`, { resolve: true }))
    await go('stat stream', () => $.fs.stat(`${slashed}/probe folder/a.ts::$DATA`, { resolve: true }))
    await go('read forward', async () => String(await $.fs.read(`${slashed}/probe folder/a.ts`)).length)
    await go('junction', async () => (await $.fs.list(slashed)).filter(x => x.name.startsWith('probe')))
    await go('git', () => $.process.run(['git', '--version']))
    await go('powershell', () => $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', '$r = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8); $t = $r.ReadToEnd(); \'got \' + $t.Length + \' \' + [Threading.Thread]::CurrentThread.ApartmentState + \' \' + $PSVersionTable.PSVersion + \' \' + $ExecutionContext.SessionState.LanguageMode'], { stdin: 'héllo ✓' }))
    await go('open', async () => {
      const { token } = await $.process.open({ argv: ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', '$r = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8); while ($null -ne ($l = $r.ReadLine())) { [Console]::Out.WriteLine(\'line \' + $l.Length); [Console]::Out.Flush() }'] } as any)
      const said: unknown[] = []
      await $.process.send({ token, text: `${'x'.repeat(200000)}\n` } as any); said.push(await $.process.read({ token } as any))
      await $.process.send({ token, text: 'two\n' } as any); said.push(await $.process.read({ token } as any))
      await $.process.close({ token } as any)
      return said
    })
    await go('speak', () => $.audio.speak('hello'))
    await go('play', () => $.audio.play({ base64: 'AAAA', mime: 'audio/mpeg' }))
    return { text: JSON.stringify(out, null, 1) }
  })
}
