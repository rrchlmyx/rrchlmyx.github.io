#!/usr/bin/env node
'use strict';
/** Headless checks for 可选包 生效时间 / 到期时间 / 生效中 status. */
var fs = require('fs');
var path = require('path');

var store = {};
function el() {
  return {
    textContent: '', innerHTML: '', value: '', style: {}, checked: false,
    classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
    children: [], parentNode: null,
    getAttribute: function () { return null; },
    setAttribute: function () {},
    appendChild: function (c) { this.children.push(c); return c; },
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () { return el(); },
    querySelectorAll: function () { return []; },
    focus: function () {},
    click: function () {}
  };
}
var els = {};
var document = {
  getElementById: function (id) {
    if (!els[id]) els[id] = el();
    return els[id];
  },
  createElement: function () { return el(); },
  querySelector: function () { return el(); },
  querySelectorAll: function () { return []; },
  addEventListener: function () {},
  removeEventListener: function () {},
  body: el(),
  documentElement: el()
};
var localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};
var window = {
  localStorage: localStorage,
  confirm: function () { return true; },
  scrollTo: function () {},
  crypto: global.crypto
};
global.window = window;
global.document = document;
global.localStorage = localStorage;
global.alert = function () {};

var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
var m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error('no script in index.html');
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,quota:quota,byId:byId,adActive:adActive,activeAddons:activeAddons,adHasActive:adHasActive,simDay:simDay,monthEndDate:monthEndDate,addMonthsM:addMonthsM,applyAddonTerm:applyAddonTerm,addonTermView:addonTermView,fixInvertedAddonDates:fixInvertedAddonDates,adValidLine:adValidLine,addonMonths:addonMonths,num:num,r2:r2,today:today};')(window, document, localStorage);

var failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log('  ok  ' + msg);
    return;
  }
  failed++;
  console.log('  FAIL  ' + msg);
}
function throws(fn, re, msg) {
  try {
    fn();
    failed++;
    console.log('  FAIL  ' + msg + '（未抛错）');
  } catch (e) {
    if (re && !re.test(String(e.message || e))) {
      failed++;
      console.log('  FAIL  ' + msg + '（错误为：' + e.message + '）');
      return;
    }
    console.log('  ok  ' + msg);
  }
}

function S() { return BSS.getS(); }
function subOf(c, aid) {
  return (c.addons || []).filter(function (x) { return x.aid === aid; })[0];
}
function assertTerm(x, msg) {
  var tv = BSS.addonTermView(x);
  assert(!!tv.start && !!tv.end, msg + '：有生效/到期日，现 start=' + tv.start + ' end=' + tv.end);
  assert(tv.start <= tv.end, msg + '：生效日不晚于到期日（' + tv.start + ' ≤ ' + tv.end + '）');
  assert(tv.active === BSS.adActive(x), msg + '：view.active 与 adActive 一致');
  return tv;
}

function setup(month, day) {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.month = month;
  st.day = day;
  BSS.ensureFields(st);
  st.products.push({ id: 'P1', name: '全球通卓越钻石卡5000元购机优惠券', type: '其他', unit: '张', qty: 1, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons = (st.addons || []).filter(function (a) {
    return ['AONE', 'AHEXIAO', 'AM3', 'ACONT', 'ADAY', 'ANEXT'].indexOf(a.id) < 0;
  });
}

function pushAddon(o) {
  var a = Object.assign({
    cycle: '一次性', status: '在售', items: [{ pid: 'P1', qty: 1 }], desc: '',
    cat: '通用', price: 0, validMonths: '', applicablePlans: ['PL1']
  }, o);
  S().addons.push(a);
  return a;
}

function openCust(name, phone) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PL1', prepay: 800, levelId: 'LV1' }).cust;
}

console.log('账期 2026-12、立即生效一次性：生效/到期不颠倒，状态为生效中');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'AONE', name: '一次性体验包' });
var c = openCust('日期甲', '138-0000-9001');
assert(S().month === '2026-12', '账期为 2026-12');
assert(BSS.simDay() === '2026-12-05', '模拟日期为 2026-12-05，现 ' + BSS.simDay());
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
var x = subOf(c, 'AONE');
assert(!!x, '订购成功');
var tv = assertTerm(x, '12 月一次性');
assert(tv.start === '2026-12-05', '立即生效的生效日是模拟日期，现 ' + tv.start);
assert(tv.end === '2026-12-31', '当月有效到期为 2026-12-31，现 ' + tv.end);
assert(tv.active === true, '当前账期 2026-12，状态为生效中');
assert(BSS.adHasActive(c, 'AONE'), '计入有效订购');
var hint = BSS.adValidLine(BSS.byId(S().addons, 'AONE'), false);
assert(/2026-12-05/.test(hint) && /2026-12-31/.test(hint), '订购预告生效日不晚于到期日：' + hint);

