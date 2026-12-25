#!/usr/bin/env node
'use strict';
/** 话费减免无限额度可选包 + 设置信用额度无限选项：欠费不停机，不减免账单 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,byId:byId,addonCat:addonCat,ADDON_CATS:ADDON_CATS,setCredit:setCredit,setStatus:setStatus,checkCredit:checkCredit,overCredit:overCredit,hasInfCredit:hasInfCredit,creditText:creditText,availText:availText,creditListHtml:creditListHtml,creditOf:creditOf,genAddonLabel:genAddonLabel,addonSpec:addonSpec,addonWaives:addonWaives,activeAddons:activeAddons,isInfAddon:isInfAddon,num:num,r2:r2};')(window, document, localStorage);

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
function logs(cid, type) {
  return (S().logs || []).filter(function (l) { return l.cid === cid && (!type || l.type === type); });
}
function waiveTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '话费减免'; });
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
  (st.addons || []).forEach(function (a) {
    if (!Array.isArray(a.applicablePlans) || a.applicablePlans.indexOf('PL1') < 0) {
      a.applicablePlans = (a.applicablePlans || []).concat(['PL1']);
    }
  });
}

function pushAddon(o) {
  var a = Object.assign({
    cycle: '包月', status: '在售', items: [], desc: '', price: 0, validMonths: '', applicablePlans: ['PL1']
  }, o);
  S().addons.push(a);
  return a;
}

function cust(id) { return BSS.byId(S().customers, id); }

console.log('类别「话费减免无限额度」可新建，规格显示无限额度且不减免账单');
setup();
assert(BSS.ADDON_CATS.indexOf('话费减免无限额度') >= 0, 'ADDON_CATS 含「话费减免无限额度」');
assert(S().addons.some(function (a) { return a.cat === '话费减免无限额度'; }), '默认有示例无限额度可选包');
var made = pushAddon({ id: 'AINF2', name: '自定义无限额度包', cat: '话费减免无限额度' });
assert(BSS.addonCat(made) === '话费减免无限额度', 'addonCat 识别新类别');
assert(BSS.isInfAddon(made), 'isInfAddon 为真');
assert(BSS.addonWaives(made).length === 0, '无限额度包不产生话费减免清单');
assert(/无限额度/.test(BSS.addonSpec(made)) && !/减免 ¥/.test(BSS.addonSpec(made)), '规格写无限额度，不写每月减免金额');
assert(/无限额度/.test(BSS.genAddonLabel(made)), '订购列表标签含无限额度');

console.log('设置信用额度无限选项：大额欠费仍在网，显示为「无限额度」不是很大的数字');
setup();
var o1 = BSS.openAccount({ name: '额度甲', phone: '138-0000-8601', planId: 'PL1', prepay: 100, credit: 50, levelId: 'LV1' });
var c1 = o1.cust;
assert(c1.status === '在网', '开户后在网');
BSS.setCredit(c1.id, 50, '', true);
c1 = cust(c1.id);
assert(c1.creditInf === true, '已勾选无限额度');
assert(BSS.hasInfCredit(c1), 'hasInfCredit 为真');
assert(BSS.creditText(c1).indexOf('无限额度') >= 0, 'creditText 含无限额度：' + BSS.creditText(c1));
assert(!/\d{5,}/.test(BSS.creditText(c1)), 'creditText 不含很大的数字');
assert(BSS.availText(c1) === '无限额度', '可用额度显示无限额度');
assert(/无限额度/.test(BSS.creditListHtml(c1)), '客户列表单元格显示无限额度');
c1.balance = -9999;
assert(!BSS.overCredit(c1), '无限额度下 -9999 不算超出');
assert(BSS.checkCredit('测') === 0, '信用额度检查不停机');
c1 = cust(c1.id);
assert(c1.status === '在网', '大额欠费仍在网');
var rBill = BSS.runBilling();
c1 = cust(c1.id);
assert(c1.status === '在网', '出账后大额欠费仍在网，未欠费停机');
assert(c1.balance < -50, '出账后余额仍为很大的负数：' + c1.balance);
assert(logs(c1.id, '信用额度').some(function (l) { return /无限额度/.test(l.desc); }), '受理记录能看到无限额度');
assert(logs(c1.id, '停机').filter(function (l) { return /欠费停机/.test(l.desc); }).length === 0, '无限额度期间没有自动欠费停机记录');

console.log('取消无限额度后，欠费超出信用额度则欠费停机');
BSS.setCredit(c1.id, 50, '', false);
c1 = cust(c1.id);
assert(!c1.creditInf, '已取消无限额度勾选');
assert(!BSS.hasInfCredit(c1), 'hasInfCredit 为假');
assert(c1.status === '欠费停机', '取消后欠费超出 50 元额度，转为欠费停机');
assert(BSS.creditText(c1).indexOf('无限额度') < 0, '取消后 creditText 不再显示无限额度：' + BSS.creditText(c1));

console.log('开户时勾选无限额度，首月扣费欠费仍在网');
setup();
var o2 = BSS.openAccount({ name: '开户无限', phone: '138-0000-8602', planId: 'PL1', prepay: 0, creditInf: true, levelId: 'LV1' });
var c2 = o2.cust;
assert(c2.creditInf === true, '开户写入 creditInf');
assert(c2.status === '在网', '预存 0 扣月租后仍在网（无限额度）');
assert(c2.balance < 0, '余额为负：' + c2.balance);
assert(/无限额度/.test(logs(c2.id, '开户')[0] && logs(c2.id, '开户')[0].desc || ''), '开户受理记录含无限额度');

console.log('订购话费减免无限额度可选包：不减免话费，欠费不停机；退订后恢复停机规则');
setup();
pushAddon({ id: 'AINFX', name: '无限额度体验包', cat: '话费减免无限额度' });
var o3 = BSS.openAccount({ name: '包用户', phone: '138-0000-8603', planId: 'PL1', prepay: 100, credit: 20, levelId: 'LV1' });
var c3 = o3.cust;
BSS.orderAddon(c3.id, 'AINFX', [], null, 'now');
c3 = cust(c3.id);
assert(BSS.hasInfCredit(c3), '订购后无限额度生效');
assert(BSS.activeAddons(c3).some(function (x) { return x.aid === 'AINFX'; }), '可选包生效中');
assert(waiveTxns(c3.id).length === 0, '订购无限额度包不产生话费减免流水');
assert(!(c3.waives && c3.waives.length), '不写入 waives');
c3.balance = -8888;
assert(c3.status === '在网' && !BSS.overCredit(c3), '订购后大额欠费仍在网');
BSS.runBilling();
c3 = cust(c3.id);
assert(c3.status === '在网', '订购无限额度包后出账不停机');
assert(logs(c3.id, '订购').some(function (l) { return /话费减免无限额度/.test(l.desc); }), '订购受理记录含类别名');
BSS.cancelAddon(c3.id, 'AINFX');
c3 = cust(c3.id);
assert(!BSS.hasInfCredit(c3), '退订后无限额度结束');
assert(c3.status === '欠费停机', '退订后欠费超出原信用额度，欠费停机');
assert(logs(c3.id, '停机').some(function (l) { return /欠费停机/.test(l.desc); }), '退订后有欠费停机记录');

console.log('无限额度可选包到期后，欠费超出信用额度则欠费停机');
setup();
pushAddon({ id: 'AINF1M', name: '一个月无限额度', cat: '话费减免无限额度', validMonths: 1 });
var o4 = BSS.openAccount({ name: '到期用户', phone: '138-0000-8604', planId: 'PL1', prepay: 200, credit: 10, levelId: 'LV1' });
var c4 = o4.cust;
BSS.orderAddon(c4.id, 'AINF1M', [], null, 'now');
c4 = cust(c4.id);
c4.balance = -5000;
assert(c4.status === '在网', '有效期内大额欠费在网');
BSS.runBilling();
c4 = cust(c4.id);
assert(c4.status === '欠费停机', '包到期后账期切换，欠费超出额度转为欠费停机，状态=' + c4.status);
assert(!BSS.hasInfCredit(c4), '到期后 hasInfCredit 为假');

console.log('有限额度的欠费停机仍然有效；手动停机不受无限额度影响');
setup();
var o5 = BSS.openAccount({ name: '限额用户', phone: '138-0000-8605', planId: 'PL1', prepay: 100, credit: 30, levelId: 'LV1' });
var c5 = o5.cust;
c5.balance = -100;
assert(BSS.overCredit(c5), '余额 -100 超出信用额度 30');
assert(BSS.checkCredit('测限额') === 1, '有限额度检查停机 1 户');
c5 = cust(c5.id);
assert(c5.status === '欠费停机', '有限额度欠费停机');

var o6 = BSS.openAccount({ name: '手动停机', phone: '138-0000-8606', planId: 'PL1', prepay: 100, creditInf: true, levelId: 'LV1' });
var c6 = o6.cust;
assert(c6.status === '在网' && BSS.hasInfCredit(c6), '无限额度在网');
BSS.setStatus(c6.id, '停机');
c6 = cust(c6.id);
assert(c6.status === '停机', '营业员手动停机仍然有效');
assert(c6.status !== '欠费停机', '手动停机不是欠费停机');

console.log('现有话费减免不受影响');
setup();
pushAddon({ id: 'AWV50', name: '减免50', cat: '话费减免', waiveAmt: 50 });
var o7 = BSS.openAccount({ name: '减免用户', phone: '138-0000-8607', planId: 'PL1', prepay: 200, levelId: 'LV1' });
var c7 = o7.cust;
var bal7 = c7.balance;
BSS.orderAddon(c7.id, 'AWV50', [], null, 'now');
c7 = cust(c7.id);
assert(waiveTxns(c7.id).length >= 1, '话费减免仍立即减免');
assert(Math.abs(c7.balance - (bal7 + 50)) < 1e-6, '话费减免加到余额');
assert((c7.waives || []).length >= 1, '有话费减免记录');

if (failed) {
  console.log('\nFAILED ' + failed);
  process.exit(1);
}
console.log('\nall passed');
