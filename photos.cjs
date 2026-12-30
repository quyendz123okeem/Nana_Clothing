const sharp = require("sharp");
const xs = [0, 281, 561, 841, 1122],
  ys = [0, 375, 725, 1090, 1402];
for (let i = 0; i < 16; i++) {
  let x = i % 4,
    y = i >> 2;
  sharp("web/public/catalog.png")
    .extract({
      left: xs[x] + 1,
      top: ys[y] + 1,
      width: xs[x + 1] - xs[x] - 2,
      height: ys[y + 1] - ys[y] - 2,
    })
    .webp({ quality: 95 })
    .toFile("web/public/p" + i + ".webp");
}
