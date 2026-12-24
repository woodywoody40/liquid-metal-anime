import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { toGlobal } from '../scripts/global.mjs'
import { page } from '../site/page.mjs'
import { en, zh } from '../site/strings.mjs'
import { BACKDROPS, LOOKS, LiquidMetal, contours, distance, inflate, random, webbing } from '../skills/liquid-metal-anime/assets/liquid-metal.js'
import { findBrowser, html, parse, render } from '../skills/liquid-metal-anime/scripts/render.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), file = (p) => join(root, p), read = (p) => readFileSync(file(p), 'utf8'), kit = 'skills/liquid-metal-anime/'
const disc = (w, h, list) => Float32Array.from({ length: w * h }, (_, i) => +list.some(([x, y, r]) => Math.hypot(i % w - x, Math.floor(i / w) - y) < r))

test('同一個 seed 每次都一樣', () => {
  const a = random(7), b = random(7), c = random(8), take = (f) => Array.from({ length: 5 }, f)
  const one = take(a); assert.deepEqual(one, take(b)); assert.notDeepEqual(one, take(c)); assert.ok(one.every((v) => v >= 0 && v < 1))
})
test('距離場：裡面是正的，外面是負的，差不多等於真的距離', () => {
  const d = distance(disc(80, 60, [[40, 30, 20]]), 80, 60), at = (x, y) => d[y * 80 + x]
  assert.ok(Math.abs(at(40, 30) - 20) < 1.5); assert.ok(Math.abs(at(70, 30) + 10) < 1.5)
})
test('表面張力：靠近的兩顆會連起來，離遠的不會', () => {
  const near = webbing(disc(100, 60, [[32, 30, 14], [66, 30, 14]]), 100, 60, 14), far = webbing(disc(100, 60, [[18, 30, 10], [82, 30, 10]]), 100, 60, 8)
  assert.ok(near[30 * 100 + 49] > 0.5); assert.ok(far[30 * 100 + 50] < 0.5)
})
test('厚度：中間最高，外面是 0', () => {
  const h = inflate(disc(64, 64, [[32, 32, 22]]), 64, 64), mid = h[32 * 64 + 32]
  assert.ok(mid > h[32 * 64 + 14] && h[32 * 64 + 14] > 0); assert.equal(h[0], 0)
})
test('輪廓：大的在前，太小的不算', () => {
  const l = contours(distance(disc(120, 60, [[30, 30, 12], [80, 30, 22], [112, 8, 3]]), 120, 60), 120, 60)
  assert.equal(l.length, 2); assert.ok(l[0].length > l[1].length); assert.deepEqual(contours(new Float32Array(100).fill(-1), 10, 10), [])
})
test('配色：從 0 到 1 排好', () => {
  for (const [name, l] of Object.entries(LOOKS)) { const p = l.stops.map((s) => s[0]); assert.equal(p[0], 0, name); assert.equal(p.at(-1), 1, name); assert.ok(p.every((v, i) => !i || v >= p[i - 1]), name); assert.ok(l.stops.every((s) => /^#[0-9a-f]{6}$/.test(s[1])), name) }
})

describe('指令', () => {
  const duck = file('assets/duck.jpg'), bad = (...a) => assert.throws(() => parse(a), (e) => e.message.length > 5)
  test('預設值', () => { const j = parse([duck, '-o', 'x.png']); assert.equal(j.attrs.look, 'iris'); assert.equal(j.size, 2048); assert.equal(j.ratio, 1); assert.equal(j.type, 'image/jpeg'); assert.equal(j.attrs.cover, undefined) })
  test('座標', () => {
    assert.deepEqual(JSON.parse(parse([duck, '--keep', '.4,.5,.03 .6,.5']).attrs.keep), [[0.4, 0.5, 0.03], [0.6, 0.5]])
    assert.ok(parse([duck, '--outline', '[[0.1,0.1],[0.9,0.1],[0.5,0.9]]']).attrs.outline); assert.ok(parse([duck, '--outline', '[[[0,0],[1,0],[1,1]],[[0.4,0.4],[0.6,0.4],[0.5,0.6]]]']).attrs.outline)
  })
  test('寫錯會說哪裡錯', () => {
    bad(); bad('nope.jpg'); bad(duck, duck); bad(duck, '--text', 'a'); bad(duck, '--look', 'bronze'); bad(duck, '--cover', '2'); bad(duck, '--cover', ''); bad(duck, '--size', 'big'); bad(duck, '--ratio', '5:1'); bad(duck, '-o', 'x.gif'); bad(duck, '-o', duck)
    bad(duck, '--outline', '[[0,0],[1,1]]'); bad(duck, '--outline', 'oops'); bad(duck, '--outline', 'nope.json'); bad(duck, '--outline', '[[0,0],[2,1],[1,1]]'); bad(duck, '--keep', '1'); bad(duck, '--sheet', '1'); bad(duck, '--sheet', '4', '-o', 'x.webm'); bad('--text', 'a', '--check'); bad(duck, '--wat')
  })
  test('網頁：都包在一個檔案裡，標籤裡的字有跳脫', () => {
    const h = html(parse([duck, '-o', 'x.html'])); assert.ok(h.includes('src="data:image/jpeg;base64,')); assert.ok(!/<script[^>]+src=/.test(h)); assert.equal(h.match(/<\/script>/g).length, 1)
    assert.ok(html(parse(['--text', '"><img onerror=x>', '-o', 'x.html'])).includes('&quot;&gt;&lt;img'))
  })
})

describe('真的畫一次', { skip: !findBrowser() && '沒有 Chrome 或 Edge', concurrency: 4 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'lm-test-')); after(() => rmSync(dir, { recursive: true, force: true }))
  const size = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)]
  for (const [name, share] of [['duck', 0.228], ['mug', 0.27], ['headphones', 0.143]]) test(`去背：${name} 的大小和標準答案差不到 1%`, async () => { const { body, info } = await render(parse([file(`assets/${name}.jpg`), '--size', '600', '--ratio', '3:2'])); assert.deepEqual(size(body), [600, 400]); assert.equal(info.kind, 'auto'); assert.ok(Math.abs(info.share - share) < 0.01, String(info.share)); assert.ok(info.sure > 0.9) })
  test('文字', async () => { const { body, info } = await render(parse(['--text', '金屬', '--size', '500'])); assert.equal(info.kind, 'text'); assert.ok(body.length > 20000) })
  test('影片', async () => { const { body } = await render(parse(['--text', 'M', '-o', 'x.webm', '--seconds', '1', '--size', '400'])); assert.ok(body.length > 20000); assert.equal(body.readUInt32BE(0), 0x1a45dfa3) })
  test('壞掉的圖會說打不開', async () => { const p = join(dir, 'bad.png'); writeFileSync(p, 'nope'); await assert.rejects(render(parse([p]))) })
})

