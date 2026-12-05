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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,quota:quota,byId:byId,adActive:adActive,activeAddons:activeAddons,adHasActive:adHasActive,simDay:simDay,orderDay:orderDay,orderStamp:orderStamp,monthEndDate:monthEndDate,addMonthsM:addMonthsM,applyAddonTerm:applyAddonTerm,addonTermView:addonTermView,repairedAddonTerm:repairedAddonTerm,fixInvertedAddonDates:fixInvertedAddonDates,adValidLine:adValidLine,addonMonths:addonMonths,num:num,r2:r2,today:today,nextCycleDate:nextCycleDate,nextCycleDateFrom:nextCycleDateFrom,repairedPendingCycle:repairedPendingCycle,fixPastPendingCycles:fixPastPendingCycles};')(window, document, localStorage);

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
function pendingOf(c, aid) {
  return (c.pendingAddons || []).filter(function (p) { return p.aid === aid; })[0];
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

console.log('复现 14:06：账期 11 月、S.day 被补成 11-01、订购日 12-05，立即生效不能写成 11-01～11-30');
setup('2026-11');
pushAddon({
  id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）',
  cycle: '一次性', validMonths: ''
});
c = openCust('日期乙', '138-0000-9002');
assert(S().month === '2026-11', '账期仍为 2026-11');
assert(S().day === '2026-11-01', 'ensureFields 在账期落后时把模拟日补成月初，现 ' + S().day);
assert(BSS.today().indexOf('2026-12-') === 0, '墙上日期已进入 12 月，现 ' + BSS.today());
assert(BSS.orderDay() === BSS.today(), '立即生效订购日取墙上日期，现 ' + BSS.orderDay());
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '14:06 一次性');
assert(tv.start === BSS.today(), '生效日与订购日一致，现 ' + tv.start + '（订购 ' + x.t + '）');
assert(tv.end === '2026-12-31', '一次性当月有效到期为订购月月末 2026-12-31，现 ' + tv.end);
assert(tv.start <= tv.end, '不会再出现生效日晚于到期日');
assert(tv.active === true, '窗口覆盖订购月，状态为生效中');
assert(String(x.t).slice(0, 10) === BSS.today(), '订购时间日期部分与生效日一致，现 ' + x.t);
assert(tv.start.indexOf('2026-11-') < 0, '不再写出 11 月生效窗口');
hint = BSS.adValidLine(BSS.byId(S().addons, 'AHEXIAO'), false);
assert(hint.indexOf(BSS.today()) >= 0 && hint.indexOf('2026-12-31') >= 0, '预告为订购日生效至 12-31：' + hint);
assert(hint.indexOf('2026-11-01') < 0 && hint.indexOf('2026-11-30') < 0, '预告不再用 11 月窗口：' + hint);

console.log('账期落后但 S.day 已有 11-20：立即生效仍跟订购日 12-05，不跟模拟日');
setup('2026-11', '2026-11-20');
pushAddon({
  id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）',
  cycle: '一次性', validMonths: ''
});
c = openCust('日期乙2', '138-0000-9020');
BSS.orderAddon(c.id, 'AHEXIAO', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '账期落后时一次性');
assert(tv.start === BSS.today(), '生效日用订购日而非 S.day=11-20，现 ' + tv.start);
assert(tv.end === '2026-12-31', '到期为订购月月末，现 ' + tv.end);
assert(tv.active === true, '状态为生效中');

console.log('该新订购出账到 12 月仍有效；再出账到 1 月才到期');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(S().month === '2026-12', '出账后账期 2026-12');
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '出账到 12 月');
assert(tv.start === BSS.today() && tv.end === '2026-12-31', '窗口仍是订购月');
assert(tv.active === true, '12 月账期窗口未过，仍生效中');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(S().month === '2027-01', '再出账后账期 2027-01');
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '出账到 1 月');
assert(tv.active === false, '到期月已过，状态为已到期');
assert(!BSS.adHasActive(c, 'AHEXIAO'), '不再计入有效订购');

console.log('真正的 11 月当月有效包（订购日也在 11 月）出账后已到期，不误修');
setup('2026-11', '2026-11-20');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期真11', '138-0000-9011');
c.addons = [{
  aid: 'AHEXIAO', paid: '2026-11', month: '2026-11', t: '2026-11-20 10:00:00',
  start: '2026-11-20', end: '2026-11-30', endMonth: '2026-11', effMode: '立即生效', fee: 0
}];
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
assert(x.start === '2026-11-20' && x.end === '2026-11-30', '11 月订购的当月包不被改写');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '真 11 月包出账后');
assert(tv.start === '2026-11-20' && tv.end === '2026-11-30', '出账后日期仍是 11-20～11-30');
assert(tv.active === false, '12 月账期下已到期');

