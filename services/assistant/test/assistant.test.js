const test = require('node:test');
const assert = require('node:assert/strict');
const { analyse } = require('../src/sentiment');
const { parse, parseBudget, detectLanguage } = require('../src/intent');

test('sentiment: English comments', () => {
  assert.equal(analyse('Great value for the price, I would buy again.').sentiment, 'positive');
  assert.equal(analyse('The fan is louder than I expected and the box was damaged. Disappointed.').sentiment, 'negative');
  assert.equal(analyse('Is there a version with more storage coming soon?').sentiment, 'neutral');
});

test('sentiment: Vietnamese comments with negation', () => {
  assert.equal(analyse('Sản phẩm chính hãng, giao hàng nhanh, rất hài lòng!').sentiment, 'positive');
  assert.equal(analyse('Máy bị lỗi sau một tuần, khá thất vọng.').sentiment, 'negative');
  assert.equal(analyse('Máy không tốt như quảng cáo').sentiment, 'negative');
});

test('budget parsing in both languages', () => {
  assert.deepEqual(parseBudget('laptop gaming dưới 25 triệu'), { minPrice: null, maxPrice: 25000000 });
  assert.deepEqual(parseBudget('a monitor under 8m'), { minPrice: null, maxPrice: 8000000 });
  assert.deepEqual(parseBudget('tầm 20tr'), { minPrice: 16000000, maxPrice: 23000000 });
  assert.deepEqual(parseBudget('rtx 4070 16GB'), { minPrice: null, maxPrice: null });
});

test('intent: category, usage, brand, model, FAQ and language', () => {
  const a = parse('Tư vấn laptop gaming hãng Lenovo dưới 40 triệu', ['Lenovo', 'ASUS']);
  assert.equal(a.category, 'laptops');
  assert.ok(a.usages.includes('gaming'));
  assert.equal(a.brand, 'Lenovo');
  assert.equal(a.maxPrice, 40000000);
  assert.equal(a.language, 'vi');
  const b = parse('Do you have an RTX 4070 graphics card?');
  assert.equal(b.category, 'graphics-cards');
  assert.match(b.model, /rtx\s?4070/i);
  assert.equal(b.language, 'en');
  assert.equal(parse('Phí giao hàng bao nhiêu?').faq, 'shipping');
  assert.equal(detectLanguage('cheap ssd please'), 'en');
});

test('intent: product words are not read as uses or policy questions', () => {
  const r = parse('card đồ họa rtx 4070');
  assert.equal(r.category, 'graphics-cards');
  assert.deepEqual(r.usages, []);
  assert.equal(r.faq, null);
});

test('LLM prompt: grounded turns and Gemini conversion', () => {
  const { buildTurns, toGeminiContents } = require('../src/chat');
  const products = [{ name: 'Laptop X', brand: 'ASUS', category: { name: 'Laptops' }, price: 20000000, compareAtPrice: null, avgRating: 4.5, keySpecs: [], shortDescription: 'Fast' }];
  const history = [{ role: 'assistant', text: 'Hello!' }, { role: 'user', text: 'laptop gaming' }, { role: 'assistant', text: 'Here are some' }];
  const turns = buildTurns('cheaper one?', history, products, null, 'en');
  assert.equal(turns[0].role, 'user'); // a leading assistant turn is dropped
  assert.ok(turns.at(-1).content.includes('"name":"Laptop X"') && turns.at(-1).content.includes('20,000,000₫'));
  const contents = toGeminiContents(turns);
  assert.deepEqual(contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.equal(contents[1].parts[0].text, 'Here are some');
});

test('follow-up questions keep the previous request', () => {
  const { withContext } = require('../src/chat');
  const history = [{ role: 'user', text: 'Tư vấn laptop gaming dưới 30 triệu' }, { role: 'assistant', text: 'Đây là 2 gợi ý' }];
  const follow = withContext(parse('Có mẫu nào rẻ hơn không?'), history, []);
  assert.equal(follow.category, 'laptops');
  assert.ok(follow.usages.includes('gaming') && follow.usages.includes('budget'));
  assert.equal(follow.maxPrice, 30000000);
  // A new product type starts a new request.
  assert.equal(withContext(parse('màn hình văn phòng'), history, []).category, 'monitors');
});

test('"cheaper" searches below the cheapest product just shown', () => {
  const { withContext } = require('../src/chat');
  const history = [
    { role: 'user', text: 'Tư vấn laptop gaming dưới 30 triệu' },
    { role: 'assistant', text: 'Đây là 2 gợi ý', prices: [23490000, 20990000] },
  ];
  const follow = withContext(parse('Có mẫu nào rẻ hơn không?'), history, []);
  assert.equal(follow.category, 'laptops');
  assert.equal(follow.cheaperThan, 20990000);
  assert.equal(follow.maxPrice, 20989999);
  // Without the prices array the reply text is used.
  const fromText = withContext(parse('anything cheaper?'), [
    { role: 'user', text: 'gaming laptop under 30m' },
    { role: 'assistant', text: '• Acer Nitro V - from 20,990,000₫, 4.8★\n• HP Victus - from 25,490,000₫, 4.5★' },
  ], []);
  assert.equal(fromText.cheaperThan, 20990000);
  // A policy answer in between does not hide the products shown before it.
  const between = withContext(parse('rẻ hơn nữa?'), [...history, { role: 'user', text: 'phí ship?' }, { role: 'assistant', text: 'Phí giao hàng là 30.000₫', prices: [] }], []);
  assert.equal(between.category, 'laptops');
  assert.equal(between.cheaperThan, 20990000);
});

test('policy questions and items the shop does not sell do not reuse the last request', () => {
  const { withContext } = require('../src/chat');
  const history = [{ role: 'user', text: 'Tư vấn laptop gaming dưới 30 triệu' }, { role: 'assistant', text: 'Đây là 2 gợi ý' }];
  const faq = withContext(parse('Phí giao hàng bao nhiêu?'), history, []);
  assert.equal(faq.faq, 'shipping');
  assert.equal(faq.category, null);
  const phone = withContext(parse('Shop có bán iPhone không?'), history, []);
  assert.equal(phone.offTopic, 'phones');
  assert.equal(phone.category, null);
  assert.equal(parse('tai nghe gaming').offTopic, 'audio');
  // A computer product in the same sentence wins.
  assert.equal(parse('laptop và điện thoại').offTopic, null);
  assert.equal(parse('headphone jack on this laptop').offTopic, null);
});