describe('文件和網頁跟程式一致', () => {
  const skill = read(kit + 'SKILL.md'), ref = read(kit + 'references/component.md')
  test('中英文的字串一樣齊', () => {
    const shape = (o) => (Array.isArray(o) ? o.map(shape) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, shape(o[k])])) : typeof o)
    assert.deepEqual(shape(zh), shape(en)); const { other, ...rest } = en; assert.ok(!/[\u4e00-\u9fff]/.test(JSON.stringify(rest))); assert.ok(other)
  })
  test('產生出來的檔案是最新的', () => { for (const t of [zh, en]) assert.equal(read(t.file).replaceAll('\r', ''), page(t), t.file); assert.equal(read(kit + 'assets/liquid-metal.global.js').replaceAll('\r', ''), toGlobal(read(kit + 'assets/liquid-metal.js'), 'LiquidMetalKit')) })
  test('每種金屬、背景、屬性都有寫', () => {
    for (const k of Object.keys(LOOKS)) { assert.ok(skill.includes(`\`${k}\``) && ref.includes(`\`${k}\``), k); assert.ok(k in zh.looks) }
    for (const k of BACKDROPS) { assert.ok(ref.includes(`\`${k}\``), k); assert.ok(k in zh.backs) }
    for (const k of LiquidMetal.observedAttributes) assert.ok(ref.includes(`\`${k}\``), k)
  })
  test('提到的檔案都在', () => { for (const p of ['README.md', 'README.en.md']) for (const [, u] of read(p).replace(/```[\s\S]*?```/g, '').matchAll(/(?:\]\(|src=")((?!http)[^)"#]+)/g)) assert.ok(existsSync(file(u)), `${p}: ${u}`); for (const [, u] of skill.matchAll(/`((?:assets|references|scripts)\/[\w.-]+)`/g)) assert.ok(existsSync(file(kit + u)), u) })
  test('skill 的說明夠短，名字對', () => { const [, head] = skill.split('---'); assert.match(head, /^\nname: liquid-metal-anime\n/); assert.ok(head.match(/description: (.*)/)[1].length <= 1024, String(head.match(/description: (.*)/)[1].length)) })
})
