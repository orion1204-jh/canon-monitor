// 상품 상세 ID가 있는 링크가 이름보다 안정적인 키.
// 사이트가 ID 없는 링크(".../detailview/")를 주는 상품도 있어서, 그때는 이름으로 대체
const hasProductId = p => /\/\d+$/.test(p.link || '');
const keyOf = p => (hasProductId(p) ? p.link : p.name);

// 현재 상품마다 지난번 항목(prev)을 짝짓고, 목록에서 사라진 상품은 품절로 표시해 돌려준다.
// (사이트가 품절 상품을 기본으로 숨기므로, 기억해 둬야 돌아왔을 때 재입고로 알 수 있음)
function compareProducts(saved, current) {
  const savedByKey = new Map(saved.map(p => [keyOf(p), p]));
  const currentKeys = new Set(current.map(keyOf));
  const unclaimed = saved.filter(p => !currentKeys.has(keyOf(p)));
  const pairs = current.map(item => {
    let prev = savedByKey.get(keyOf(item));
    if (!prev) {
      // 같은 상품의 링크에서 ID가 빠졌다 돌아오기도 하므로, 한쪽에 ID가 없으면 이름으로 짝짓는다
      const i = unclaimed.findIndex(p => p.name === item.name && !(hasProductId(p) && hasProductId(item)));
      if (i >= 0) [prev] = unclaimed.splice(i, 1);
    }
    return { item, prev };
  });
  return { pairs, gone: unclaimed.map(p => ({ ...p, isSoldOut: true })) };
}

module.exports = { compareProducts, hasProductId };
