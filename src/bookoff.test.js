const test = require('node:test');
const assert = require('node:assert');
const { ITEM, parseStock, check } = require('./bookoff');

// 실제 페이지에서 가져온 모양: 품절이어도 스크립트에 "カートに追加"가 있고, url이 상품과 offers에 두 번 나오며, 이름에 따옴표가 그대로 있다
const page = (availability, url = ITEM.url) => `<script>// カートに追加</script>
<script type="application/ld+json">
{
	"@type": "Product",
	"name": "back number “Grateful Yesterdays Tour 2026" at NISSAN STADIUM(通常盤)(Blu-ray Disc)",
	"url": "${url}",
	"brand": { "@type": "Brand", "name": "x" },
	"offers": [
		{
		"@type": "Offer",
		"url": "${url}",
		"priceCurrency": "JPY",
		"price": 4950,
		"itemCondition": "https://schema.org/UsedCondition",
		"availability": "https://schema.org/${availability}"
		}
	]
}
</script>`;

const run = async (prev, html, sendOk = true) => {
  const sent = [];
  const next = await check(prev, async () => {
    if (html instanceof Error) throw html;
    return html;
  }, async m => { sent.push(m); return sendOk; });
  return { next, sent };
};

test('품절과 재고 있음을 구분한다', () => {
  assert.deepStrictEqual(parseStock(page('OutOfStock'), ITEM.url), { inStock: false, price: 4950 });
  assert.deepStrictEqual(parseStock(page('InStock'), ITEM.url), { inStock: true, price: 4950 });
});

test('차단 페이지, 모르는 표시, 다른 상품은 재고 있음으로 보지 않는다', () => {
  for (const html of ['', '<h1>Access Denied</h1>', page('Discontinued'), page('InStock', 'https://x/used/1')]) {
    assert.throws(() => parseStock(html, ITEM.url));
  }
});

test('품절 → 재고일 때 한 번만 알리고, 다시 품절됐다 들어오면 또 알린다', async () => {
  let r = await run({}, page('OutOfStock'));
  assert.strictEqual(r.sent.length, 0);
  r = await run(r.next, page('InStock'));
  assert.match(r.sent[0], /재입고[\s\S]*4,950엔/);
  r = await run(r.next, page('InStock'));
  assert.strictEqual(r.sent.length, 0);
  r = await run(r.next, page('OutOfStock'));
  r = await run(r.next, page('InStock'));
  assert.strictEqual(r.sent.length, 1);
});

test('전송에 실패하면 다음 확인 때 다시 알린다', async () => {
  const failed = await run({ inStock: false }, page('InStock'), false);
  assert.deepStrictEqual(failed.next, { inStock: false, consecutiveFailures: 1 });
  assert.strictEqual((await run(failed.next, page('InStock'))).sent.length, 1);
});

test('접속 실패는 상태를 바꾸지 않고, 6번째에 한 번만 경고한다', async () => {
  let state = { inStock: true };
  const counts = [];
  for (let i = 0; i < 7; i++) {
    const r = await run(state, new Error('timeout'));
    counts.push(r.sent.length);
    state = r.next;
  }
  assert.deepStrictEqual(counts, [0, 0, 0, 0, 0, 1, 0]);
  assert.strictEqual(state.inStock, true);
});