console.log('账期落后于墙上时钟（11 月账期 / 12 月日历）：不再写出 12-05～11-30');
setup('2026-11', '2026-11-20');
pushAddon({
  id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）',
  cycle: '一次性', validMonths: ''
});
c = openCust('日期乙', '138-0000-9002');
assert(S().month === '2026-11', '账期仍为 2026-11');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '账期落后时一次性');
assert(tv.start === '2026-11-20', '生效日用模拟日期而非墙上 today()，现 ' + tv.start + '（today=' + BSS.today() + '）');
assert(tv.end === '2026-11-30', '当月有效到期为账期月末 2026-11-30，现 ' + tv.end);
assert(tv.start <= tv.end, '不会再出现生效日晚于到期日');
assert(tv.active === true, '仍在 11 月账期内，状态为生效中');
assert(x.start !== BSS.today() || BSS.today() === '2026-11-20', '未把墙上时钟写进生效日');
hint = BSS.adValidLine(BSS.byId(S().addons, 'AHEXIAO'), false);
assert(!/2026-12-05/.test(hint) || hint.indexOf('2026-11-30') < 0, '预告不再把 12 月生效配 11 月到期：' + hint);
assert(hint.indexOf('2026-11-20') >= 0 && hint.indexOf('2026-11-30') >= 0, '预告为 11-20 生效至 11-30：' + hint);

console.log('出账切到 12 月后，11 月当月有效包变为已到期');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(S().month === '2026-12', '出账后账期 2026-12');
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '出账后一次性');
assert(tv.active === false, '到期月已过，状态为已到期');
assert(!BSS.adHasActive(c, 'AHEXIAO'), '不再计入有效订购');

console.log('已存储 start>end 的脏数据：展示与状态自洽');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期丙', '138-0000-9003');
c.addons = [{
  aid: 'AHEXIAO', paid: '2026-11', month: '2026-11', t: '2026-12-05 12:55:01',
  start: '2026-12-05', end: '2026-11-30', endMonth: '2026-11', effMode: '立即生效', fee: 0
}];
var raw = subOf(c, 'AHEXIAO');
tv = BSS.addonTermView(raw);
assert(tv.start <= tv.end, '未调用 ensureFields 时 view 也不展示 start>end（' + tv.start + ' ≤ ' + tv.end + '）');
assert(tv.start === '2026-11-05', '把墙上 12-05 的日对齐到到期月，现 ' + tv.start);
assert(tv.end === '2026-11-30', '到期日保持 2026-11-30');
assert(tv.active === false, '当前账期 2026-12，已过 11 月到期月，不能再标生效中');
assert(!BSS.adActive(raw), 'adActive 为 false');

BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
assert(x.start <= x.end, 'ensureFields 持久化后存储也不再 start>end（' + x.start + ' ≤ ' + x.end + '）');
assert(x.start === '2026-11-05', '存储的生效日被纠正为 2026-11-05');
tv = assertTerm(x, '持久化后脏数据');
assert(tv.active === false, '12 月账期下仍为已到期');

