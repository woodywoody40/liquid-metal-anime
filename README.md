<a href="https://woodywoody40.github.io/liquid-metal-anime/"><img src="assets/cover.jpg" width="100%" alt="橡皮鴨照片，左半邊被虹光的液態金屬蓋過去，變成動畫的上色和墨線"></a>

# liquid-metal-anime 液態金屬

給 Claude Code 的 skill。附上一張東西的照片，液態金屬會從它的輪廓長出來，流過的地方變成動畫的上色和墨線。

**[打開示範頁，上傳你的照片](https://woodywoody40.github.io/liquid-metal-anime/)**　[English](README.en.md)

## 安裝

在 Claude Code 裡依序貼上：

```
/plugin marketplace add woodywoody40/liquid-metal-anime
```

```
/plugin install liquid-metal-anime@liquid-metal-anime
```

然後給一張照片，說你要什麼，例如「把這雙鞋泡進銀色的液態金屬，後面放漫畫的集中線」。

## 做了什麼

<img src="assets/steps.jpg" width="100%" alt="四格：照片、去背、金屬的形狀、上色描線">

1. **剪下來**：看顏色和邊緣，把東西和背景分開。已經去背的 PNG 直接用。
2. **長金屬**：刺從東西的輪廓往外甩，凹的地方像表面張力那樣填圓。
3. **上色描線**：顏色壓成四階，暗部偏藍紫，順著邊緣描線。
4. **反射**：金屬照的是一片畫出來的天空，明暗之間是硬邊，所以像動畫。

不用 AI 生圖，全部在你電腦的瀏覽器裡算，這個工具不會上傳照片（附給 Claude 的照片，Claude 會看到）。同一組設定每次畫出來都一樣。

## 五種金屬

<img src="assets/looks.jpg" width="100%" alt="同一個杯子：銀配白底、虹光配黑底、粉藍配天空、黑金配集中線、金配網點">

銀 `silver`、虹光 `iris`、粉藍 `sky`、黑金 `copper`、金 `gold`。背景有黑、白、天空、集中線、網點和透明。

## 不用 Claude 也能用

電腦要有 Node.js 20 以上，和 Chrome 或 Edge。副檔名決定存成什麼：

```sh
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --look sky --backdrop sky -o mug.png
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --sheet 6 -o sheet.png     # 六種長法排在一起挑
node skills/liquid-metal-anime/scripts/render.mjs --text "金屬" --look copper -o word.webm
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg -o mug.html                # 點兩下就能拖的網頁
```

所有選項：`--help`。

放進自己的網頁，只要一個檔案 [`liquid-metal.global.js`](skills/liquid-metal-anime/assets/liquid-metal.global.js)，沒有相依套件：

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="sky" backdrop="sky" play="once" drag label="杯子"></liquid-metal>
```

[屬性和方法](skills/liquid-metal-anime/references/component.md)（英文）

## 做不好的時候

- 東西和背景顏色太像會剪錯。示範頁可以用塗的修，指令用 `--check` 看，再用 `--outline` 圈一下。
- 頭髮、玻璃、鐵絲、樹葉這種細碎或透明的東西會糊掉。
- 它不會把人畫成動漫角色，只會把顏色變平、加上線條。

## 開發

```sh
npm start      # http://127.0.0.1:3430
npm test
npm run build  # 重新產生網頁和 liquid-metal.global.js
```

示範照片是 [`scripts/samples.html`](scripts/samples.html) 算出來的，沒有用到別人的圖。MIT 授權。
