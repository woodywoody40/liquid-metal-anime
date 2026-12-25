<a href="https://woodywoody40.github.io/liquid-metal-anime/"><img src="assets/hero.webp" width="100%" alt="淋上虹光液態金屬的橡皮鴨左右轉動，旁邊飄著白色模型和像素游標"></a>

# liquid-metal-anime 液態金屬

給 Claude Code 的 skill。附上一張照片，裡面的東西會變成立體，淋上會流動的虹光金屬。

**[打開試玩頁，放你的照片進去](https://woodywoody40.github.io/liquid-metal-anime/)**　[English](README.en.md)

## 安裝

在 Claude Code 裡依序貼上：

```
/plugin marketplace add woodywoody40/liquid-metal-anime
```

```
/plugin install liquid-metal-anime@liquid-metal-anime
```

然後附一張照片，說你要什麼，例如「把這雙鞋泡進液態金屬，白底，做成會循環的影片」。

## 怎麼做的

<img src="assets/steps.jpg" width="100%" alt="四格：剪下來的鴨子、鼓起來的白模、淋上去的金屬、打上光的成品">

1. **剪下來**：看顏色和邊緣，把東西和背景分開。已經去背的 PNG 直接用。
2. **鼓起來**：離邊緣越遠的地方越厚，一張平的照片就有了正面和背面。
3. **淋上去**：金屬從底下包上來，往外甩出枝條，再從前面繞到後面。凹的地方像表面張力那樣填圓。
4. **打上光**：讓它反射一間白色攝影棚，裡面掛著紫、綠、橘三張色片，表面再蓋一層薄膜。

不用 AI 生圖，全部在你電腦的瀏覽器裡算，這個工具不會上傳照片（附給 Claude 的照片，Claude 會看到）。同一組設定每次畫出來都一樣。

## 五種金屬

<img src="assets/looks.jpg" width="100%" alt="同一個杯子淋上五種金屬：虹光、銀、天藍、銅、金">

虹光 `iris`、銀 `silver`、天藍 `sky`、銅 `copper`、金 `gold`。背景有白、黑、天空和透明。東西也可以改成白模。

## 不用 Claude 也能用

電腦要有 Node.js 20 以上，和 Chrome 或 Edge。副檔名決定存成什麼：

```sh
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg -o mug.png
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --sheet 6 -o sheet.png            # 六種長法排在一起挑
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --ratio 16:9 --flow -o mug.mp4    # 首尾相接的影片
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --backdrop none -o mug.webp       # 透明的動態貼圖
node skills/liquid-metal-anime/scripts/render.mjs --text "液態\n金屬" --look gold -o word.html # 點兩下就能轉的網頁
```

所有選項：`--help`。

放進自己的網頁，只要一個檔案 [`liquid-metal.global.js`](skills/liquid-metal-anime/assets/liquid-metal.global.js)，沒有相依套件：

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="iris" play="once" drag label="杯子"></liquid-metal>
```

[屬性和方法](skills/liquid-metal-anime/references/component.md)（英文）

## 做不好的時候

- 東西和背景顏色太像會剪錯。試玩頁按「剪歪了？」塗一下，指令用 `--check` 看，再用 `--outline` 圈一下。
- 立體是從一張照片猜的：正面是對的，背面是正面的鏡像，側面只有圓邊。
- 頭髮、玻璃、鐵絲、樹葉這種細碎或透明的東西會糊掉。

## 開發

```sh
npm start      # http://127.0.0.1:3430
npm test
npm run build  # 重新產生網頁和 liquid-metal.global.js
```

示範照片是 [`scripts/samples.html`](scripts/samples.html) 算出來的，沒有用到別人的圖。標題的字型是 Reggae One 和 Molle（SIL OFL）。MIT 授權。
