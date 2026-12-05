#!/usr/bin/env node
'use strict';
/** Headless checks for 保底消费: 补差, monthly gifts, and 退订. */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,quota:quota,byId:byId,levelOf:levelOf,simUsage:simUsage,addonCat:addonCat,activeAddons:activeAddons,num:num,r2:r2};')(window, document, localStorage);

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
function baodiLine(bill) {
  return bill && (bill.items || []).filter(function (i) { return String(i.name).indexOf('保底补差') >= 0; })[0];
}
function giftPts(cid, name) {
  return (S().pointLogs || []).filter(function (p) {
    return p.cid === cid && String(p.reason || '').indexOf('赠送积分') >= 0 && String(p.reason).indexOf(name) >= 0;
  });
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
  st.addons = (st.addons || []).filter(function (a) { return a.id !== 'ABDTEST'; });
  st.addons.push({
    id: 'ABDTEST', name: '保底消费100元回馈包', cat: '保底消费', price: 0, cycle: '包月',
    status: '在售', items: [], desc: '测试保底', minSpend: 100, giftLevelId: 'LV2',
    giftData: 5, giftVoice: 200, ptsMonthly: 80, validMonths: '', applicablePlans: ['PL1']
  });
}

console.log('保底消费 < 保底 → 补差；赠送；>= 保底 不补差；退订后停止');
setup();
var st = S();
var opened = BSS.openAccount({ name: '保底甲', phone: '138-0000-8001', planId: 'PL1', prepay: 800, levelId: 'LV1' });
var c = opened.cust;
assert(c.levelId === 'LV1', '开户默认为普通客户');
BSS.orderAddon(c.id, 'ABDTEST', [], null, 'now');
c = BSS.byId(S().customers, c.id);
var q = BSS.quota(c);
assert(q.data === 15, '订购后额度含套餐10GB + 赠送流量5GB，现 ' + q.data);
assert(q.voice === 200, '订购后额度含赠送通话200分钟，现 ' + q.voice);
assert(giftPts(c.id, '保底消费100元回馈包').length === 1, '订购当月立即赠送积分一次');
assert(giftPts(c.id, '保底消费100元回馈包')[0].delta === 80, '订购赠送 80 积分');
assert(BSS.levelOf(c).id === 'LV2', '订购后赠送会员级别（银卡）');

var m1 = S().month;
var r1 = BSS.runBilling();
var b1 = monthBill(c.id, m1);
var line1 = baodiLine(b1);
assert(!!line1, '消费不足保底时账单有「保底补差」行：' + (b1 ? b1.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ') : '无月末账单'));
assert(line1 && Math.abs(line1.amt - 61) < 1e-6, '开户已收月租39，补差应为 61，实际 ' + (line1 ? line1.amt : '-'));
assert(line1 && line1.name.indexOf('保底 ¥100.00') >= 0 && line1.name.indexOf('本月消费 ¥39.00') >= 0, '补差行写明保底与本月消费：' + (line1 ? line1.name : ''));
assert(Math.abs(b1.total - 61) < 1e-6, '该月月末账单合计为补差 61（月租已在开户收取），实际 ' + (b1 && b1.total));
assert(giftPts(c.id, '保底消费100元回馈包').length === 1, '订购当月出账不再重复赠送积分');
c = BSS.byId(S().customers, c.id);
q = BSS.quota(c);
assert(q.data === 15 && q.voice === 200, '出账后仍订购中，下月额度继续含赠送流量/通话');
assert(BSS.levelOf(c).id === 'LV2', '出账后仍保持赠送的会员级别');

var m2 = S().month;
c = BSS.byId(S().customers, c.id);
BSS.simUsage(c.id, { data: 50, voice: 0, sms: 0, voiceIn: 0 });
BSS.runBilling();
var b2 = monthBill(c.id, m2);
assert(!!b2, '第二月有月末出账账单');
assert(!baodiLine(b2), '消费已达保底时账单没有「保底补差」：' + (b2 ? b2.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ') : ''));
assert(b2.total >= 100, '达保底月份账单合计 ≥ 100，实际 ' + (b2 && b2.total));
assert(giftPts(c.id, '保底消费100元回馈包').length === 2, '第二月出账再赠送积分，累计 ' + giftPts(c.id, '保底消费100元回馈包').length);
c = BSS.byId(S().customers, c.id);
assert(BSS.quota(c).data === 15, '未退订则继续赠送流量额度');

BSS.cancelAddon(c.id, 'ABDTEST');
c = BSS.byId(S().customers, c.id);
assert(BSS.quota(c).data === 10, '退订后当月额度不再含赠送流量，现 ' + BSS.quota(c).data);
assert(BSS.quota(c).voice === 0, '退订后当月额度不再含赠送通话');
assert(!(c.ptGifts || []).some(function (w) { return w.aid === 'ABDTEST'; }), '退订后停止每月赠送积分记录');

var m3 = S().month;
var ptsBefore = giftPts(c.id, '保底消费100元回馈包').length;
BSS.runBilling();
var b3 = monthBill(c.id, m3);
assert(!baodiLine(b3), '退订后次月不再收取保底补差：' + (b3 ? b3.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ') : ''));
assert(giftPts(c.id, '保底消费100元回馈包').length === ptsBefore, '退订后次月不再赠送该包积分');
c = BSS.byId(S().customers, c.id);
assert(BSS.quota(c).data === 10, '退订后次月额度不含赠送流量');
assert(BSS.levelOf(c).id !== 'LV2', '退订后出账不再用保底赠送级别托底，现 ' + BSS.levelOf(c).name);

console.log('下周期生效：本月不出保底，生效月才补差/赠送');
setup();
opened = BSS.openAccount({ name: '保底乙', phone: '138-0000-8002', planId: 'PL1', prepay: 800, levelId: 'LV1' });
c = opened.cust;
BSS.orderAddon(c.id, 'ABDTEST', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(!(c.addons || []).some(function (x) { return x.aid === 'ABDTEST'; }), '下周期订购本月未生效');
assert((c.pendingAddons || []).some(function (p) { return p.aid === 'ABDTEST'; }), '已预约下周期生效');
assert(BSS.quota(c).data === 10, '未生效不赠送流量');
assert(giftPts(c.id, '保底消费100元回馈包').length === 0, '未生效不赠送积分');
assert(BSS.levelOf(c).id === 'LV1', '未生效不赠送会员级别');
m1 = S().month;
BSS.runBilling();
b1 = monthBill(c.id, m1);
assert(!baodiLine(b1), '预约未生效的月份不出保底补差');
c = BSS.byId(S().customers, c.id);
assert((c.addons || []).some(function (x) { return x.aid === 'ABDTEST'; }), '出账切月后预约包生效');
assert(BSS.quota(c).data === 15, '生效后赠送流量计入额度');
assert(giftPts(c.id, '保底消费100元回馈包').length === 1, '生效当月赠送积分');
assert(BSS.levelOf(c).id === 'LV2', '生效后赠送会员级别');
m2 = S().month;
BSS.runBilling();
b2 = monthBill(c.id, m2);
line1 = baodiLine(b2);
assert(!!line1, '生效后的月末出账出现保底补差');
assert(line1 && Math.abs(line1.amt - 61) < 1e-6, '生效月月租39，补差61，实际 ' + (line1 ? line1.amt : '-'));

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
