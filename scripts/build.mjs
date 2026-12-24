// site/page.mjs + site/strings.mjs → index.html（中文）和 en.html（英文）；元件 → 點兩下也能用的版本
import { readFile, writeFile } from 'node:fs/promises'
import { page } from '../site/page.mjs'
import { en, zh } from '../site/strings.mjs'
import { toGlobal } from './global.mjs'

const out = (name) => new URL(`../${name}`, import.meta.url), kit = 'skills/liquid-metal-anime/assets/liquid-metal'
await Promise.all([...[zh, en].map((t) => writeFile(out(t.file), page(t))), writeFile(out(`${kit}.global.js`), toGlobal(await readFile(out(`${kit}.js`), 'utf8'), 'LiquidMetalKit'))])
console.log('index.html, en.html, liquid-metal.global.js')
