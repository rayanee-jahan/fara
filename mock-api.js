// ============================================================
// mock-api.js — شبیه‌ساز محلی Google Apps Script برای تست فرانت
// فقط وقتی API_URL === 'LOCAL_MOCK' در shop-config.js فعال می‌شود.
// در تولید حذف نمی‌شود؛ چون Shop API واقعی جایگزینش می‌شود.
// ============================================================
'use strict';

function createMockAPI(){
  // ذخیره‌سازی در حافظه مرورگر (localStorage با کلید جدا)
  const KEY = 'fara_mock_orders';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const saveDB = db => localStorage.setItem(KEY, JSON.stringify(db));
  let seq = Number(localStorage.getItem('fara_mock_seq') || 0);

  const now = () => new Date().toISOString();

  // ⚠️ فقط شبیه‌ساز تست محلی است؛ admin.html با این کلید آزمایشی وارد می‌شود.
  // این کلید در بک‌اند واقعی (Apps Script) هیچ نقشی ندارد و فایل هم در تولید
  // آپلود نمی‌شود (به‌هرحال مقدار test123 محرمانه نیست).
  const MOCK_ADMIN_KEY = 'test123';

  return {
    async getPrices(){
      // شبیه‌سازی: پکیج‌هایی که «مدیر» در حالت واقعی در تب Prices قیمت داده
      return { ok: true, prices: JSON.parse(localStorage.getItem('fara_mock_prices') || '{}') };
    },
    async createOrder(order){
      await new Promise(r => setTimeout(r, 600)); // شبیه‌سازی تأخیر شبکه
      // اعتبارسنجی سمت سرور (در Apps Script واقعی هم تکرار می‌شود)
      const errs = [];
      const c = order.customer || {};
      if (!c.name || c.name.trim().length < 3) errs.push('نام نامعتبر');
      if (!/^09\d{9}$/.test((c.phone||'').trim())) errs.push('موبایل نامعتبر');
      if (!c.address || c.address.trim().length < 10) errs.push('آدرس نامعتبر');
      if (!Array.isArray(order.items) || !order.items.length) errs.push('سبد خالی');
      if (errs.length) return { ok: false, error: errs.join(' — ') };

      seq += 1; localStorage.setItem('fara_mock_seq', String(seq));
      const id = 'mock-' + Date.now() + '-' + seq;
      const code = SHOP_CONFIG.ORDER_PREFIX + '-' + String(seq).padStart(5, '0');
      const db = load();
      db.push({
        id, code, seq,
        createdAt: now(),
        customer: c,
        items: order.items,
        itemsTotalRials: order.itemsTotalRials,
        shippingRials: order.shippingRials,
        totalRials: order.totalRials,
        receiptUploaded: false, receiptFile: null,
        payStatus: 'waitpay', orderStatus: 'new',
        adminNote: '',
      });
      saveDB(db);
      return { ok: true, id, code, total: order.totalRials };
    },

    async uploadReceipt(orderId, fileName, mime, b64){
      await new Promise(r => setTimeout(r, 700));
      const db = load();
      const o = db.find(x => x.id === orderId);
      if (!o) return { ok: false, error: 'سفارش یافت نشد' };
      o.receiptUploaded = true;
      o.receiptFile = { fileName, mime, size: b64.length };
      o.orderStatus = 'receipt'; // منتظر تأیید رسید
      saveDB(db);
      return { ok: true };
    },

    async getStatus(code, phone){
      await new Promise(r => setTimeout(r, 500));
      const db = load();
      const o = db.find(x => x.code === code && x.customer.phone === phone.trim());
      if (!o) return { ok: false, error: 'not-found' };
      const PAY = { waitpay:['waitpay','منتظر پرداخت'], receipt:['receipt','رسید دریافت شد'], paidok:['paidok','پرداخت تأیید شد'], reject:['cancel','پرداخت رد شد'] };
      const ORD = { new:['waitpay','ثبت سفارش'], receipt:['receipt','منتظر تأیید رسید'], prep:['prep','در حال آماده‌سازی'], sent:['sent','ارسال شد'], done:['done','تکمیل شد'], cancel:['cancel','لغو شد'] };
      return { ok: true, code: o.code, total: o.totalRials,
        payStatus: PAY[o.payStatus][0], payStatusLabel: PAY[o.payStatus][1],
        orderStatus: ORD[o.orderStatus][0], orderStatusLabel: ORD[o.orderStatus][1],
        dateFa: new Date(o.createdAt).toLocaleString('fa-IR'), receiptUploaded: o.receiptUploaded };
    },
  };
}
