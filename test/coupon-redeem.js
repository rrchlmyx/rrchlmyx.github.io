#!/usr/bin/env node
'use strict';
/** Headless checks for 优惠券面额设置与核销. */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,cancelPendingAddon:cancelPendingAddon,runBilling:runBilling,byId:byId,redeemCoupon:redeemCoupon,couponLeft:couponLeft,couponState:couponState,couponUsable:couponUsable,couponWhy:couponWhy,isCouponProd:isCouponProd,itemCouponFace:itemCouponFace,isCouponItem:isCouponItem,num:num,r2:r2,adHasActive:adHasActive,hasPendingAddon:hasPendingAddon,simDay:simDay,orderDay:orderDay,today:today,monthEndDate:monthEndDate};')(window, document, localStorage);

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
function couponsOf(c) { return (c && c.coupons) || []; }
function couponOf(c, aid) {
  return couponsOf(c).filter(function (x) { return x.aid === aid && !x.voided; })[0];
}
function hxLogs(cid) {
  return (S().logs || []).filter(function (l) {
    return l.cid === cid && l.type === '核销' && !l.undone;
  });
}

function setup(month, day) {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  if (month) st.month = month;
  if (day) st.day = day;
  BSS.ensureFields(st);
  st.products = (st.products || []).filter(function (p) {
    return ['P1', 'PFLOW', 'PHEXIAO', 'P5000'].indexOf(p.id) < 0;
  });
  st.plans = (st.plans || []).filter(function (p) { return p.id !== 'PL1'; });
  st.addons = (st.addons || []).filter(function (a) {
    return ['AONE', 'AHEXIAO', 'AFLOW', 'ANEXT', 'AOLD'].indexOf(a.id) < 0;
  });
  st.products.push({
    id: 'PFLOW', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: ''
  });
  st.products.push({
    id: 'P5000', name: '全球通卓越钻石卡5000元购机优惠券', type: '优惠券', unit: '张', qty: 1,
    price: 0, couponAmt: 5000, on: true, desc: '购机补助'
  });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
    items: [{ pid: 'PFLOW', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
}

function pushAddon(o) {
  var a = Object.assign({
    cycle: '一次性', status: '在售', items: [{ pid: 'P5000', qty: 1, couponAmt: 5000 }],
    desc: '', cat: '通用', price: 0, validMonths: '', applicablePlans: ['PL1']
  }, o);
  S().addons.push(a);
  return a;
}

function openCust(name, phone) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PL1', prepay: 800, levelId: 'LV1' }).cust;
}

console.log('商品 / 可选包可设置优惠券面额；无新字段的旧包不受影响');
setup();
var p = BSS.byId(S().products, 'P5000');
assert(BSS.isCouponProd(p), '优惠券商品识别为优惠券');
assert(BSS.num(p.couponAmt) === 5000, '商品面额为 5000');
var it = { pid: 'P5000', qty: 1, couponAmt: 5000 };
assert(BSS.itemCouponFace(it, p) === 5000, '可选包行覆盖/设置面额为 5000');
assert(BSS.isCouponItem(it, p), '带面额的商品行按优惠券处理');
var flow = BSS.byId(S().products, 'PFLOW');
assert(!BSS.isCouponProd(flow), '流量商品不是优惠券');
assert(BSS.itemCouponFace({ pid: 'PFLOW', qty: 1 }, flow) === 0, '无面额商品行面额为 0');
assert(!BSS.isCouponItem({ pid: 'PFLOW', qty: 1 }, flow), '无新字段的商品行不是优惠券');

console.log('订购含优惠券的可选包：立即生效发放，可核销；默认一次核完');
setup();
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
var c = openCust('核销甲', '138-0000-9101');
assert(couponsOf(c).length === 0, '开户时套餐不含优惠券，未发放');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
var cp = couponOf(c, 'AHEXIAO');
assert(!!cp, '订购立即生效后发放优惠券');
assert(cp.face === 5000, '发放面额 5000，现 ' + cp.face);
assert(BSS.couponState(cp) === '未核销', '初始状态未核销，现 ' + BSS.couponState(cp));
assert(BSS.couponLeft(cp) === 5000, '剩余 5000');
assert(BSS.couponUsable(c, cp), '生效中可核销');
var r = BSS.redeemCoupon(c.id, cp.id, null, '购机核销');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO') || (c.coupons || [])[0];
assert(r.status === '已核销', '一次核完剩余面额，状态已核销');
assert(r.left === 0, '剩余 0');
assert(cp.used === 5000, '已用 5000');
assert(hxLogs(c.id).length === 1, '写入核销办理日志');
assert(/核销优惠券/.test(hxLogs(c.id)[0].desc) && /5000/.test(hxLogs(c.id)[0].desc), '日志含券名与金额：' + hxLogs(c.id)[0].desc);
var txn = (S().txns || []).filter(function (t) { return t.cid === c.id && t.type === '优惠券核销'; })[0];
assert(!!txn, '写入优惠券核销流水（金额 0，不改话费）');
assert(txn.amount === 0, '核销不计入话费余额变动');
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /已核销|不能重复核销/, '已核销不能再核');