console.log('已存储 start>end 的脏数据（12:55 截图）：到期顺延到订购月，不再把生效日拽回 11 月');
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
assert(tv.start === '2026-12-05', '保留订购日作生效日，现 ' + tv.start);
assert(tv.end === '2026-12-31', '到期顺延到生效月月末，现 ' + tv.end);
assert(tv.active === true, '当前账期 2026-12，窗口在 12 月，生效中');
assert(BSS.adActive(raw), 'adActive 为 true');

BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
assert(x.start <= x.end, 'ensureFields 持久化后存储也不再 start>end（' + x.start + ' ≤ ' + x.end + '）');
assert(x.start === '2026-12-05' && x.end === '2026-12-31' && x.endMonth === '2026-12', '存储纠正为 12-05～12-31');
tv = assertTerm(x, '持久化后交叉脏数据');
assert(tv.active === true, '12 月账期下为生效中');

console.log('14:06 类脏数据：11-01～11-30 但订购 12-05，按订购日重算');
setup('2026-11', '2026-11-01');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期丁', '138-0000-9004');
c.addons = [{
  aid: 'AHEXIAO', paid: '2026-11', month: '2026-11', t: '2026-12-05 14:06:20',
  start: '2026-11-01', end: '2026-11-30', endMonth: '2026-11', effMode: '立即生效', fee: 0
}];
tv = BSS.addonTermView(subOf(c, 'AHEXIAO'));
assert(tv.start === '2026-12-05' && tv.end === '2026-12-31', 'view 即按订购日重算，现 ' + tv.start + '～' + tv.end);
assert(tv.active === true, '账期 11 月但窗口已到 12 月，仍生效中');
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, '14:06 脏数据持久化');
assert(x.start === '2026-12-05' && x.end === '2026-12-31', '存储纠正为 12-05～12-31');
assert(tv.active === true, '纠正后为生效中');

console.log('PR#3 把交叉记录拽成 11-05～11-30 的，加载时再按订购日修回来');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'AHEXIAO', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期戊', '138-0000-9005');
c.addons = [{
  aid: 'AHEXIAO', paid: '2026-11', month: '2026-11', t: '2026-12-05 12:55:01',
  start: '2026-11-05', end: '2026-11-30', endMonth: '2026-11', effMode: '立即生效', fee: 0
}];
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AHEXIAO');
tv = assertTerm(x, 'PR#3 回拉记录');
assert(x.start === '2026-12-05' && x.end === '2026-12-31', '订购日晚于原到期，按 12-05 重算');
assert(tv.active === true, '12 月账期下生效中');

console.log('仅有 start/end、无 month 字段的交叉记录：到期顺延到 12-31');
setup('2026-12', '2026-12-05');
c = openCust('日期己0', '138-0000-9060');
x = { start: '2026-12-05', end: '2026-11-30', t: '2026-12-05 12:55:01' };
tv = BSS.addonTermView(x);
assert(tv.start <= tv.end, '仍不展示 start>end（' + tv.start + ' ≤ ' + tv.end + '）');
assert(tv.start === '2026-12-05' && tv.end === '2026-12-31', '无 catalog 时一次性按一个月顺延');
assert(tv.active === true, '当前账期 2026-12，窗口在 12 月，生效中');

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