console.log('脏数据在到期当月：纠正后日期自洽且仍为生效中');
setup('2026-11', '2026-11-15');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期丁', '138-0000-9004');
c.addons = [{
  aid: 'AHEXIAO', paid: '2026-11', month: '2026-11', t: '2026-12-05 12:55:01',
  start: '2026-12-05', end: '2026-11-30', endMonth: '2026-11', effMode: '立即生效', fee: 0
}];
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '到期当月脏数据');
assert(x.start === '2026-11-05', '生效日对齐到 11 月，现 ' + x.start);
assert(tv.active === true, '账期仍是到期月 2026-11，纠正后为生效中');

console.log('仅有 start/end、无 month 字段：从到期日推断月份，12 月账期为已到期');
setup('2026-12', '2026-12-05');
c = openCust('日期戊', '138-0000-9005');
x = { start: '2026-12-05', end: '2026-11-30', t: '2026-12-05 12:55:01' };
tv = BSS.addonTermView(x);
assert(tv.start <= tv.end, '仍不展示 start>end（' + tv.start + ' ≤ ' + tv.end + '）');
assert(tv.active === false, '当前账期 2026-12，推断到期月为 11 月，已到期');

console.log('有效期 3 个月的包月：从生效月起算，月末到期');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'AM3', name: '季包', cycle: '包月', validMonths: 3, price: 10 });
c = openCust('日期己', '138-0000-9006');
BSS.orderAddon(c.id, 'AM3', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AM3');
tv = assertTerm(x, '有效期包月');
assert(tv.start === '2026-12-05', '生效日为模拟当天');
assert(tv.end === '2027-02-28', '3 个月至 2027-02 月末，现 ' + tv.end);
assert(tv.active === true, '有效期内为生效中');

console.log('连续包月：无到期日，长期有效');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'ACONT', name: '连续包月', cycle: '包月', validMonths: '', price: 10 });
c = openCust('日期庚', '138-0000-9007');
BSS.orderAddon(c.id, 'ACONT', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ACONT');
assert(x.start === '2026-12-05', '连续包月也用模拟日期作生效日');
assert(!x.end && !x.endMonth, '未设有效期则无到期日');
assert(BSS.adActive(x) === true, '长期有效，状态为生效中');
assert(BSS.addonTermView(x).end === '', 'view 到期为空（展示为长期）');

console.log('下周期生效：次月 1 日起算当月有效');
setup('2026-11', '2026-11-20');
pushAddon({ id: 'ANEXT', name: '下周期一次性', cycle: '一次性' });
c = openCust('日期辛', '138-0000-9008');
var p = BSS.orderAddon(c.id, 'ANEXT', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(!subOf(c, 'ANEXT'), '本月未生效');
assert(p.effDate === '2026-12-01', '预约 2026-12-01 生效，现 ' + p.effDate);
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ANEXT');
tv = assertTerm(x, '下周期一次性');
assert(tv.start === '2026-12-01', '下周期生效日为次月 1 日，现 ' + tv.start);
assert(tv.end === '2026-12-31', '从生效当月起算，至 12-31，现 ' + tv.end);
assert(tv.active === true, '生效月为生效中');

console.log('包日有效期：生效日为模拟日期，不晚于到期日');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'ADAY', name: '日包', cycle: '包日', validMonths: 1, price: 1 });
c = openCust('日期壬', '138-0000-9009');
BSS.orderAddon(c.id, 'ADAY', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ADAY');
tv = assertTerm(x, '包日');
assert(tv.start === '2026-12-05', '包日生效日仍为模拟日期');
assert(tv.end === '2026-12-31', '1 个月有效期至月末，现 ' + tv.end);
assert(tv.active === true, '包日在有效期内');

console.log('applyAddonTerm：按生效月计算到期；无法形成合法窗口则拒绝');
setup('2026-11', '2026-11-20');
var aOne = pushAddon({ id: 'AONE', name: '一次性' });
var ex = BSS.applyAddonTerm({}, aOne, '2026-12-05');
assert(ex.start === '2026-12-05' && ex.end === '2026-12-31', '传入 12-05 则按生效月算到 12-31，而不是账期 11 月末');
throws(function () { BSS.applyAddonTerm({}, aOne, '2026-11-31'); }, /有效期截止日期早于生效日期/, '生效日晚于该月月末时拒绝订购');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
