#!/usr/bin/env node
'use strict';
/** 开户切换套餐时客户级别跟随当前套餐，不残留上一套餐的指定级别。 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,changePlan:changePlan,previewOpen:previewOpen,byId:byId,levelOf:levelOf,defaultLevel:defaultLevel,planLevelOf:planLevelOf,applyPlanLevel:applyPlanLevel};')(window, document, localStorage);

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
function lvEl() { return document.getElementById('o_lv'); }
function planEl() { return document.getElementById('o_plan'); }
function uiLv() { return lvEl().value; }

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push({ id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' });
  st.plans.push(
    {
      id: 'PLGOLD', name: '全球通5GA套餐（199月）', fee: 199, status: '在售', validity: '',
      levelId: 'LV3',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLSUB', name: '亲情副卡9元', fee: 9, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLSUBG', name: '副卡金卡9元', fee: 9, status: '在售', validity: '',
      levelId: 'LV3',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLSILVER', name: '银卡套餐', fee: 39, status: '在售', validity: '',
      levelId: 'LV2',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLNONE', name: '畅享39元', fee: 39, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    }
  );
  document.getElementById('o_prev');
  lvEl().value = BSS.defaultLevel().id;
  lvEl().disabled = false;
}

function pickPlan(id) {
  planEl().value = id;
  BSS.previewOpen();
}

function host() {
  return BSS.openAccount({ name: '主卡甲', phone: '138-0000-7001', planId: 'PLNONE', prepay: 800, levelId: 'LV1' }).cust;
}

console.log('开户先选金卡套餐再改成不指定级别的副卡套餐，客户级别不再是金卡');
setup();
var defId = BSS.defaultLevel().id;
assert(defId === 'LV1', '开户默认客户级别是级别列表第一项 普通客户');
pickPlan('PLGOLD');
assert(uiLv() === 'LV3', '选金卡套餐后界面显示全球通金卡');
assert(lvEl().disabled === true, '指定级别的套餐不可另选客户级别');
pickPlan('PLSUB');
assert(uiLv() === defId, '改成不指定级别的副卡套餐后回到默认普通客户，现 ' + uiLv());
assert(lvEl().disabled === false, '不指定级别时可手动选择');
assert(uiLv() !== 'LV3', '不再残留金卡');

console.log('再改回金卡套餐又显示金卡');
pickPlan('PLGOLD');
assert(uiLv() === 'LV3', '改回金卡套餐后再次显示全球通金卡');
assert(lvEl().disabled === true, '金卡套餐再次禁用级别下拉');

console.log('新套餐若指定其他级别则显示那个级别');
pickPlan('PLSILVER');
assert(uiLv() === 'LV2', '改成银卡套餐后显示全球通银卡');
assert(lvEl().disabled === true, '银卡套餐禁用级别下拉');

console.log('副卡套餐本身指定了会员级别则显示该级别，不一律清成默认');
pickPlan('PLGOLD');
pickPlan('PLSUBG');
assert(uiLv() === 'LV3', '指定金卡的副卡套餐仍显示全球通金卡');
assert(lvEl().disabled === true, '指定级别的副卡套餐不可另选');

console.log('确认开户后保存的级别与界面一致');
setup();
var h = host();
pickPlan('PLGOLD');
pickPlan('PLSUB');
assert(uiLv() === 'LV1', '提交前界面为普通客户');
var rSub = BSS.openAccount({
  name: '副卡乙', phone: '138-0000-7002', planId: planEl().value, prepay: 200,
  levelId: uiLv(), mainCid: h.id
});
assert(BSS.levelOf(rSub.cust).id === uiLv(), '副卡开户保存级别与界面一致：' + BSS.levelOf(rSub.cust).name);
assert(BSS.levelOf(rSub.cust).id === 'LV1', '不指定级别的副卡套餐开户为普通客户，不是金卡');

setup();
h = host();
pickPlan('PLGOLD');
assert(uiLv() === 'LV3', '提交前界面为全球通金卡');
var rGold = BSS.openAccount({
  name: '金卡丙', phone: '138-0000-7003', planId: planEl().value, prepay: 800, levelId: uiLv()
});
assert(BSS.levelOf(rGold.cust).id === uiLv(), '金卡套餐开户保存级别与界面一致');
assert(BSS.levelOf(rGold.cust).id === 'LV3', '保存为全球通金卡');

setup();
h = host();
pickPlan('PLGOLD');
pickPlan('PLSUBG');
assert(uiLv() === 'LV3', '指定金卡的副卡套餐提交前仍是金卡');
var rSubG = BSS.openAccount({
  name: '副卡金', phone: '138-0000-7004', planId: planEl().value, prepay: 200,
  levelId: uiLv(), mainCid: h.id
});
assert(BSS.levelOf(rSubG.cust).id === 'LV3', '指定金卡的副卡套餐开户保存为全球通金卡');

console.log('手动选择在不指定级别的套餐上仍然可用');
setup();
h = host();
pickPlan('PLGOLD');
pickPlan('PLSUB');
assert(lvEl().disabled === false, '副卡无指定级别时下拉可用');
lvEl().value = 'LV2';
assert(uiLv() === 'LV2', '可手动改成全球通银卡');
var rMan = BSS.openAccount({
  name: '手选丁', phone: '138-0000-7005', planId: planEl().value, prepay: 200,
  levelId: uiLv(), mainCid: h.id
});
assert(BSS.levelOf(rMan.cust).id === 'LV2', '手动选择银卡后开户保存为全球通银卡');
pickPlan('PLNONE');
assert(uiLv() === 'LV1', '再换到另一个不指定级别的套餐，手动选择被重置为默认');
assert(lvEl().disabled === false, '仍可手动选择');
lvEl().value = 'LV3';
var rMan2 = BSS.openAccount({
  name: '手选戊', phone: '138-0000-7006', planId: planEl().value, prepay: 800, levelId: uiLv()
});
assert(BSS.levelOf(rMan2.cust).id === 'LV3', '不指定级别套餐上手选金卡后保存为金卡');

console.log('变更套餐：新套餐不指定级别时保持已开户客户原级别（既有规则，本次不改）');
setup();
var g = BSS.openAccount({ name: '在网己', phone: '138-0000-7007', planId: 'PLGOLD', prepay: 800, levelId: 'LV1' }).cust;
assert(BSS.levelOf(g).id === 'LV3', '已开户客户为金卡');
BSS.changePlan(g.id, 'PLNONE');
assert(g.planId === 'PLNONE', '已变更到不指定级别套餐');
assert(BSS.levelOf(g).id === 'LV3', '变更后仍保持金卡（applyPlanLevel 不改）');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
