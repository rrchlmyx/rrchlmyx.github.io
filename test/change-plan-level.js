#!/usr/bin/env node
'use strict';
/** 已开户客户变更套餐：无指定级别→默认普通客户；有指定级别→该级别（含降级）。 */
var fs = require('fs');
var path = require('path');

var store = {};
function el() {
  return {
    textContent: '', innerHTML: '', value: '', style: {}, checked: false, disabled: false,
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,changePlan:changePlan,schedulePlan:schedulePlan,cancelPendingPlan:cancelPendingPlan,applyPendingPlans:applyPendingPlans,previewOpen:previewOpen,byId:byId,levelOf:levelOf,defaultLevel:defaultLevel,planLevelOf:planLevelOf,applyPlanLevel:applyPlanLevel,applyChangePlanLevel:applyChangePlanLevel,undoOrder:undoOrder,grantBaoDiLevel:grantBaoDiLevel,orderAddon:orderAddon};')(window, document, localStorage);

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
function cust(id) { return BSS.byId(S().customers, id); }
function lv(c) { return BSS.levelOf(c); }
function lastPlanLog(cid) {
  return (S().logs || []).filter(function (l) {
    return l.cid === cid && l.type === '变更套餐' && l.undo && !l.undone;
  })[0];
}

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push({ id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' });
  st.plans.push(
    {
      id: 'PL0', name: '无级别套餐', fee: 10, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PL1', name: '银卡套餐', fee: 39, status: '在售', validity: '',
      levelId: 'LV2',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PL3', name: '金卡套餐', fee: 99, status: '在售', validity: '',
      levelId: 'LV3',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    }
  );
}

console.log('立即变更：金卡客户改到没有赠送级别的套餐后变成普通客户');
setup();
var o = BSS.openAccount({ name: '立即甲', phone: '138-0000-9201', planId: 'PL3', prepay: 800, levelId: 'LV1' });
assert(lv(o.cust).id === 'LV3', '开户金卡套餐为全球通金卡');
BSS.changePlan(o.cust.id, 'PL0');
assert(lv(cust(o.cust.id)).id === 'LV1', '立即变更到无指定级别套餐后为普通客户，现 ' + lv(cust(o.cust.id)).name);

console.log('立即变更：有赠送级别则变成该级别，包括降级');
setup();
o = BSS.openAccount({ name: '立即乙', phone: '138-0000-9202', planId: 'PL3', prepay: 800, levelId: 'LV1' });
BSS.changePlan(o.cust.id, 'PL1');
assert(lv(cust(o.cust.id)).id === 'LV2', '金卡改到银卡套餐后降为全球通银卡');
BSS.changePlan(cust(o.cust.id).id, 'PL3');
assert(lv(cust(o.cust.id)).id === 'LV3', '银卡改回金卡套餐后升为全球通金卡');

console.log('下周期预约：生效前级别不变，生效后按规则变');
setup();
o = BSS.openAccount({ name: '预约丙', phone: '138-0000-9203', planId: 'PL3', prepay: 800, levelId: 'LV1' });
var pend = BSS.schedulePlan(o.cust.id, 'PL0');
assert(lv(cust(o.cust.id)).id === 'LV3', '预约无级别套餐后、生效前仍为金卡');
assert(cust(o.cust.id).planId === 'PL3', '生效前当前套餐仍是金卡套餐');
BSS.applyPendingPlans('测试生效', pend.effDate);
assert(cust(o.cust.id).planId === 'PL0', '预约生效后套餐已换成无级别套餐');
assert(lv(cust(o.cust.id)).id === 'LV1', '预约生效后级别变为普通客户');

setup();
o = BSS.openAccount({ name: '预约丁', phone: '138-0000-9204', planId: 'PL3', prepay: 800, levelId: 'LV1' });
pend = BSS.schedulePlan(o.cust.id, 'PL1');
assert(lv(cust(o.cust.id)).id === 'LV3', '预约银卡套餐后、生效前仍为金卡');
BSS.applyPendingPlans('测试生效', pend.effDate);
assert(lv(cust(o.cust.id)).id === 'LV2', '预约银卡套餐生效后降为全球通银卡');

console.log('取消预约不改级别');
setup();
o = BSS.openAccount({ name: '取消戊', phone: '138-0000-9205', planId: 'PL3', prepay: 800, levelId: 'LV1' });
BSS.schedulePlan(o.cust.id, 'PL0');
BSS.cancelPendingPlan(o.cust.id);
assert(lv(cust(o.cust.id)).id === 'LV3', '取消预约后仍为金卡');
assert(cust(o.cust.id).planId === 'PL3', '取消预约后套餐未变');

console.log('撤单恢复变更前的级别');
setup();
o = BSS.openAccount({ name: '撤单己', phone: '138-0000-9206', planId: 'PL3', prepay: 800, levelId: 'LV1' });
BSS.changePlan(o.cust.id, 'PL0');
assert(lv(cust(o.cust.id)).id === 'LV1', '变更后为普通客户');
var log = lastPlanLog(o.cust.id);
assert(!!log, '变更套餐记录可撤单');
BSS.undoOrder(log.no);
assert(cust(o.cust.id).planId === 'PL3', '撤单后套餐回到金卡套餐');
assert(lv(cust(o.cust.id)).id === 'LV3', '撤单后级别恢复全球通金卡');

console.log('开户：不指定级别的套餐仍按开户所选级别，不受变更规则影响');
setup();
o = BSS.openAccount({ name: '开户庚', phone: '138-0000-9207', planId: 'PL0', prepay: 800, levelId: 'LV2' });
assert(lv(o.cust).id === 'LV2', '开户无级别套餐并手选银卡，保存为全球通银卡');

console.log('开户窗口切换套餐修复仍在');
setup();
document.getElementById('o_prev');
var lvEl = document.getElementById('o_lv');
var planEl = document.getElementById('o_plan');
lvEl.value = 'LV1';
planEl.value = 'PL3';
BSS.previewOpen();
assert(lvEl.value === 'LV3', '开户选金卡套餐后界面为金卡');
planEl.value = 'PL0';
BSS.previewOpen();
assert(lvEl.value === 'LV1' && lvEl.disabled === false, '开户改到无级别套餐后回到默认可手选');

console.log('保底赠送不在变更当时覆盖：变更到无级别套餐先变成普通客户');
setup();
S().addons.push({
  id: 'ABDLV', name: '保底赠银卡', cat: '保底消费', price: 0, cycle: '包月', status: '在售',
  items: [], desc: '', minSpend: 50, giftLevelId: 'LV2', giftData: '', giftVoice: '', ptsMonthly: 0,
  validMonths: '', applicablePlans: ['PL0', 'PL1', 'PL3']
});
o = BSS.openAccount({ name: '保底辛', phone: '138-0000-9208', planId: 'PL3', prepay: 800, levelId: 'LV1' });
BSS.orderAddon(o.cust.id, 'ABDLV', [], null, 'now');
assert(lv(cust(o.cust.id)).id === 'LV3', '金卡客户订保底银卡仍为金卡（保底只升不降）');
BSS.changePlan(o.cust.id, 'PL0');
assert(lv(cust(o.cust.id)).id === 'LV1', '变更当时仍按套餐规则变成普通客户，保底不立刻改回');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