console.log('部分核销：未核完为部分核销，可再核剩余；超过剩余被拒绝');
setup();
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销乙', '138-0000-9102');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
throws(function () { BSS.redeemCoupon(c.id, cp.id, 6000, ''); }, /不能超过剩余/, '核销超过剩余面额被拒绝');
r = BSS.redeemCoupon(c.id, cp.id, 2000, '先核 2000');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
assert(r.status === '部分核销', '部分核销状态');
assert(BSS.couponLeft(cp) === 3000, '剩余 3000');
assert(BSS.couponUsable(c, cp), '部分核销后仍可核剩余');
r = BSS.redeemCoupon(c.id, cp.id, 3000, '核完');
c = BSS.byId(S().customers, c.id);
cp = (c.coupons || [])[0];
assert(r.status === '已核销' && BSS.couponLeft(cp) === 0, '第二次核完，已核销');
throws(function () { BSS.redeemCoupon(c.id, cp.id, 1, ''); }, /已核销|不能重复核销/, '核完后不能再核');

console.log('下周期生效：预约未生效不发放，不能核销；生效后可核');
setup();
pushAddon({ id: 'ANEXT', name: '购机补助下周期', cycle: '一次性' });
c = openCust('核销丙', '138-0000-9103');
var pending = BSS.orderAddon(c.id, 'ANEXT', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(BSS.hasPendingAddon(c, 'ANEXT'), '已预约下周期');
assert(couponsOf(c).filter(function (x) { return x.aid === 'ANEXT'; }).length === 0, '预约未生效不发放优惠券');
throws(function () { BSS.redeemCoupon(c.id, 'CP-none', null, ''); }, /不存在/, '没有券不能核销');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(BSS.adHasActive(c, 'ANEXT'), '出账后预约包生效');
cp = couponOf(c, 'ANEXT');
assert(!!cp, '生效时发放优惠券');
assert(BSS.couponUsable(c, cp), '生效后可核销');
assert(cp.face === 5000, '下周期生效发放面额仍为 5000');

console.log('未生效（生效日未到）不能核销');
setup();
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销丁', '138-0000-9104');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
var future = '2099-01-01';
cp.start = future;
assert(BSS.couponState(cp) === '未生效', '生效日未到为未生效');
assert(!BSS.couponUsable(c, cp), '未生效不可核');
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /尚未生效/, '未生效核销被拒绝');

console.log('已过期不能核销');
setup();
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销戊', '138-0000-9105');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
assert(BSS.couponUsable(c, cp), '当月一次性包生效中可核');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
cp = (c.coupons || []).filter(function (x) { return x.aid === 'AHEXIAO'; })[0];
assert(!!cp, '出账后券记录仍在');
assert(BSS.couponState(cp) === '已过期', '跨月后一次性券已过期，现 ' + BSS.couponState(cp) + '（end=' + cp.end + ' day=' + S().day + '）');
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /已过期/, '过期后不能核销');

console.log('账期落后（2026-11 / 模拟日 11-01，墙上 12 月）：立即生效券 12-05～12-31 为未核销，当天可核');
setup('2026-11');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销账期落后', '138-0000-9110');
assert(S().month === '2026-11', '账期仍为 2026-11');
assert(S().day === '2026-11-01', 'ensureFields 把模拟日补成月初，现 ' + S().day);
assert(BSS.simDay() === '2026-11-01', 'simDay 仍是 11-01，现 ' + BSS.simDay());
assert(BSS.today().indexOf('2026-12-') === 0, '墙上日期已进入 12 月，现 ' + BSS.today());
assert(BSS.orderDay() === BSS.today(), 'orderDay 取墙上日期，现 ' + BSS.orderDay());
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
assert(!!cp, '立即生效后已发放优惠券');
assert(cp.start === BSS.today(), '券生效日跟订购日，现 ' + cp.start);
assert(cp.end === '2026-12-31', '一次性当月有效到期 12-31，现 ' + cp.end);
assert(BSS.couponState(cp) !== '未生效', '不能因 simDay 11-01 < start 12-05 判成未生效，现 ' + BSS.couponState(cp));
assert(BSS.couponState(cp) === '未核销', '账期落后时当天订的券为未核销，现 ' + BSS.couponState(cp));
assert(BSS.couponUsable(c, cp), '账期落后时当天可核销');
assert(!BSS.couponWhy(c, cp), '没有不可核原因，现 ' + BSS.couponWhy(c, cp));
r = BSS.redeemCoupon(c.id, cp.id, null, '账期未出账当天核销');
c = BSS.byId(S().customers, c.id);
cp = (c.coupons || [])[0];
assert(r.status === '已核销' && BSS.couponLeft(cp) === 0, '账期落后时当天核销成功');

