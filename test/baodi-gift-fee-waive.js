#!/usr/bin/env node
'use strict';
/** 保底消费赠送话费（入账余额）+ 话费减免可选保底补差 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,quota:quota,byId:byId,simUsage:simUsage,addonCat:addonCat,addonHasBaoDi:addonHasBaoDi,addonFeeGifts:addonFeeGifts,baoDiGiftParts:baoDiGiftParts,addonSpec:addonSpec,num:num,r2:r2};')(window, document, localStorage);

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
function monthBill(cid, month) {
  return (S().bills || []).filter(function (b) { return b.cid === cid && b.month === month && b.note === '月末出账'; })[0];
}
function giftFeeBills(cid) {
  return (S().bills || []).filter(function (b) { return b.cid === cid && b.note === '赠送话费'; });
}
function giftFeeTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '赠送' && String(t.desc || '').indexOf('赠送话费') >= 0; });
}
function waiveTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '话费减免'; });
}
function baodiLine(bill) {
  return bill && (bill.items || []).filter(function (i) { return String(i.name).indexOf('保底补差') >= 0; })[0];
}
function waiveLine(bill) {
  return bill && (bill.items || []).filter(function (i) { return String(i.name).indexOf('话费减免') >= 0; })[0];
}

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push({ id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons = (st.addons || []).filter(function (a) {
    return ['ABDGF', 'ABDOLD', 'AWVBD', 'AWVOLD', 'AWVLEFTOVER'].indexOf(a.id) < 0;
  });
}

function pushAddon(o) {
  var a = Object.assign({
    cycle: '包月', status: '在售', items: [], desc: '', price: 0, validMonths: '', applicablePlans: ['PL1']
  }, o);
  S().addons.push(a);
  return a;
}

console.log('保底消费：赠送话费入账余额，不是话费减免；订购当月送一次，出账当月不重复，次月再送');
setup();
pushAddon({
  id: 'ABDGF', name: '保底100赠话费20', cat: '保底消费', minSpend: 100,
  giftFee: 20, giftData: 5, giftVoice: 100, ptsMonthly: 10
});
var opened = BSS.openAccount({ name: '赠费甲', phone: '138-0000-8501', planId: 'PL1', prepay: 800, levelId: 'LV1' });
var c = opened.cust;
var bal0 = c.balance;
BSS.orderAddon(c.id, 'ABDGF', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(Math.abs(c.balance - (bal0 + 20)) < 1e-6, '订购后余额增加赠送话费 20，现 ' + c.balance + '（订购前 ' + bal0 + '）');
assert(giftFeeTxns(c.id).length === 1, '订购产生 1 笔类型为「赠送」的话费流水');
assert(giftFeeTxns(c.id)[0].amount === 20, '赠送流水金额 20');
assert(waiveTxns(c.id).length === 0, '赠送话费不记「话费减免」流水');
assert(giftFeeBills(c.id).length === 1, '订购产生「赠送话费」账单');
assert(giftFeeBills(c.id)[0].total === 20, '赠送话费账单合计为入账 20，不是负数冲减');
assert((c.feeGifts || []).length === 1 && (c.feeGifts[0].amt === 20), '客户详情可看到赠送话费记录');
assert(BSS.baoDiGiftParts(BSS.byId(S().addons, 'ABDGF')).some(function (x) { return /话费/.test(x); }), '保底赠送摘要含话费');

var m1 = S().month;
BSS.runBilling();
var b1 = monthBill(c.id, m1);
var line1 = baodiLine(b1);
assert(!!line1, '消费不足保底时仍有「保底补差」');
assert(line1 && Math.abs(line1.amt - 61) < 1e-6, '赠送话费不计入消费，补差仍为 61，实际 ' + (line1 ? line1.amt : '-'));
assert(Math.abs(b1.total - 61) < 1e-6, '月末出账合计不被赠送话费冲减，仍为 61，实际 ' + (b1 && b1.total));
assert(!waiveLine(b1), '月末出账没有把赠送话费做成话费减免行');
assert(giftFeeTxns(c.id).length === 1, '订购当月出账不重复赠送话费');
c = BSS.byId(S().customers, c.id);
assert((c.feeGifts || []).length === 1, '出账后赠送话费记录仍在');

var m2 = S().month;
var balBeforeM2 = BSS.byId(S().customers, c.id).balance;
BSS.runBilling();
var b2 = monthBill(c.id, m2);
assert(!!b2, '第二月有月末出账');
assert(giftFeeTxns(c.id).length === 2, '第二月出账再赠送话费，累计 ' + giftFeeTxns(c.id).length);
c = BSS.byId(S().customers, c.id);
assert(c.balance > balBeforeM2 - (b2.total || 0) + 19, '第二月出账后余额含赠送 20（扣费后加回）');
assert(giftFeeBills(c.id).length === 2, '第二月另有「赠送话费」账单');

BSS.cancelAddon(c.id, 'ABDGF');
c = BSS.byId(S().customers, c.id);
assert(!(c.feeGifts || []).length, '退订后停止每月赠送话费记录');
var m3 = S().month;
var nGift = giftFeeTxns(c.id).length;
BSS.runBilling();
assert(giftFeeTxns(c.id).length === nGift, '退订后次月不再赠送话费');
assert(!baodiLine(monthBill(c.id, m3)), '退订后次月不再保底补差');

console.log('保底消费未填赠送话费：旧行为，不赠送、不入账');
setup();
pushAddon({
  id: 'ABDOLD', name: '保底100无赠费', cat: '保底消费', minSpend: 100,
  giftData: 5, ptsMonthly: 10
});
opened = BSS.openAccount({ name: '赠费乙', phone: '138-0000-8502', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
bal0 = c.balance;
BSS.orderAddon(c.id, 'ABDOLD', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(Math.abs(c.balance - bal0) < 1e-6, '未填赠送话费则订购不增加余额');
assert(giftFeeTxns(c.id).length === 0 && giftFeeBills(c.id).length === 0, '未填则无赠送话费流水/账单');
assert(!(c.feeGifts || []).length, '未填则无赠送话费记录');
m1 = S().month;
BSS.runBilling();
assert(giftFeeTxns(c.id).length === 0, '未填则出账也不赠送话费');
assert(baodiLine(monthBill(c.id, m1)) && Math.abs(baodiLine(monthBill(c.id, m1)).amt - 61) < 1e-6, '未填赠送话费时保底补差仍为 61');

console.log('下周期生效：未生效不赠送话费，生效当月才入账');
setup();
pushAddon({
  id: 'ABDGF', name: '保底100赠话费20', cat: '保底消费', minSpend: 100, giftFee: 20
});
opened = BSS.openAccount({ name: '赠费丙', phone: '138-0000-8503', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'ABDGF', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(giftFeeTxns(c.id).length === 0, '下周期未生效不赠送话费');
m1 = S().month;
BSS.runBilling();
assert(!baodiLine(monthBill(c.id, m1)), '预约未生效月份不出保底补差');
c = BSS.byId(S().customers, c.id);
assert((c.addons || []).some(function (x) { return x.aid === 'ABDGF'; }), '出账切月后预约包生效');
assert(giftFeeTxns(c.id).length === 1, '生效当月立即赠送话费');
assert(giftFeeBills(c.id).length === 1, '生效当月有赠送话费账单');

console.log('话费减免填了保底：原减免保留，同时按保底规则补差');
setup();
pushAddon({
  id: 'AWVBD', name: '减免50带保底100', cat: '话费减免', waiveAmt: 50, minSpend: 100, cycle: '包月'
});
opened = BSS.openAccount({ name: '减免保底甲', phone: '138-0000-8601', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'AWVBD', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(waiveTxns(c.id).length >= 1, '订购话费减免仍立即减免入账');
assert((c.waives || []).length >= 1, '有话费减免记录');
assert(giftFeeTxns(c.id).length === 0, '话费减免包的保底不是赠送话费');
assert(/保底/.test(BSS.addonSpec(BSS.byId(S().addons, 'AWVBD'))), '话费减免规格展示保底');
assert(BSS.addonHasBaoDi(BSS.byId(S().addons, 'AWVBD')), '填了保底的话费减免计入保底规则');
m1 = S().month;
BSS.runBilling();
b1 = monthBill(c.id, m1);
line1 = baodiLine(b1);
assert(!!line1, '话费减免包填了保底，消费不足时出「保底补差」');
assert(line1 && Math.abs(line1.amt - 61) < 1e-6, '补差按保底 100、本月消费 39 计算为 61，实际 ' + (line1 ? line1.amt : '-'));
assert(Math.abs(b1.total - 61) < 1e-6, '订购当月减免已在办理时入账，月末出账合计为补差 61，实际 ' + (b1 && b1.total));

var m2b = S().month;
BSS.runBilling();
b2 = monthBill(c.id, m2b);
assert(!!b2, '第二月有月末出账');
line1 = baodiLine(b2);
assert(!!line1, '第二月消费不足仍补差：' + (b2.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ')));
var wl = waiveLine(b2);
assert(!!wl, '第二月出账执行话费减免：' + (b2.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ')));
assert(wl && wl.amt < 0, '减免行为负数冲减账单');
assert(Math.abs(b2.total - 50) < 1e-6, '月租39+补差61-减免50=50，实际 ' + b2.total);

var m2c = S().month;
c = BSS.byId(S().customers, c.id);
BSS.simUsage(c.id, { data: 50, voice: 0, sms: 0, voiceIn: 0 });
BSS.runBilling();
var bReach = monthBill(c.id, m2c);
assert(!!bReach, '第三月有月末出账');
assert(!baodiLine(bReach), '达保底月份没有「保底补差」：' + (bReach.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ')));
assert(!!waiveLine(bReach), '达保底月份仍执行话费减免');

BSS.cancelAddon(c.id, 'AWVBD');
c = BSS.byId(S().customers, c.id);
m3 = S().month;
BSS.runBilling();
assert(!baodiLine(monthBill(c.id, m3)), '退订后次月不再保底补差');
assert(!waiveLine(monthBill(c.id, m3)), '退订后次月不再话费减免');

console.log('话费减免未填保底：旧行为，只减免、不补差');
setup();
pushAddon({
  id: 'AWVOLD', name: '仅减免50', cat: '话费减免', waiveAmt: 50, cycle: '包月'
});
opened = BSS.openAccount({ name: '减免乙', phone: '138-0000-8602', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'AWVOLD', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(waiveTxns(c.id).length >= 1, '未填保底仍立即减免');
assert(!BSS.addonHasBaoDi(BSS.byId(S().addons, 'AWVOLD')), '未填 minSpend 不计保底');
m1 = S().month;
BSS.runBilling();
b1 = monthBill(c.id, m1);
assert(!baodiLine(b1), '未填保底则月末不出补差：' + (b1 ? b1.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ') : ''));
assert(!!waiveLine(b1) || b1.total <= 0, '未填保底时仍按减免处理账单');

console.log('旧数据缺字段：保底无 giftFee、减免无 minSpend，行为不变');
setup();
var oldBd = pushAddon({ id: 'ABDOLD', name: '旧保底', cat: '保底消费', minSpend: 100 });
delete oldBd.giftFee;
var oldWv = pushAddon({ id: 'AWVOLD', name: '旧减免', cat: '话费减免', waiveAmt: 30 });
delete oldWv.minSpend;
opened = BSS.openAccount({ name: '旧数据', phone: '138-0000-8701', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'ABDOLD', [], null, 'now');
BSS.orderAddon(c.id, 'AWVOLD', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(giftFeeTxns(c.id).length === 0, '旧保底无 giftFee 不赠送话费');
assert(waiveTxns(c.id).length >= 1, '旧减免仍立即减免');
m1 = S().month;
BSS.runBilling();
b1 = monthBill(c.id, m1);
assert(!!baodiLine(b1), '旧保底仍补差');
assert((c.waives || []).length >= 1, '旧减免记录仍在，次月出账会继续减免');

console.log('话费减免残留 giftFee 字段也不走赠送话费（不是保底类别）');
setup();
pushAddon({
  id: 'AWVLEFTOVER', name: '减免残留赠费字段', cat: '话费减免', waiveAmt: 10, giftFee: 99, cycle: '包月'
});
opened = BSS.openAccount({ name: '残留', phone: '138-0000-8801', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'AWVLEFTOVER', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(BSS.addonFeeGifts(BSS.byId(S().addons, 'AWVLEFTOVER')).length === 0, '话费减免类别不产生赠送话费清单');
assert(giftFeeTxns(c.id).length === 0, '残留 giftFee 不会入账赠送话费');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
