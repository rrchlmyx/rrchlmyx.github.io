#!/usr/bin/env node
'use strict';
/** 保底消费可选包信用额度（有限 / 无限）：生效期间叠加，退订/到期取消，不改账单 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,byId:byId,addonCat:addonCat,setCredit:setCredit,setStatus:setStatus,checkCredit:checkCredit,overCredit:overCredit,hasInfCredit:hasInfCredit,creditText:creditText,availText:availText,creditListHtml:creditListHtml,creditOf:creditOf,ownCreditOf:ownCreditOf,addonCreditAmt:addonCreditAmt,genAddonLabel:genAddonLabel,addonSpec:addonSpec,addonWaives:addonWaives,activeAddons:activeAddons,isInfAddon:isInfAddon,baoDiGivesInf:baoDiGivesInf,baoDiCreditAmt:baoDiCreditAmt,baoDiCreditShort:baoDiCreditShort,addonGivesInf:addonGivesInf,dlgAddon:dlgAddon,num:num,r2:r2,applyPendingAddons:applyPendingAddons,applyPendingPlans:applyPendingPlans,syncCalendarPeriod:syncCalendarPeriod,syncCalendarThenCredit:syncCalendarThenCredit,importText:importText,today:today,adActive:adActive};')(window, document, localStorage);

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
function monthBill(cid, month) {
  return (S().bills || []).filter(function (b) { return b.cid === cid && b.month === month && b.note === '月末出账'; })[0];
}
function baodiLine(bill) {
  return bill && (bill.items || []).filter(function (i) { return String(i.name).indexOf('保底补差') >= 0; })[0];
}
function waiveTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '话费减免'; });
}
function giftTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '赠送'; });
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
    cycle: '包月', status: '在售', items: [], desc: '', price: 0, validMonths: '', applicablePlans: ['PL1'], minSpend: 100
  }, o);
  S().addons.push(a);
  return a;
}

function cust(id) { return BSS.byId(S().customers, id); }

console.log('新增/编辑保底消费表单含信用额度金额和无限信用额度选项');
setup();
var formA = pushAddon({ id: 'ABDCRF', name: '保底信用200', cat: '保底消费', creditAmt: 200 });
BSS.dlgAddon('ABDCRF');
var body = document.getElementById('mBody').innerHTML;
assert(/信用额度（元，选填）/.test(body), '表单有信用额度金额字段');
assert(/无限信用额度/.test(body), '表单有无限信用额度选项');
assert(/id="ad_cr"/.test(body) && /id="ad_crinf"/.test(body), '字段 id 为 ad_cr / ad_crinf');
assert(BSS.baoDiCreditAmt(formA) === 200, 'baoDiCreditAmt 读取配置金额');
assert(!BSS.baoDiGivesInf(formA), '仅金额时不视为无限');
assert(/信用额度 ¥200.00/.test(BSS.addonSpec(formA)), '规格显示信用额度金额');
assert(/信用额度 ¥200.00/.test(BSS.genAddonLabel(formA)), '订购标签含信用额度金额');
var formI = pushAddon({ id: 'ABDCRI', name: '保底无限额度', cat: '保底消费', creditInf: true });
assert(BSS.baoDiGivesInf(formI) && BSS.addonGivesInf(formI), '勾选无限信用额度');
assert(!BSS.isInfAddon(formI), '保底无限额度不占用「话费减免无限额度」类别判断');
assert(/无限信用额度/.test(BSS.addonSpec(formI)) && !/\d{5,}/.test(BSS.addonSpec(formI)), '规格写无限信用额度，不是很大的数字');
assert(/无限信用额度/.test(BSS.genAddonLabel(formI)), '订购标签含无限信用额度');
var oldA = S().addons.filter(function (a) { return a.cat === '保底消费' && a.id === 'ABD100'; })[0];
assert(oldA && !oldA.creditInf && !(BSS.num(oldA.creditAmt) > 0), '默认旧保底包未配置信用额度');
assert(BSS.baoDiCreditShort(oldA) === '', '未配置时规格不加信用额度');

console.log('订购有限信用额度保底包：客户详情显示该额度，欠费未超过则在网');
setup();
pushAddon({ id: 'ABD200', name: '保底信用200', cat: '保底消费', creditAmt: 200, minSpend: 100 });
var o1 = BSS.openAccount({ name: '有限甲', phone: '138-0000-8701', planId: 'PL1', prepay: 100, credit: 20, levelId: 'LV1' });
var c1 = o1.cust;
assert(BSS.creditOf(c1) === 20, '订购前信用额度为客户原 20');
BSS.orderAddon(c1.id, 'ABD200', [], null, 'now');
c1 = cust(c1.id);
assert(BSS.addonCreditAmt(c1) === 200, '包生效后 addonCreditAmt=200');
assert(BSS.creditOf(c1) === 200, '生效后取较大者 200');
assert(BSS.ownCreditOf(c1) === 20, '客户原额度字段仍为 20，未改写');
assert(BSS.creditText(c1).indexOf('¥200.00') >= 0 && BSS.creditText(c1).indexOf('可选包') >= 0, 'creditText 显示包额度：' + BSS.creditText(c1));
assert(/¥200.00/.test(BSS.creditListHtml(c1)) && /可选包/.test(BSS.creditListHtml(c1)), '列表单元格显示包额度');
c1.balance = -150;
assert(!BSS.overCredit(c1), '欠费 150 未超过包额度 200');
assert(BSS.checkCredit('测') === 0, '信用额度检查不停机');
c1 = cust(c1.id);
assert(c1.status === '在网', '欠费未超额度保持在网');
assert(c1.credit === 20, '订购不改客户原 credit 字段');

console.log('订购无限信用额度保底包：大额欠费仍在网，显示无限额度');
setup();
pushAddon({ id: 'ABDINF', name: '保底无限额度', cat: '保底消费', creditInf: true, minSpend: 80 });
var o2 = BSS.openAccount({ name: '无限乙', phone: '138-0000-8702', planId: 'PL1', prepay: 100, credit: 30, levelId: 'LV1' });
var c2 = o2.cust;
BSS.orderAddon(c2.id, 'ABDINF', [], null, 'now');
c2 = cust(c2.id);
assert(BSS.hasInfCredit(c2), '订购后 hasInfCredit');
assert(BSS.creditText(c2).indexOf('无限额度') >= 0, 'creditText 含无限额度：' + BSS.creditText(c2));
assert(!/\d{5,}/.test(BSS.creditText(c2)), 'creditText 不含很大的数字');
assert(BSS.availText(c2) === '无限额度', '可用额度显示无限额度');
assert(/无限额度/.test(BSS.creditListHtml(c2)), '列表显示无限额度');
c2.balance = -8888;
assert(!BSS.overCredit(c2), '无限额度下 -8888 不算超出');
assert(c2.status === '在网', '订购后仍在网');
assert(waiveTxns(c2.id).length === 0, '保底无限额度不产生话费减免');
assert(giftTxns(c2.id).filter(function (t) { return /信用/.test(t.desc || ''); }).length === 0, '信用额度不是赠送话费流水');
BSS.runBilling();
c2 = cust(c2.id);
assert(c2.status === '在网', '出账后大额欠费仍在网');
assert(c2.balance < -30, '余额仍为很大的负数：' + c2.balance);

console.log('退订后包额度取消；欠费超出剩余有效额度则欠费停机');
setup();
pushAddon({ id: 'ABD200B', name: '保底信用200', cat: '保底消费', creditAmt: 200, minSpend: 50 });
var o3 = BSS.openAccount({ name: '退订丙', phone: '138-0000-8703', planId: 'PL1', prepay: 100, credit: 20, levelId: 'LV1' });
var c3 = o3.cust;
BSS.orderAddon(c3.id, 'ABD200B', [], null, 'now');
c3 = cust(c3.id);
c3.balance = -80;
assert(c3.status === '在网' && !BSS.overCredit(c3), '包生效期间欠费 80 在 200 额度内');
BSS.cancelAddon(c3.id, 'ABD200B');
c3 = cust(c3.id);
assert(BSS.addonCreditAmt(c3) === 0, '退订后包额度取消');
assert(BSS.creditOf(c3) === 20, '恢复客户原额度 20');
assert(c3.status === '欠费停机', '退订后欠费超出原额度，欠费停机');
assert(logs(c3.id, '停机').some(function (l) { return /欠费停机/.test(l.desc); }), '退订后有欠费停机记录');

console.log('无限额度保底包到期后，欠费超出原额度则欠费停机');
setup();
pushAddon({ id: 'ABDINF1', name: '一个月保底无限', cat: '保底消费', creditInf: true, minSpend: 50, validMonths: 1 });
var o4 = BSS.openAccount({ name: '到期丁', phone: '138-0000-8704', planId: 'PL1', prepay: 200, credit: 10, levelId: 'LV1' });
var c4 = o4.cust;
BSS.orderAddon(c4.id, 'ABDINF1', [], null, 'now');
c4 = cust(c4.id);
c4.balance = -5000;
assert(c4.status === '在网' && BSS.hasInfCredit(c4), '有效期内大额欠费在网');
BSS.runBilling();
c4 = cust(c4.id);
assert(c4.status === '欠费停机', '包到期后账期切换，欠费超出原额度转为欠费停机，状态=' + c4.status);
assert(!BSS.hasInfCredit(c4), '到期后 hasInfCredit 为假');
assert(BSS.creditOf(c4) === 10, '到期后恢复客户原额度 10');

console.log('有限信用额度保底包到期后，欠费超出剩余额度则欠费停机');
setup();
pushAddon({ id: 'ABD200M', name: '一个月保底信用200', cat: '保底消费', creditAmt: 200, minSpend: 50, validMonths: 1 });
var o4b = BSS.openAccount({ name: '到期戊', phone: '138-0000-8705', planId: 'PL1', prepay: 200, credit: 10, levelId: 'LV1' });
var c4b = o4b.cust;
BSS.orderAddon(c4b.id, 'ABD200M', [], null, 'now');
c4b = cust(c4b.id);
c4b.balance = -150;
assert(!BSS.overCredit(c4b) && c4b.status === '在网', '有效期内欠费 150 未超包额度 200');
BSS.runBilling();
c4b = cust(c4b.id);
assert(c4b.status === '欠费停机', '到期后欠费超出原额度 10，欠费停机');
assert(BSS.creditOf(c4b) === 10, '到期后 creditOf 恢复为 10');

console.log('下周期生效尚未生效时不提前给信用额度');
setup();
pushAddon({ id: 'ABDNX', name: '下周期保底信用', cat: '保底消费', creditAmt: 300, creditInf: false, minSpend: 50 });
var o5 = BSS.openAccount({ name: '预约己', phone: '138-0000-8706', planId: 'PL1', prepay: 100, credit: 15, levelId: 'LV1' });
var c5 = o5.cust;
BSS.orderAddon(c5.id, 'ABDNX', [], null, 'next');
c5 = cust(c5.id);
assert((c5.pendingAddons || []).some(function (p) { return p.aid === 'ABDNX'; }), '已预约下周期');
assert(!(c5.addons || []).some(function (x) { return x.aid === 'ABDNX'; }), '本月未生效');
assert(BSS.addonCreditAmt(c5) === 0 && BSS.creditOf(c5) === 15, '未生效不给包额度');
c5.balance = -100;
assert(BSS.overCredit(c5), '未生效时仍按原额度 15 判断超出');
BSS.checkCredit('测预约');
c5 = cust(c5.id);
assert(c5.status === '欠费停机', '未生效时欠费超出原额度停机');
BSS.runBilling();
c5 = cust(c5.id);
assert((c5.addons || []).some(function (x) { return x.aid === 'ABDNX'; }), '出账切月后预约包生效');
assert(BSS.creditOf(c5) === 300, '生效后获得包额度 300');
assert(c5.status === '在网', '包生效后额度足够，欠费停机自动复机');

console.log('叠加：无限优先；否则取较大者，不降低客户原更高额度');
setup();
pushAddon({ id: 'ABD50', name: '保底信用50', cat: '保底消费', creditAmt: 50, minSpend: 40 });
pushAddon({ id: 'ABD400', name: '保底信用400', cat: '保底消费', creditAmt: 400, minSpend: 40 });
pushAddon({ id: 'ABDINF2', name: '保底无限2', cat: '保底消费', creditInf: true, minSpend: 40 });
var o6 = BSS.openAccount({ name: '叠加庚', phone: '138-0000-8707', planId: 'PL1', prepay: 200, credit: 300, levelId: 'LV1' });
var c6 = o6.cust;
BSS.orderAddon(c6.id, 'ABD50', [], null, 'now');
c6 = cust(c6.id);
assert(BSS.creditOf(c6) === 300, '客户原 300 > 包 50，取 300 不降低');
assert(BSS.ownCreditOf(c6) === 300, '原额度保持 300');
BSS.cancelAddon(c6.id, 'ABD50');
var o6b = BSS.openAccount({ name: '叠加辛', phone: '138-0000-8708', planId: 'PL1', prepay: 200, credit: 80, levelId: 'LV1' });
var c6b = o6b.cust;
BSS.orderAddon(c6b.id, 'ABD400', [], null, 'now');
c6b = cust(c6b.id);
assert(BSS.creditOf(c6b) === 400, '包 400 > 客户原 80，取 400');
BSS.setCredit(c6b.id, 80, '', true);
c6b = cust(c6b.id);
assert(BSS.hasInfCredit(c6b), '客户自有无限额度优先于包的有限额度');
var o6c = BSS.openAccount({ name: '叠加壬', phone: '138-0000-8709', planId: 'PL1', prepay: 200, credit: 80, levelId: 'LV1' });
var c6c = o6c.cust;
BSS.orderAddon(c6c.id, 'ABDINF2', [], null, 'now');
c6c = cust(c6c.id);
assert(BSS.hasInfCredit(c6c) && BSS.ownCreditOf(c6c) === 80, '包无限额度生效，客户原 80 保留');
c6c.balance = -9999;
assert(!BSS.overCredit(c6c) && c6c.status === '在网', '包无限额度下大额欠费在网');

console.log('未配置信用额度的旧保底包行为不变；保底补差仍出账，信用额度不改账单');
setup();
var o7 = BSS.openAccount({ name: '旧包癸', phone: '138-0000-8710', planId: 'PL1', prepay: 800, credit: 25, levelId: 'LV1' });
var c7 = o7.cust;
assert(S().addons.some(function (a) { return a.id === 'ABD100'; }), '存在默认保底包 ABD100');
BSS.orderAddon(c7.id, 'ABD100', [], null, 'now');
c7 = cust(c7.id);
assert(BSS.addonCreditAmt(c7) === 0, '旧包不给额外信用额度');
assert(BSS.creditOf(c7) === 25, '仍是客户原额度 25');
assert(!BSS.hasInfCredit(c7), '旧包不是无限额度');
c7.balance = -40;
assert(BSS.overCredit(c7), '欠费 40 超出原额度 25');
BSS.checkCredit('测旧包');
c7 = cust(c7.id);
assert(c7.status === '欠费停机', '旧包不阻止欠费停机');
c7.status = '在网';
c7.balance = 800;
var m7 = S().month;
BSS.runBilling();
var b7 = monthBill(c7.id, m7);
assert(!!baodiLine(b7), '旧包仍产生保底补差：' + (b7 ? b7.items.map(function (i) { return i.name + '=' + i.amt; }).join('; ') : '无'));
assert(!(b7.items || []).some(function (i) { return /信用/.test(i.name); }), '账单没有信用额度行');

setup();
pushAddon({ id: 'ABDCRB', name: '保底额度带补差', cat: '保底消费', creditAmt: 200, minSpend: 100 });
var o8 = BSS.openAccount({ name: '补差子', phone: '138-0000-8711', planId: 'PL1', prepay: 800, credit: 0, levelId: 'LV1' });
var c8 = o8.cust;
BSS.orderAddon(c8.id, 'ABDCRB', [], null, 'now');
c8 = cust(c8.id);
var m8 = S().month;
var billsBefore = (S().bills || []).length;
BSS.runBilling();
var b8 = monthBill(c8.id, m8);
assert(!!baodiLine(b8), '配置了信用额度的保底包仍出保底补差');
assert(!(b8.items || []).some(function (i) { return /信用/.test(i.name); }), '信用额度不进入账单');
assert((S().bills || []).filter(function (b) { return b.cid === c8.id && b.note === '赠送话费'; }).length === 0, '信用额度不产生赠送话费账单');

console.log('已经欠费停机的客户，因该包获得足够/无限额度后自动复机；手动停机不受影响');
setup();
pushAddon({ id: 'ABDINF3', name: '保底无限复机', cat: '保底消费', creditInf: true, minSpend: 50 });
var o9 = BSS.openAccount({ name: '复机丑', phone: '138-0000-8712', planId: 'PL1', prepay: 200, credit: 0, levelId: 'LV1' });
var c9 = o9.cust;
assert(c9.status === '在网', '开户后在网，可预约下周期');
BSS.orderAddon(c9.id, 'ABDINF3', [], null, 'next');
c9 = cust(c9.id);
assert((c9.pendingAddons || []).some(function (p) { return p.aid === 'ABDINF3'; }), '已预约下周期无限额度保底包');
assert(!BSS.hasInfCredit(c9), '未生效不给无限额度');
c9.balance = -200;
BSS.checkCredit('测停');
c9 = cust(c9.id);
assert(c9.status === '欠费停机', '本月欠费停机（预约尚未生效）');
BSS.runBilling();
c9 = cust(c9.id);
assert(BSS.hasInfCredit(c9), '切月后无限额度生效');
assert(c9.status === '在网', '包生效后自动复机');
assert(logs(c9.id, '复机').some(function (l) { return /无限额度/.test(l.desc); }), '复机记录含无限额度');

var o10 = BSS.openAccount({ name: '手动寅', phone: '138-0000-8713', planId: 'PL1', prepay: 100, credit: 0, levelId: 'LV1' });
var c10 = o10.cust;
BSS.orderAddon(c10.id, 'ABDINF3', [], null, 'now');
c10 = cust(c10.id);
assert(c10.status === '在网' && BSS.hasInfCredit(c10), '无限额度在网');
BSS.setStatus(c10.id, '停机');
c10 = cust(c10.id);
assert(c10.status === '停机', '营业员手动停机仍然有效');
assert(c10.status !== '欠费停机', '手动停机不是欠费停机');
c10.balance = -9999;
BSS.checkCredit('测手动');
c10 = cust(c10.id);
assert(c10.status === '停机', '手动停机不被信用额度检查改成欠费停机或在网');

console.log('话费减免无限额度已有行为不变');
setup();
pushAddon({ id: 'AINFX2', name: '无限额度体验包', cat: '话费减免无限额度' });
var o11 = BSS.openAccount({ name: '原无限', phone: '138-0000-8714', planId: 'PL1', prepay: 100, credit: 20, levelId: 'LV1' });
var c11 = o11.cust;
BSS.orderAddon(c11.id, 'AINFX2', [], null, 'now');
c11 = cust(c11.id);
assert(BSS.isInfAddon(BSS.byId(S().addons, 'AINFX2')), '话费减免无限额度仍是 isInfAddon');
assert(BSS.hasInfCredit(c11), '订购后无限额度生效');
assert(waiveTxns(c11.id).length === 0, '仍不产生话费减免流水');
c11.balance = -8888;
assert(c11.status === '在网' && !BSS.overCredit(c11), '订购后大额欠费仍在网');
BSS.cancelAddon(c11.id, 'AINFX2');
c11 = cust(c11.id);
assert(!BSS.hasInfCredit(c11), '退订后无限额度结束');
assert(c11.status === '欠费停机', '退订后欠费超出原信用额度，欠费停机');

function pinNovAddon(c, aid) {
  var x = (c.addons || []).filter(function (y) { return y.aid === aid; })[0];
  x.t = '2026-11-05 10:00:00';
  x.start = '2026-11-05';
  x.end = '2026-11-30';
  x.endMonth = '2026-11';
  x.month = '2026-11';
  x.paid = '2026-11';
  x.effMode = '立即生效';
  return x;
}
function freezeNovLedger() {
  var st = S();
  st.month = '2026-11';
  st.day = '2026-11-20';
  st.cycleMonth = '2026-11';
}
function bootSaved() {
  BSS.ensureFields(S());
  BSS.checkCredit('信用额度到期检查');
  BSS.applyPendingAddons('跨月自动生效', BSS.today());
  BSS.applyPendingPlans('到期自动生效', BSS.today());
  BSS.syncCalendarThenCredit();
}

console.log('日历对齐跨月：保底无限额度包到期，第一次打开即欠费停机');
setup();
pushAddon({ id: 'ABDCAL1', name: '一个月保底无限', cat: '保底消费', creditInf: true, minSpend: 50, validMonths: 1 });
pushAddon({
  id: 'ANXCAL', name: '下周期通用包', cat: '通用', price: 20, cycle: '包月',
  status: '在售', items: [{ pid: 'P1', qty: 1 }], validMonths: '', applicablePlans: ['PL1']
});
var oCal = BSS.openAccount({ name: '跨月甲', phone: '138-0000-8720', planId: 'PL1', prepay: 200, credit: 0, levelId: 'LV1' });
var cCal = oCal.cust;
BSS.orderAddon(cCal.id, 'ABDCAL1', [], null, 'now');
cCal = cust(cCal.id);
pinNovAddon(cCal, 'ABDCAL1');
cCal.pendingAddons = [{
  id: 'PA-CAL-CR', aid: 'ANXCAL', effMonth: '2026-12', effDate: '2026-12-01',
  t: '2026-11-20 10:00:00', camps: [], extra: {}
}];
freezeNovLedger();
cCal.balance = -500;
cCal.status = '在网';
assert(BSS.hasInfCredit(cCal), '冻结在 11 月时无限额度仍生效');
assert(!BSS.overCredit(cCal), '11 月账期下 -500 不算超出');
assert(cCal.status === '在网', '对齐前保持在网');
var balCal = cCal.balance;
var billsCal = (S().bills || []).length;
var txCal = (S().txns || []).length;
bootSaved();
cCal = cust(cCal.id);
assert(S().month.slice(0, 7) === BSS.today().slice(0, 7), '第一次打开账期对齐到墙上月，现 ' + S().month);
assert(S().cycleMonth === '2026-11', 'cycleMonth 仍停在 11 月，未做出账');
assert(!BSS.hasInfCredit(cCal), '包到期后 hasInfCredit 为假');
assert(BSS.overCredit(cCal), '包到期后 overCredit 为真');
assert(cCal.status === '欠费停机', '第一次打开即欠费停机，不要等到第二次，现 ' + cCal.status);
assert(cCal.balance === balCal, '未扣月租/未扣包日，余额仍 ' + cCal.balance);
assert((S().bills || []).length === billsCal, '未新增账单');
assert((S().txns || []).length === txCal, '未新增资金流水');
assert((cCal.pendingAddons || []).some(function (p) { return p.aid === 'ANXCAL'; }), '下周期预约包未因日历对齐提前生效');
assert(!(cCal.addons || []).some(function (x) { return x.aid === 'ANXCAL'; }), '预约包未写成在订');
assert(logs(cCal.id, '停机').some(function (l) { return /日历对齐后信用额度检查/.test(l.desc); }), '停机记录来自日历对齐后检查');
bootSaved();
cCal = cust(cCal.id);
assert(cCal.status === '欠费停机', '第二次打开仍是欠费停机');

console.log('日历对齐跨月：有限信用额度保底包到期，第一次打开即欠费停机');
setup();
pushAddon({ id: 'ABDCAL2', name: '一个月保底信用200', cat: '保底消费', creditAmt: 200, minSpend: 50, validMonths: 1 });
var oCal2 = BSS.openAccount({ name: '跨月乙', phone: '138-0000-8721', planId: 'PL1', prepay: 200, credit: 10, levelId: 'LV1' });
var cCal2 = oCal2.cust;
BSS.orderAddon(cCal2.id, 'ABDCAL2', [], null, 'now');
cCal2 = cust(cCal2.id);
pinNovAddon(cCal2, 'ABDCAL2');
freezeNovLedger();
cCal2.balance = -150;
cCal2.status = '在网';
assert(BSS.creditOf(cCal2) === 200 && !BSS.overCredit(cCal2), '11 月账期下包额度 200 覆盖欠费 150');
bootSaved();
cCal2 = cust(cCal2.id);
assert(BSS.creditOf(cCal2) === 10, '到期后恢复客户原额度 10');
assert(cCal2.status === '欠费停机', '有限额度包到期后第一次打开即欠费停机');

console.log('日历对齐跨月：话费减免无限额度包到期，同一原因第一次打开即欠费停机');
setup();
pushAddon({ id: 'AINFCAL', name: '一个月无限额度', cat: '话费减免无限额度', validMonths: 1 });
var oCal3 = BSS.openAccount({ name: '跨月丙', phone: '138-0000-8722', planId: 'PL1', prepay: 200, credit: 10, levelId: 'LV1' });
var cCal3 = oCal3.cust;
BSS.orderAddon(cCal3.id, 'AINFCAL', [], null, 'now');
cCal3 = cust(cCal3.id);
pinNovAddon(cCal3, 'AINFCAL');
freezeNovLedger();
cCal3.balance = -5000;
cCal3.status = '在网';
assert(BSS.hasInfCredit(cCal3) && !BSS.overCredit(cCal3), '11 月账期下话费减免无限额度仍生效');
bootSaved();
cCal3 = cust(cCal3.id);
assert(!BSS.hasInfCredit(cCal3), '到期后 hasInfCredit 为假');
assert(cCal3.status === '欠费停机', '话费减免无限额度包到期，第一次打开即欠费停机');

console.log('日历对齐跨月：营业员手动停机不被改成欠费停机；导入落后账期同样当次停机');
setup();
pushAddon({ id: 'ABDCAL3', name: '一个月保底无限手停', cat: '保底消费', creditInf: true, minSpend: 50, validMonths: 1 });
var oCal4 = BSS.openAccount({ name: '跨月丁', phone: '138-0000-8723', planId: 'PL1', prepay: 200, credit: 0, levelId: 'LV1' });
var cCal4 = oCal4.cust;
BSS.orderAddon(cCal4.id, 'ABDCAL3', [], null, 'now');
cCal4 = cust(cCal4.id);
pinNovAddon(cCal4, 'ABDCAL3');
freezeNovLedger();
cCal4.balance = -500;
BSS.setStatus(cCal4.id, '停机');
cCal4 = cust(cCal4.id);
assert(cCal4.status === '停机', '对齐前为手动停机');
bootSaved();
cCal4 = cust(cCal4.id);
assert(cCal4.status === '停机', '日历对齐后仍是手动停机，不是欠费停机');
assert(cCal4.status !== '欠费停机', '手动停机不被改成欠费停机');

setup();
pushAddon({ id: 'ABDCAL4', name: '一个月保底无限导入', cat: '保底消费', creditInf: true, minSpend: 50, validMonths: 1 });
var oImp = BSS.openAccount({ name: '导入戊', phone: '138-0000-8724', planId: 'PL1', prepay: 200, credit: 0, levelId: 'LV1' });
var cImp = oImp.cust;
BSS.orderAddon(cImp.id, 'ABDCAL4', [], null, 'now');
cImp = cust(cImp.id);
pinNovAddon(cImp, 'ABDCAL4');
freezeNovLedger();
cImp.balance = -500;
cImp.status = '在网';
var dumped = JSON.stringify(S());
store = {};
els = {};
BSS.importText(dumped);
cImp = cust(cImp.id);
assert(S().month.slice(0, 7) === BSS.today().slice(0, 7), '导入后账期对齐墙上月');
assert(S().cycleMonth === '2026-11', '导入日历对齐不推进 cycleMonth');
assert(!BSS.hasInfCredit(cImp) && BSS.overCredit(cImp), '导入对齐后包已到期且欠费超出');
assert(cImp.status === '欠费停机', '导入落后账期时当次即欠费停机，现 ' + cImp.status);

if (failed) {
  console.log('\nFAILED ' + failed);
  process.exit(1);
}
console.log('\nall passed');
