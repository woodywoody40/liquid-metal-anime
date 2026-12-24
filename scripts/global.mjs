// ES module → 一般 <script defer> 也能用的版本。點兩下打開的網頁（file://）讀不到 module
export function toGlobal(source, name) {
  const names = [...source.matchAll(/^export (?:async function|function|const|class) (\w+)/gm)].map((m) => m[1])
  if (/^import |^export \{/m.test(source)) throw new Error('只支援單一檔案、直接 export 的模組')
  return `// 由 npm run build 產生，請改原本的 .js。用法：<script src="…" defer></script>，函式在 window.${name}\n(() => {\n${source.replace(/\r/g, '').replace(/^export /gm, '')}\nwindow.${name} = { ${names.join(', ')} }\n})()\n`
}
