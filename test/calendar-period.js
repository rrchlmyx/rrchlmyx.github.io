#!/usr/bin/env node
'use strict';
/** Headless checks: open system catches calendar month/day up without month-end billing. */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,syncCalendarPeriod:syncCalendarPeriod,syncCalendarThenCredit:syncCalendarThenCredit,cycleMonth:cycleMonth,openAccount:openAccount,orderAddon:orderAddon,runBilling:runBilling,advanceSimDay:advanceSimDay,applyPendingAddons:applyPendingAddons,byId:byId,simDay:simDay,orderDay:orderDay,today:today,nextCycleDate:nextCycleDate,addDaysD:addDaysD};')(window, document, localStorage);

var failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log('  ok  ' + msg);
    return;
  }
  failed++;
  console.log('  FAIL  ' + msg);
}

function S() { return BSS.getS(); }
function monthEndBills() {
  return (S().bills || []).filter(function (b) { return b.note === '月末出账' && !b.voided; });
}
function bootLike() {
  BSS.ensureFields(S());
  BSS.applyPendingAddons('跨月自动生效');
  BSS.syncCalendarThenCredit();
}

function setup(month, day) {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  if (month) { st.month = month; st.cycleMonth = month; }
  if (day) st.day = day;
  BSS.ensureFields(st);
  st.products.push({ id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons = (st.addons || []).filter(function (a) { return a.id !== 'AMON' && a.id !== 'ANEXT'; });
}

function openCust(name, phone, prepay) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PL1', prepay: prepay == null ? 800 : prepay, levelId: 'LV1' }).cust;
}

console.log('ensureFields 本身不把落后账期拉到墙上月（订购日/下周期逻辑仍可用）');
setup('2026-11', '2026-11-01');
assert(S().month === '2026-11', 'ensureFields 后账期仍为 2026-11，现 ' + S().month);
assert(S().day === '2026-11-01', '落后账期的模拟日仍补成月初，现 ' + S().day);
assert(BSS.today().slice(0, 7) > '2026-11', '墙上月已晚于 2026-11，现 ' + BSS.today());
assert(BSS.orderDay() === BSS.today(), 'orderDay 仍取墙上日期，现 ' + BSS.orderDay());
assert(BSS.nextCycleDate() === (function () {
  var d = BSS.today();
  var y = +d.slice(0, 4), mo = +d.slice(5, 7) + 1;
  if (mo > 12) { mo = 1; y++; }
  return y + '-' + (mo < 10 ? '0' : '') + mo + '-01';
})(), '下周期仍为订购日次月 1 日，现 ' + BSS.nextCycleDate());

console.log('打开系统：账期 2026-11 → 墙上月，模拟日 → 今天；不出账、不扣费');
setup('2026-11', '2026-11-01');
var c = openCust('日历甲', '138-0000-9201', 500);
c.usage = { data: 1.5, voice: 10, sms: 2, voiceIn: 0 };
var bal0 = c.balance, bills0 = (S().bills || []).length, monthEnd0 = monthEndBills().length;
var tx0 = (S().txns || []).length;
bootLike();
c = BSS.byId(S().customers, c.id);
var wall = BSS.today(), wm = wall.slice(0, 7);
assert(S().month === wm, '账期对齐墙上月 ' + wm + '，现 ' + S().month);
assert(S().day === wall, '模拟日对齐今天 ' + wall + '，现 ' + S().day);
assert(BSS.simDay() === wall, 'simDay 为今天');
assert(c.balance === bal0, '未扣客户余额，现 ' + c.balance + ' 原 ' + bal0);
assert((S().bills || []).length === bills0, '未新增账单，现 ' + (S().bills || []).length + ' 原 ' + bills0);
assert(monthEndBills().length === monthEnd0, '未新增月末出账账单');
assert((S().txns || []).length === tx0, '未新增资金流水');
assert(c.usage && c.usage.data === 1.5, '用量保留（未做出账清理）');
assert(S().cycleMonth === '2026-11', 'cycleMonth 仍停在原账期，现 ' + S().cycleMonth);
var log = (S().logs || []).filter(function (l) { return l.type === '账期' && /按日历更新/.test(l.desc); })[0];
assert(!!log, '写了日历对齐受理记录');
assert(/未做出账/.test(log.desc) && /未扣月租/.test(log.desc), '记录标明未出账未扣费：' + log.desc);

console.log('同一月内模拟日落后：只把模拟日推到今天');
setup(wm, wm + '-01');
bootLike();
assert(S().month === wm, '账期已是墙上月则不动');
assert(S().day === wall, '同月落后的模拟日推到今天，现 ' + S().day);

console.log('未来账期不回拉');
setup('2027-03', '2027-03-01');
bootLike();
assert(S().month === '2027-03', '未来账期保持 2027-03，现 ' + S().month);
assert(S().day === '2027-03-01', '未来模拟日不拉回今天，现 ' + S().day);
assert(S().cycleMonth === '2027-03', '未来账期 cycleMonth 与账期一致');

console.log('同一月内模拟日已晚于今天：不回拉');
setup(wm, wm + '-28');
if (wm + '-28' > wall) {
  bootLike();
  assert(S().day === wm + '-28', '已更晚的模拟日保持，现 ' + S().day);
} else {
  console.log('  skip  本月 28 日不晚于今天 ' + wall);
}

console.log('日历对齐不让预约可选包因跨月而扣费');
setup('2026-11', '2026-11-20');
S().addons.push({
  id: 'ANEXT', name: '下周期包月', cat: '通用', price: 20, cycle: '包月',
  status: '在售', items: [], validMonths: '', applicablePlans: ['PL1']
});
c = openCust('日历乙', '138-0000-9202', 800);
c.pendingAddons = [{
  id: 'PA-CAL', aid: 'ANEXT', effMonth: '2026-12', effDate: '2026-12-01',
  t: '2026-11-20 10:00:00', op: '客服', camps: [], extra: {}
}];
assert((c.pendingAddons || []).length === 1, '已预约 2026-12-01 生效');
var pendingEff = c.pendingAddons[0].effMonth;
bal0 = c.balance;
bills0 = (S().bills || []).length;
bootLike();
c = BSS.byId(S().customers, c.id);
assert(S().month === wm, '账期已对齐');
assert((c.pendingAddons || []).length === 1, '预约仍待生效，未因日历对齐扣费');
assert(c.pendingAddons[0].effMonth === pendingEff, '预约生效月未改，现 ' + c.pendingAddons[0].effMonth);
assert(!((c.addons || []).filter(function (x) { return x.aid === 'ANEXT'; })[0]), '未生效成在订');
assert(c.balance === bal0, '预约包未扣费，余额仍 ' + c.balance);
assert((S().bills || []).length === bills0, '未因预约生效新增账单');

console.log('第二次打开（账期已是墙上月）也不因上次日历对齐而扣预约费');
bootLike();
c = BSS.byId(S().customers, c.id);
assert((c.pendingAddons || []).length === 1, '再次打开仍待生效');
assert(c.balance === bal0, '再次打开仍不扣费');

console.log('手动过一天：对齐到今天后可进下一天并按日扣包日');
setup('2026-11', '2026-11-01');
S().addons.push({
  id: 'ADAY', name: '日包', cat: '通用', price: 1, cycle: '包日',
  status: '在售', items: [{ pid: 'P1', qty: 1 }], validMonths: '', applicablePlans: ['PL1']
});
c = openCust('日历丙', '138-0000-9203', 800);
BSS.orderAddon(c.id, 'ADAY', [], null, 'now');
c = BSS.byId(S().customers, c.id);
bootLike();
c = BSS.byId(S().customers, c.id);
var balAfterSync = c.balance;
assert(S().day === wall, '对齐后模拟日为今天');
var nx = BSS.advanceSimDay();
assert(!!nx, '过一天成功，现 ' + nx);
assert(nx === BSS.addDaysD(wall, 1), '过一天为明天 ' + nx);
c = BSS.byId(S().customers, c.id);
assert(c.balance < balAfterSync, '过一天按当日扣了包日日费');

console.log('手动月末出账：对齐后出账进入下一账期，产生月末出账账单并扣费');
setup('2026-11', '2026-11-01');
c = openCust('日历丁', '138-0000-9204', 800);
c.paidMonth = '2026-10';
bootLike();
c = BSS.byId(S().customers, c.id);
assert(S().month === wm, '出账前账期已是墙上月');
bal0 = c.balance;
monthEnd0 = monthEndBills().length;
var billed = BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(billed.month === wm, '出账的是墙上月 ' + wm + '，现 ' + billed.month);
assert(S().month > wm, '出账后进入下一账期，现 ' + S().month);
assert(S().day === S().month + '-01', '出账后模拟日为下月 1 日，现 ' + S().day);
assert(S().cycleMonth === S().month, '出账后 cycleMonth 跟随新账期');
assert(monthEndBills().length === monthEnd0 + 1, '新增一张月末出账账单');
assert(c.balance < bal0, '月末出账扣了月租，余额 ' + c.balance + ' 原 ' + bal0);

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
