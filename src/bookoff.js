// 북오프 중고 상품 하나의 재입고를 확인해 텔레그램으로 알린다.
// 캐논 감시와 같은 반복 실행 안에서 돌지만, 여기서 실패해도 캐논 쪽에는 영향을 주지 않는다.
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { sendNotification } = require('./notifier');

const ITEM = {
  name: 'back number "Grateful Yesterdays Tour 2026" at NISSAN STADIUM (통상반 Blu-ray, 중고)',
  url: 'https://shopping.bookoff.co.jp/used/0021055372'
};
const STATE_PATH = path.join(__dirname, '../data/bookoff.json');
const FAILURE_ALERT_THRESHOLD = 6;

// 페이지의 구조화 데이터(schema.org)에서 이 상품의 재고를 읽는다.
// "カートに追加" 같은 글자는 품절 페이지의 스크립트에도 들어 있어서 쓸 수 없다.
// 재고 표시를 확실히 읽지 못하면 오류로 처리해, 차단·구조 변경을 재입고로 오해하지 않는다.
function parseStock(html, url) {
  // 상품명에 따옴표가 그대로 들어 있어 JSON.parse는 실패하므로, "offers"의 첫 판매 정보만 잘라 본다.
  const offer = String(html).split('"offers"')[1]?.split('}')[0] || '';
  if (!offer.includes(`"url": "${url}"`)) throw new Error('상품 판매 정보를 찾지 못했습니다');
  const availability = offer.match(/"availability":\s*"https?:\/\/schema\.org\/(\w+)"/)?.[1];
  if (!['InStock', 'LimitedAvailability', 'OutOfStock'].includes(availability)) {
    throw new Error(`재고 표시를 읽지 못했습니다 (${availability || '없음'})`);
  }
  return {
    inStock: availability !== 'OutOfStock',
    price: Number(offer.match(/"price":\s*"?(\d+)/)?.[1]) || null
  };
}

// 지난 상태(prev)와 이번 확인 결과로 다음 상태를 정한다. 알림을 못 보냈으면 다음에 다시 시도하도록 inStock을 그대로 둔다.
async function check(prev, fetchPage, notify) {
  let error;
  try {
    const { inStock, price } = parseStock(await fetchPage(), ITEM.url);
    console.log(`북오프: ${inStock ? '재고 있음' : '품절'} (${price}엔)`);
    if (!inStock || prev.inStock || await notify(
      `<b>[북오프 재입고 🔔]</b>\n\n🛒 <b>${ITEM.name}</b>\n` +
      `💰 ${price ? `${price.toLocaleString('en-US')}엔` : '가격은 페이지에서 확인'}\n🔗 <a href="${ITEM.url}">상품 보기</a>`
    )) return { inStock, consecutiveFailures: 0 };
    error = '텔레그램 알림 전송 실패';
  } catch (e) {
    error = e.message;
  }

  const consecutiveFailures = (prev.consecutiveFailures || 0) + 1;
  console.error(`북오프 확인 실패 (연속 ${consecutiveFailures}회): ${error}`);
  if (consecutiveFailures === FAILURE_ALERT_THRESHOLD) {
    await notify(`<b>[북오프 알림 ⚠️]</b>\n${consecutiveFailures}회 연속 확인하지 못했습니다.\n${ITEM.url}`);
  }
  return { inStock: Boolean(prev.inStock), consecutiveFailures };
}

async function main() {
  let prev = {};
  try {
    prev = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
  } catch { /* 첫 실행이거나 파일이 깨짐: 품절로 보고 시작 */ }
  const fetchPage = async () => (await axios.get(ITEM.url, { timeout: 30000 })).data;
  const next = await check(prev, fetchPage, sendNotification);
  fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2) + '\n');
  if (next.consecutiveFailures) process.exitCode = 1;
}

module.exports = { ITEM, parseStock, check };

if (require.main === module) main();
