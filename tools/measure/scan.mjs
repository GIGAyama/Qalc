/* 画面の「見え方」の実測（コントラスト・タップ領域・横スクロール）を、
 * 艦隊で共通の scanPage にまかせるところ。
 *
 * 以前は inpage.js に手書きの測定コードがあった。そこでは canvas から読んだ色を
 * もう一度アルファで割っていた（getImageData は、もう割ってある値を返す）。
 * 2 度割ると半透明の地が実際より明るく読め、文字との比が高く出るので、
 * 足りない文字が合格に見える（共通の道具で測りなおすと 3.19 が 4.45 に化けていた）。
 * 同じものを測る道具がリポジトリごとに別の答えを出さないよう、正本の 1 本
 * （.claude/skills/giga-measure/scripts/inpage.mjs）を使う。
 * ⚠️ あちらは正本の写しなので、ここからは直さない。直すときはポータルの standards/ を直して配る。
 *
 * ここでしているのは、共通の結果を routes.mjs / offline.mjs がこれまで読んでいた
 * 形に写しかえることだけ。報告の書式と、落とす条件は変えていない。
 */
import { readFileSync } from 'node:fs';
import { scanPage } from '../../.claude/skills/giga-measure/scripts/inpage.mjs';

/* タップ領域の下限。quality.config.json に measure.tapMinPx があればそれに従う
 * （共通の道具 measure-ui.mjs と同じ読み方。2 つの道具で基準がずれないように）。
 * 無ければ、これまでどおり 44px。 */
const config = JSON.parse(readFileSync(new URL('../../quality.config.json', import.meta.url), 'utf8'));
const fromConfig = Number(config.measure?.tapMinPx);
export const TAP_MIN_PX = fromConfig > 0 ? fromConfig : 44;

/* ふりがな（rt）がいくつ見えているか。比は scanPage が、ほかの文字と同じ測り方で
 * 測っている（足りなければコントラスト不足に出る）。ここでは数えるだけにする。
 * 色をここで別に測りなおすと測り方が 2 つになり、同じ rt に 2 つの答えが出る。 */
const countRuby = () => [...document.querySelectorAll('rt')].filter((el) => {
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility === 'visible';
}).length;
// scanPage の selector は、いちばん奥（右端）が測った要素そのもの。「… > ruby > rt」なら rt
const isRuby = (selector) => /^rt(?![\w-])/.test(selector.split(' > ').pop());

/** 共通の scanPage で測り、これまでの形（contrast / tap / overflow / ruby）に写す */
export async function scan(page) {
  const r = await page.evaluate(scanPage, { tapMinPx: TAP_MIN_PX });
  const contrast = r.contrast.map((c) => ({
    where: c.selector, text: c.text, ratio: c.ratio, need: c.required,
    fontSize: c.fontSizePx, bold: c.bold, color: c.color, bg: c.background,
  }));
  return {
    contrast: { checked: r.checked.texts, bad: contrast },
    tap: { checked: r.checked.taps, bad: r.taps.map((t) => ({ where: t.selector, text: t.label, w: t.width, h: t.height })) },
    overflow: {
      scrollWidth: r.overflow.scrollWidth,
      clientWidth: r.overflow.clientWidth,
      wide: r.overflow.offenders.map((o) => ({ where: o.selector, right: o.right })),
    },
    ruby: { seen: await page.evaluate(countRuby), bad: contrast.filter((c) => isRuby(c.where)) },
    // 地が絵の文字は、色の比では判定できないので「文字N件」から外れている（画面写真で見ること）
    imageBackgrounds: r.skipped.imageBackgrounds,
  };
}