console.log('过一天把模拟日推到墙上之后：未生效/过期跟较晚的模拟日');
setup('2026-12', '2026-12-20');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销过一天', '138-0000-9111');
assert(BSS.simDay() === '2026-12-20', '模拟日已过一天到 12-20');
assert(BSS.orderDay() === '2026-12-20', 'orderDay 跟较晚的模拟日，现 ' + BSS.orderDay());
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
assert(cp.start === '2026-12-20', '券窗口跟较晚的模拟日，现 ' + cp.start);
assert(BSS.couponState(cp) === '未核销', '模拟日已到生效日，未核销');
cp.end = '2026-12-10';
assert(BSS.couponState(cp) === '已过期', '模拟日 12-20 晚于到期 12-10，已过期（不跟墙上 12-05）');
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /已过期/, '模拟日已过到期日不能核销');

console.log('账期已到 2027-01、券到期 12-31：已过期（即使墙上仍是 12 月）');
setup('2027-01');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销跨年过期', '138-0000-9112');
assert(S().month === '2027-01', '账期 2027-01');
assert(S().day === '2027-01-01', '模拟日 2027-01-01');
assert(BSS.orderDay() === '2027-01-01', 'orderDay 跟较晚的模拟日 2027-01-01');
c.coupons = [{
  id: 'CPLAG', pid: 'P5000', aid: 'AHEXIAO', src: '可选包',
  srcName: '全球通卓越钻石卡5000元购机补助（核销生效）',
  name: '全球通卓越钻石卡5000元购机优惠券',
  face: 5000, used: 0, start: '2026-12-05', end: '2026-12-31', endMonth: '2026-12',
  t: '2026-12-05 10:00:00', history: []
}];
cp = c.coupons[0];
assert(BSS.couponState(cp) === '已过期', '账期 2027-01 时 12-31 到期券为已过期，现 ' + BSS.couponState(cp));
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /已过期/, '出账进入 1 月后不能再核 12 月券');

console.log('可选包行面额覆盖商品面额；退订作废未核销券');
setup();
S().products.push({
  id: 'P1', name: '覆盖面额券', type: '优惠券', unit: '张', qty: 1, price: 0, couponAmt: 3000, on: true, desc: ''
});
pushAddon({
  id: 'AONE', name: '覆盖面额包',
  items: [{ pid: 'P1', qty: 1, couponAmt: 5000 }]
});
c = openCust('核销己', '138-0000-9106');
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AONE');
assert(cp.face === 5000, '可选包行面额覆盖商品 3000，发放 5000');
BSS.cancelAddon(c.id, 'AONE');
c = BSS.byId(S().customers, c.id);
cp = (c.coupons || []).filter(function (x) { return x.aid === 'AONE'; })[0];
assert(cp.voided, '退订后未核销券作废');
assert(BSS.couponState(cp) === '已作废', '状态已作废');
throws(function () { BSS.redeemCoupon(c.id, cp.id, null, ''); }, /作废/, '作废券不能核销');

console.log('已核销后退订：已核销记录保留，不能再核');
setup();
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）' });
c = openCust('核销庚', '138-0000-9107');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
cp = couponOf(c, 'AHEXIAO');
BSS.redeemCoupon(c.id, cp.id, 5000, '');
c = BSS.byId(S().customers, c.id);
BSS.cancelAddon(c.id, 'AHEXIAO');
c = BSS.byId(S().customers, c.id);
cp = (c.coupons || []).filter(function (x) { return x.aid === 'AHEXIAO'; })[0];
assert(!cp.voided, '已全额核销的券退订时不作废');
assert(BSS.couponState(cp) === '已核销', '仍为已核销');

console.log('无优惠券字段的旧可选包订购后不产生券，行为不变');
setup();
pushAddon({
  id: 'AFLOW', name: '流量体验包',
  items: [{ pid: 'PFLOW', qty: 1 }],
  cycle: '包月', price: 10
});
c = openCust('核销辛', '138-0000-9108');
var bal0 = c.balance;
BSS.orderAddon(c.id, 'AFLOW', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(BSS.adHasActive(c, 'AFLOW'), '旧包仍可订购');
assert(couponsOf(c).filter(function (x) { return x.aid === 'AFLOW'; }).length === 0, '无面额旧包不发放优惠券');
assert(Math.abs(c.balance - (bal0 - 10)) < 1e-6, '仍按原价扣费');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
