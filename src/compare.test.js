const test = require('node:test');
const assert = require('node:assert');
const { compareProducts } = require('./compare');

const p = (name, id, isSoldOut = false) => ({ name, price: '1', isSoldOut, link: `https://x/detailview/${id}` });

test('링크 ID가 빠졌다 돌아와도 같은 상품으로 본다', () => {
  for (const [before, after] of [['1', ''], ['', '1']]) {
    const { pairs, gone } = compareProducts([p('R8', before)], [p('R8', after)]);
    assert.strictEqual(pairs[0].prev.isSoldOut, false);
    assert.deepStrictEqual(gone, []);
  }
});

test('사라진 상품은 품절로 기억했다가 돌아오면 재입고가 된다', () => {
  const first = compareProducts([p('R8', '1'), p('R5', '2')], [p('R5', '2')]);
  assert.deepStrictEqual(first.gone, [p('R8', '1', true)]);
  const second = compareProducts([p('R5', '2'), ...first.gone], [p('R5', '2'), p('R8', '1')]);
  assert.strictEqual(second.pairs[1].prev.isSoldOut, true);
  assert.deepStrictEqual(second.gone, []);
});

test('ID가 서로 다르거나, 같은 이름의 기존 상품이 그대로 있으면 신규다', () => {
  assert.strictEqual(compareProducts([p('R8', '1')], [p('R8', '2')]).pairs[0].prev, undefined);
  assert.strictEqual(compareProducts([p('R8', '1')], [p('R8', '1'), p('R8', '')]).pairs[1].prev, undefined);
});
