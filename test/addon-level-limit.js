#!/usr/bin/env node
'use strict';
/** Headless checks for 可选包：适用客户级别 + 每客户办理次数（含滚动月窗口）. */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,cancelPendingAddon:cancelPendingAddon,runBilling:runBilling,quota:quota,byId:byId,levelOf:levelOf,changeLevel:changeLevel,simUsage:simUsage,addonCat:addonCat,activeAddons:activeAddons,num:num,r2:r2,addonLevelOk:addonLevelOk,addonLimitOk:addonLimitOk,addonTimesUsed:addonTimesUsed,addonCustOk:addonCustOk,addonLimitWhy:addonLimitWhy,genAddons:genAddons,hasPendingAddon:hasPendingAddon,adHasActive:adHasActive};')(window, document, localStorage);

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
function visibleGen(c) {
  return BSS.genAddons().filter(function (a) {
    return !BSS.adHasActive(c, a.id) && !BSS.hasPendingAddon(c, a.id) && BSS.addonCustOk(a, c) &&
      (BSS.addonCat(a) !== '专项减免' || BSS.adHasActive(c, a.targetAid) || BSS.hasPendingAddon(c, a.targetAid));
  });
}
function seen(c, id) {
  return visibleGen(c).some(function (a) { return a.id === id; });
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
    return ['ALV', 'ALVALL', 'ACAP', 'AWIN', 'AOLD', 'ABDTEST', 'ANEXT'].indexOf(a.id) < 0;
  });
}

function pushAddon(o) {
  var st = S();
  var a = Object.assign({
    cycle: '包月', status: '在售', items: [{ pid: 'P1', qty: 1 }], desc: '',
    cat: '通用', price: 0, validMonths: '', applicablePlans: ['PL1']
  }, o);
  st.addons.push(a);
  return a;
}

function openCust(name, phone, levelId) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PL1', prepay: 800, levelId: levelId }).cust;
}

console.log('适用客户级别：未勾选不限制；勾选后仅匹配级别可见可订；保底赠送级别后可见');
setup();
pushAddon({ id: 'ALVALL', name: '无级别限制包' });
pushAddon({ id: 'ALV', name: '仅银卡可见包', levels: ['LV2'] });
var c1 = openCust('级别甲', '138-0000-8101', 'LV1');
var c2 = openCust('级别乙', '138-0000-8102', 'LV2');
var aLv = BSS.byId(S().addons, 'ALV');
var aAll = BSS.byId(S().addons, 'ALVALL');
assert(BSS.addonLevelOk(aAll, c1) && BSS.addonLevelOk(aAll, c2), '未勾选级别时各级别都可通过级别校验');
assert(seen(c1, 'ALVALL') && seen(c2, 'ALVALL'), '未勾选级别时各级别客户都能看到该包');
assert(!BSS.addonLevelOk(aLv, c1), '普通客户级别不在勾选集合中');
assert(BSS.addonLevelOk(aLv, c2), '银卡客户级别在勾选集合中');
assert(!seen(c1, 'ALV'), '普通客户看不到仅银卡可选包');
assert(seen(c2, 'ALV'), '银卡客户看得到仅银卡可选包');
throws(function () { BSS.orderAddon(c1.id, 'ALV', [], null, 'now'); }, /级别/, '普通客户订购仅银卡包被拒绝');
BSS.orderAddon(c2.id, 'ALV', [], null, 'now');
c2 = BSS.byId(S().customers, c2.id);
assert(BSS.adHasActive(c2, 'ALV'), '银卡客户可以订购仅银卡包');

console.log('级别跟随当前级别（升级后可见；保底赠送级别后可见）');
setup();
pushAddon({ id: 'ALV', name: '仅银卡可见包', levels: ['LV2'] });
pushAddon({
  id: 'ABDTEST', name: '保底消费100元回馈包', cat: '保底消费', price: 0, cycle: '包月',
  status: '在售', items: [], desc: '测试保底', minSpend: 100, giftLevelId: 'LV2',
  giftData: 5, giftVoice: 200, ptsMonthly: 80, validMonths: '', applicablePlans: ['PL1']
});
c1 = openCust('级别丙', '138-0000-8103', 'LV1');
assert(!seen(c1, 'ALV'), '升级前看不到银卡包');
BSS.changeLevel(c1.id, 'LV2', '测试升级');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.levelOf(c1).id === 'LV2', '手动升级为银卡');
assert(seen(c1, 'ALV'), '升级后看得到银卡包');
BSS.changeLevel(c1.id, 'LV1', '测试降级');
c1 = BSS.byId(S().customers, c1.id);
assert(!seen(c1, 'ALV'), '降级后重新看不到');
BSS.orderAddon(c1.id, 'ABDTEST', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.levelOf(c1).id === 'LV2', '订购保底后赠送银卡级别');
assert(seen(c1, 'ALV'), '保底赠送银卡后看得到仅银卡包');
BSS.orderAddon(c1.id, 'ALV', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.adHasActive(c1, 'ALV'), '保底赠送级别后可以订购');