console.log('下周期：账期 2026-11 + 墙上 12-05，不得预约已经过去的 2026-12-01');
setup('2026-11', '2026-11-20');
pushAddon({ id: 'ANEXT', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期辛', '138-0000-9008');
assert(S().month === '2026-11', '账期仍为 2026-11');
assert(BSS.today().indexOf('2026-12-') === 0, '墙上日期已进入 12 月，现 ' + BSS.today());
assert(BSS.orderDay() === BSS.today(), '订购日取墙上日期，现 ' + BSS.orderDay());
assert(BSS.nextCycleDate() === '2027-01-01', '下周期为订购日次月 1 日 2027-01-01，现 ' + BSS.nextCycleDate());
assert(BSS.nextCycleDate().indexOf('2026-12-') < 0, '下周期不得落在已经过去的 12 月');
hint = BSS.adValidLine(BSS.byId(S().addons, 'ANEXT'), true);
assert(hint.indexOf('2027-01-01') >= 0 && hint.indexOf('2027-01-31') >= 0, '预告为 2027-01-01～01-31：' + hint);
assert(hint.indexOf('2026-12-01') < 0 && hint.indexOf('2026-12-31') < 0, '预告不再用已经过去的 12-01：' + hint);
var p = BSS.orderAddon(c.id, 'ANEXT', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(!subOf(c, 'ANEXT'), '本月未生效');
assert(p.effDate === '2027-01-01', '预约 2027-01-01 生效，现 ' + p.effDate);
assert(p.effMonth === '2027-01', 'effMonth 与生效日同月，现 ' + p.effMonth);
assert(pendingOf(c, 'ANEXT').effDate === '2027-01-01', '存储的预约日也是 2027-01-01');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(S().month === '2026-12', '一次出账后账期 2026-12');
assert(!subOf(c, 'ANEXT'), '账期刚到 12 月时预约仍未到期');
assert(pendingOf(c, 'ANEXT').effDate === '2027-01-01', '仍预约 2027-01-01');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(S().month === '2027-01', '再出账后账期 2027-01');
x = subOf(c, 'ANEXT');
tv = assertTerm(x, '账期落后的下周期一次性');
assert(tv.start === '2027-01-01', '下周期生效日为 2027-01-01，现 ' + tv.start);
assert(tv.end === '2027-01-31', '一次性当月有效至 2027-01-31，现 ' + tv.end);
assert(tv.active === true, '生效月为生效中');

console.log('下周期：账期已与日历同步（2026-12 / 今天 12-05）仍是 2027-01-01');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'ANEXT', name: '下周期一次性', cycle: '一次性' });
c = openCust('日期辛2', '138-0000-9021');
assert(BSS.nextCycleDate() === '2027-01-01', '同步账期下周期仍是次月 1 日，现 ' + BSS.nextCycleDate());
p = BSS.orderAddon(c.id, 'ANEXT', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert(p.effDate === '2027-01-01' && p.effMonth === '2027-01', '预约 2027-01-01');
assert(!subOf(c, 'ANEXT'), '本月未生效');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ANEXT');
tv = assertTerm(x, '同步账期下周期一次性');
assert(tv.start === '2027-01-01' && tv.end === '2027-01-31', '从生效当月起算 01-01～01-31，现 ' + tv.start + '～' + tv.end);
assert(tv.active === true, '生效月为生效中');

console.log('过一天把模拟日推到订购日之后：下周期跟较晚模拟日所在月的次月 1 日');
setup('2026-12', '2026-12-20');
pushAddon({ id: 'ANEXT', name: '下周期一次性', cycle: '一次性' });
c = openCust('日期辛3', '138-0000-9022');
assert(BSS.simDay() === '2026-12-20' && BSS.today() === '2026-12-05', '模拟日 12-20 晚于墙上 12-05');
assert(BSS.orderDay() === '2026-12-20', '订购日取较晚的模拟日');
assert(BSS.nextCycleDate() === '2027-01-01', '模拟日仍在 12 月，下周期仍是 2027-01-01，现 ' + BSS.nextCycleDate());
p = BSS.orderAddon(c.id, 'ANEXT', [], null, 'next');
assert(p.effDate === '2027-01-01', '过一天后预约仍是 2027-01-01，现 ' + p.effDate);

console.log('已存储下周期预约生效日早于订购日：按订购日次月 1 日纠正');
setup('2026-11', '2026-11-01');
pushAddon({ id: 'ANEXT', name: '全球通卓越钻石卡5000元购机补助（核销生效）', cycle: '一次性' });
c = openCust('日期辛4', '138-0000-9023');
c.pendingAddons = [{
  id: 'PA-DIRTY', aid: 'ANEXT', effMonth: '2026-12', effDate: '2026-12-01',
  t: '2026-12-05 14:31:00', op: '客服', camps: [], extra: {}
}];
c.pendingPlan = { planId: 'PL1', effDate: '2026-12-01', t: '2026-12-05 14:31:00', op: '客服', camps: [] };
tv = BSS.repairedPendingCycle(c.pendingAddons[0]);
assert(tv.effDate === '2027-01-01' && tv.effMonth === '2027-01', 'view 即纠正为 2027-01-01，现 ' + tv.effDate);
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
assert(pendingOf(c, 'ANEXT').effDate === '2027-01-01' && pendingOf(c, 'ANEXT').effMonth === '2027-01', '存储纠正为 2027-01-01');
assert(c.pendingPlan.effDate === '2027-01-01', '套餐下周期预约同样纠正，现 ' + c.pendingPlan.effDate);
delete c.pendingPlan;
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(!subOf(c, 'ANEXT') && pendingOf(c, 'ANEXT'), '出账到 12 月不提前生效');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ANEXT');
tv = assertTerm(x, '纠正后的下周期预约生效');
assert(tv.start === '2027-01-01' && tv.end === '2027-01-31', '纠正后从 1 月起算');

console.log('真·次月预约（11-20 订 12-01）不因墙上已到 12-05 而改写');
setup('2026-11', '2026-11-20');
pushAddon({ id: 'ANEXT', name: '下周期一次性', cycle: '一次性' });
c = openCust('日期辛5', '138-0000-9024');
c.pendingAddons = [{
  id: 'PA-GENUINE', aid: 'ANEXT', effMonth: '2026-12', effDate: '2026-12-01',
  t: '2026-11-20 10:00:00', op: '客服', camps: [], extra: {}
}];
BSS.ensureFields(S());
c = BSS.byId(S().customers, c.id);
assert(pendingOf(c, 'ANEXT').effDate === '2026-12-01' && pendingOf(c, 'ANEXT').effMonth === '2026-12', '订购日早于生效日，保留 12-01');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'ANEXT');
tv = assertTerm(x, '真次月预约出账后');
assert(tv.start === '2026-12-01' && tv.end === '2026-12-31', '11 月订的下周期在 12 月 1 日生效');
assert(tv.active === true, '12 月账期下生效中');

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

console.log('过一天把模拟日推到订购日之后：立即生效跟模拟日');
setup('2026-12', '2026-12-20');
pushAddon({ id: 'AONE', name: '一次性体验包' });
c = openCust('日期癸', '138-0000-9010');
assert(BSS.simDay() === '2026-12-20' && BSS.today() === '2026-12-05', '模拟日 12-20 晚于墙上 12-05');
assert(BSS.orderDay() === '2026-12-20', '订购日取较晚的模拟日');
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AONE');
tv = assertTerm(x, '过一天之后一次性');
assert(tv.start === '2026-12-20', '生效日为模拟日 12-20，现 ' + tv.start);
assert(tv.end === '2026-12-31', '到期仍为该月末');
assert(String(x.t).slice(0, 10) === '2026-12-20', '订购时间日期与生效日一致，现 ' + x.t);

console.log('出账后 S.day=12-01、墙上已是 12-05：立即生效跟订购日 12-05');
setup('2026-12', '2026-12-01');
pushAddon({ id: 'AONE', name: '一次性体验包' });
c = openCust('日期子', '138-0000-9012');
assert(BSS.simDay() === '2026-12-01' && BSS.today() === '2026-12-05', '模拟日落后于墙上同月日期');
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
x = subOf(c, 'AONE');
tv = assertTerm(x, '同月模拟日落后');
assert(tv.start === '2026-12-05' && tv.end === '2026-12-31', '生效日对齐订购日 12-05，现 ' + tv.start + '～' + tv.end);

console.log('正常 12-05～12-31 记录不被改写');
setup('2026-12', '2026-12-05');
pushAddon({ id: 'AONE', name: '一次性体验包' });
c = openCust('日期丑', '138-0000-9013');
c.addons = [{
  aid: 'AONE', paid: '2026-12', month: '2026-12', t: '2026-12-05 14:06:20',
  start: '2026-12-05', end: '2026-12-31', endMonth: '2026-12', effMode: '立即生效', fee: 0
}];
BSS.ensureFields(S());
x = subOf(BSS.byId(S().customers, c.id), 'AONE');
assert(x.start === '2026-12-05' && x.end === '2026-12-31' && x.endMonth === '2026-12', '好记录保持原样');

console.log('有效期 3 个月且窗口已覆盖订购日：不因账期落后而改写');
setup('2026-11', '2026-11-01');
pushAddon({ id: 'AM3', name: '季包', cycle: '包月', validMonths: 3, price: 10 });
c = openCust('日期寅', '138-0000-9014');
c.addons = [{
  aid: 'AM3', paid: '2026-11', month: '2026-11', t: '2026-12-05 14:06:20',
  start: '2026-11-01', end: '2027-01-31', endMonth: '2027-01', effMode: '立即生效', fee: 10
}];
BSS.ensureFields(S());
x = subOf(BSS.byId(S().customers, c.id), 'AM3');
assert(x.start === '2026-11-01' && x.end === '2027-01-31', '订购日仍在有效期内，不重算');
assert(BSS.adActive(x) === true, '季包仍生效中');

console.log('applyAddonTerm：按生效月计算到期；无法形成合法窗口则拒绝');
setup('2026-11', '2026-11-20');
var aOne = pushAddon({ id: 'AONE', name: '一次性' });
var ex = BSS.applyAddonTerm({}, aOne, '2026-12-05');
assert(ex.start === '2026-12-05' && ex.end === '2026-12-31', '传入 12-05 则按生效月算到 12-31，而不是账期 11 月末');
throws(function () { BSS.applyAddonTerm({}, aOne, '2026-11-31'); }, /有效期截止日期早于生效日期/, '生效日晚于该月月末时拒绝订购');
assert(BSS.orderDay() === BSS.today(), '无显式 start 时默认 orderDay 为墙上日期');
ex = BSS.applyAddonTerm({}, aOne);
assert(ex.start === BSS.today() && ex.end === '2026-12-31', '默认立即生效窗口跟订购日，现 ' + ex.start + '～' + ex.end);

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