console.log('终身办理次数：退订后再订仍计数；达到上限不可再订');
setup();
pushAddon({ id: 'ACAP', name: '终身限一次包', maxTimes: 1 });
c1 = openCust('次数甲', '138-0000-8201', 'LV1');
var aCap = BSS.byId(S().addons, 'ACAP');
assert(BSS.addonLimitOk(aCap, c1), '未办理时未达上限');
assert(seen(c1, 'ACAP'), '未达上限时可见');
BSS.orderAddon(c1.id, 'ACAP', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.addonTimesUsed(aCap, c1) === 1, '立即生效订购计 1 次');
BSS.cancelAddon(c1.id, 'ACAP');
c1 = BSS.byId(S().customers, c1.id);
assert(!BSS.adHasActive(c1, 'ACAP'), '已退订');
assert(BSS.addonTimesUsed(aCap, c1) === 1, '退订后办理次数仍为 1');
assert(!BSS.addonLimitOk(aCap, c1), '退订后再订仍达终身上限');
assert(/已达办理次数上限/.test(BSS.addonLimitWhy(aCap, c1)), '给出已达办理次数上限原因：' + BSS.addonLimitWhy(aCap, c1));
assert(seen(c1, 'ACAP'), '达上限后若其他条件满足仍可见（带原因，不因级别/套餐隐藏）');
throws(function () { BSS.orderAddon(c1.id, 'ACAP', [], null, 'now'); }, /已达办理次数上限/, '达终身上限后不能再订');

console.log('滚动 N 个月窗口：窗口内计次，滑出窗口后可再订');
setup();
pushAddon({ id: 'AWIN', name: '两月内限一次包', maxTimes: 1, limitMonths: 2 });
c1 = openCust('次数乙', '138-0000-8202', 'LV1');
var aWin = BSS.byId(S().addons, 'AWIN');
var m0 = S().month;
BSS.orderAddon(c1.id, 'AWIN', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
BSS.cancelAddon(c1.id, 'AWIN');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.addonTimesUsed(aWin, c1) === 1, '订购当月窗口内计 1 次');
throws(function () { BSS.orderAddon(c1.id, 'AWIN', [], null, 'now'); }, /已达办理次数上限/, '同一窗口内不能再订');
BSS.runBilling();
c1 = BSS.byId(S().customers, c1.id);
assert(S().month !== m0, '出账后账期前进');
assert(!BSS.addonLimitOk(aWin, c1), '次月仍落在 2 个月窗口内，不可再订');
BSS.runBilling();
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.addonLimitOk(aWin, c1), '再过一个月后原订购滑出窗口，可再订');
BSS.orderAddon(c1.id, 'AWIN', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.adHasActive(c1, 'AWIN'), '窗口滑出后再次订购成功');

console.log('下周期生效：成功办理即计数；未生效退订不计数；生效后的退订仍计数');
setup();
pushAddon({ id: 'ANEXT', name: '下周期限一次包', maxTimes: 1 });
c1 = openCust('次数丙', '138-0000-8203', 'LV1');
var aNext = BSS.byId(S().addons, 'ANEXT');
var p = BSS.orderAddon(c1.id, 'ANEXT', [], null, 'next');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.hasPendingAddon(c1, 'ANEXT'), '已预约下周期');
assert(BSS.addonTimesUsed(aNext, c1) === 1, '下周期办理成功即计 1 次');
BSS.cancelPendingAddon(c1.id, p.id);
c1 = BSS.byId(S().customers, c1.id);
assert(!BSS.hasPendingAddon(c1, 'ANEXT'), '未生效退订后预约取消');
assert(BSS.addonTimesUsed(aNext, c1) === 0, '未生效即退订不计入办理次数');
BSS.orderAddon(c1.id, 'ANEXT', [], null, 'next');
c1 = BSS.byId(S().customers, c1.id);
BSS.runBilling();
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.adHasActive(c1, 'ANEXT'), '出账后预约包生效');
assert(BSS.addonTimesUsed(aNext, c1) === 1, '生效不会把同一次办理再计一次，仍为 1');
BSS.cancelAddon(c1.id, 'ANEXT');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.addonTimesUsed(aNext, c1) === 1, '生效后退订仍计数');
throws(function () { BSS.orderAddon(c1.id, 'ANEXT', [], null, 'now'); }, /已达办理次数上限/, '下周期成功办理后达上限不能再订');

console.log('旧可选包缺少新字段：无级别限制、无次数限制，仍可订购');
setup();
pushAddon({ id: 'AOLD', name: '旧数据可选包' });
var old = BSS.byId(S().addons, 'AOLD');
delete old.levels;
delete old.maxTimes;
delete old.limitMonths;
c1 = openCust('旧包客户', '138-0000-8301', 'LV1');
c2 = openCust('旧包银卡', '138-0000-8302', 'LV3');
assert(BSS.addonLevelOk(old, c1) && BSS.addonLevelOk(old, c2), '缺 levels 字段时不限制级别');
assert(BSS.addonLimitOk(old, c1), '缺 maxTimes 字段时不限制次数');
assert(seen(c1, 'AOLD') && seen(c2, 'AOLD'), '旧包对各级别客户均可见');
BSS.orderAddon(c1.id, 'AOLD', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
BSS.cancelAddon(c1.id, 'AOLD');
BSS.orderAddon(c1.id, 'AOLD', [], null, 'now');
c1 = BSS.byId(S().customers, c1.id);
assert(BSS.adHasActive(c1, 'AOLD'), '旧包退订后可再次订购');

console.log('级别限制与限定客户订购、适用套餐同时生效（AND）');
setup();
pushAddon({ id: 'ALV', name: '银卡且限定客户包', levels: ['LV2'], restrictCust: true, allowCusts: [] });
c1 = openCust('交叉甲', '138-0000-8401', 'LV2');
c2 = openCust('交叉乙', '138-0000-8402', 'LV1');
aLv = BSS.byId(S().addons, 'ALV');
aLv.allowCusts = [c1.id];
assert(!seen(c2, 'ALV'), '级别不符时即使未看授权也不显示');
assert(seen(c1, 'ALV'), '级别匹配且已授权的客户可见');
aLv.allowCusts = [];
assert(!seen(c1, 'ALV'), '级别匹配但未授权时不显示');
aLv.restrictCust = false;
aLv.applicablePlans = ['NOPE'];
assert(!seen(c1, 'ALV'), '级别匹配但套餐不适用时不显示');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
