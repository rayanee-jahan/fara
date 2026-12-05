// ============================================================
// shop-app.js — فروشگاه انتشارات فرا (فرانت‌اند)
// وابستگی‌ها: shop-config.js + داده کتاب‌ها (#bookdata) روی صفحه
// ============================================================
'use strict';

const FA_D = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const FA_N = n => FA_D(Math.round(n).toLocaleString('en-US')).replace(/,/g, '٬');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const BOOKS = JSON.parse(document.getElementById('bookdata').textContent).items;
const PRICE = {}; BOOKS.forEach(b => { if (b.p != null && b.c !== 'بسته‌ها') PRICE[b.t] = b.p; }); // ریال — قیمت‌های پایه از کاتالوگ
const TITLES = Object.keys(PRICE);

/* ---------- API: واقعی یا شبیه‌ساز محلی ---------- */
let API;
if (SHOP_CONFIG.API_URL === 'LOCAL_MOCK') {
  // شبیه‌ساز محلی برای تست بدون گوگل — در تولید API_URL واقعی جایگزین می‌شود
  API = createMockAPI();
} else {
  API = {
    async createOrder(o)  { return gsPost({action:'createOrder', order:o}); },
    async uploadReceipt(id, name, mime, b64) { return gsPost({action:'uploadReceipt', orderId:id, fileName:name, mimeType:mime, dataB64:b64}); },
    async getStatus(id, phone) { return gsGet({action:'status', orderId:id, phone}); },
    async getPrices() { return gsGet({action:'prices'}); },
  };
}
async function gsPost(body){
  const r = await fetch(SHOP_CONFIG.API_URL, {method:'POST', body: JSON.stringify(body)});
  return r.json();
}
async function gsGet(params){
  const r = await fetch(SHOP_CONFIG.API_URL + '?' + new URLSearchParams(params));
  return r.json();
}

/* ---------- سبد خرید ---------- */
let cart = {};
try { cart = JSON.parse(localStorage.getItem('fara_cart') || '{}'); } catch { cart = {}; }
const saveCart = () => { try { localStorage.setItem('fara_cart', JSON.stringify(cart)); } catch {} };

const cartTotalRials = () => Object.entries(cart).reduce((s,[t,q]) => s + (PRICE[t]||0)*q, 0);
const cartCount = () => Object.values(cart).reduce((s,q)=>s+q, 0);
// ⭐ کد تخفیفِ اعمال‌شده (بعد از اعتبارسنجی موفق؛ case‌حساس نیست)
// discount فقط وقتی مقدار دارد که کد واقعاً معتبر و اعمال شده باشد.
let discount = { code: '', percent: 0 };
// ⭐ ارسال رایگان: فقط اگر کد تخفیف معتبر «اعمال شده» باشد AND مجموع نسخه‌ها ≥ حد
const freeShipping = () => !!discount.code && cartCount() >= SHOP_CONFIG.FREE_SHIPPING_MIN_QTY;
const shippingRials = () => !cartCount() || freeShipping() ? 0 : SHOP_CONFIG.SHIPPING * 10;
const discountRials = () => discount.code ? Math.round(cartTotalRials() * discount.percent / 100) : 0;
const grandTotalRials = () => cartTotalRials() - discountRials() + shippingRials();

/* ---------- عناصر سبد (ساخته‌شده با همان زبان طراحی سایت) ---------- */
function buildCartUI(){
  const css = document.createElement('style'); css.textContent = `
.card .add-btn{display:block;width:100%;margin-top:12px;padding:9px 0;border:none;border-radius:10px;background:var(--green);color:#fff;font-family:inherit;font-size:.85rem;font-weight:700;cursor:pointer;transition:.2s}
.card .add-btn:hover{background:var(--green-dark);transform:translateY(-1px)}
.card .add-btn.in-cart{background:var(--gold-soft);color:#7a5d0a;border:1.5px dashed var(--gold)}
.cart-fab{position:fixed;bottom:22px;left:22px;z-index:90;display:flex;align-items:center;gap:10px;background:var(--green);color:#fff;border:none;border-radius:999px;padding:13px 22px;font-family:inherit;font-size:.95rem;font-weight:800;cursor:pointer;box-shadow:0 12px 30px rgba(8,55,48,.35);transition:.2s}
.cart-fab:hover{background:var(--green-dark)}
.cart-fab .badge{background:var(--gold);color:#3c2f05;min-width:26px;height:26px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:.85rem}
.cart-overlay{position:fixed;inset:0;z-index:95;background:rgba(8,55,48,.45);opacity:0;pointer-events:none;transition:.25s}
.cart-overlay.open{opacity:1;pointer-events:auto}
.cart-drawer{position:fixed;top:0;bottom:0;left:0;z-index:100;width:min(430px,94vw);background:#fff;box-shadow:0 0 50px rgba(0,0,0,.25);transform:translateX(-105%);transition:.28s;display:flex;flex-direction:column}
.cart-drawer.open{transform:none}
.cart-head{padding:18px 22px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between}
.cart-head h3{color:var(--green-deep);font-size:1.05rem}
.cart-close{background:none;border:none;font-size:1.5rem;color:var(--ink-soft);cursor:pointer}
.cart-body{flex:1;overflow-y:auto;padding:10px 22px}
.ci{display:flex;align-items:center;gap:8px;padding:12px 0;border-bottom:1px solid var(--line);font-size:.88rem}
.ci .t{flex:1;font-weight:700}
.ci .qty{display:flex;align-items:center;gap:5px}
.ci .qty button{width:27px;height:27px;border-radius:8px;border:1px solid var(--line);background:var(--paper);cursor:pointer;font-weight:800;color:var(--green-deep)}
.ci .qty button:disabled{opacity:.35;cursor:default}
.ci .qty span{min-width:22px;text-align:center;font-weight:800}
.ci .lp{color:var(--ink-soft);font-size:.78rem;min-width:88px;text-align:left}
.ci .rm{background:none;border:none;color:#b3392f;cursor:pointer;font-size:1rem}
.cart-empty{text-align:center;color:var(--ink-soft);padding:40px 0;line-height:2.2}
.cart-foot{border-top:1px solid var(--line);padding:14px 22px;background:var(--paper)}
.cart-row{display:flex;justify-content:space-between;font-size:.9rem;padding:3px 0}
.cart-row.total{font-weight:800;color:var(--green-deep);font-size:1.02rem;border-top:1px dashed var(--line);margin-top:6px;padding-top:8px}
.ship-hint{font-size:.72rem;color:var(--gold);font-weight:700;text-align:center;padding:4px 0}
.rm-discount{background:none;border:none;color:#b3392f;font-size:.75rem;cursor:pointer;font-family:inherit;padding:2px 0;text-decoration:underline}
.discount-box{border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:6px}
.btn{padding:11px 24px;border-radius:999px;font-family:inherit;font-weight:800;font-size:.92rem;border:none;cursor:pointer;transition:.2s}
.btn-primary{background:var(--green);color:#fff}.btn-primary:hover{background:var(--green-dark)}
.btn-primary:disabled{opacity:.55;cursor:wait}
.btn-ghost{background:transparent;border:1.5px solid var(--line);color:var(--ink-soft)}
.btn-gold{background:linear-gradient(135deg,#e3c25a,#c9a227);color:#3c2f05;box-shadow:0 8px 22px rgba(201,162,39,.35)}
.cart-form label{display:block;font-size:.8rem;font-weight:700;color:var(--ink-soft);margin:8px 0 3px}
.cart-form input,.cart-form select,.cart-form textarea{width:100%;border:1.5px solid var(--line);border-radius:10px;padding:9px 12px;font-family:inherit;font-size:.88rem;background:#fff;box-sizing:border-box}
.cart-form input:focus,.cart-form select:focus,.cart-form textarea:focus{outline:none;border-color:var(--green)}
.cart-form textarea{resize:vertical;min-height:56px}
.cart-err{background:#fdecea;border:1px solid #f5c6c0;color:#b3392f;border-radius:10px;padding:8px 12px;font-size:.8rem;margin-top:10px;display:none;line-height:1.8}
.cart-err.show{display:block}
.cart-note{font-size:.72rem;color:var(--ink-soft);margin-top:8px;text-align:center;line-height:1.8}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(max-width:420px){.row2{grid-template-columns:1fr}}
.chk-steps{display:flex;gap:6px;margin-bottom:12px}
.chk-steps .st{flex:1;text-align:center;font-size:.72rem;font-weight:700;color:var(--ink-soft);padding:6px 2px;border-radius:8px;background:var(--paper)}
.chk-steps .st.on{background:var(--green);color:#fff}
.card-pay{background:#fff;border:1.5px dashed var(--gold);border-radius:14px;padding:16px;margin:10px 0;text-align:center}
.card-pay .num{font-size:1.12rem;font-weight:900;letter-spacing:1px;direction:ltr;color:var(--green-deep);margin:8px 0}
.card-pay .copy{margin-top:8px}
.receipt-up{border:1.5px dashed var(--line);border-radius:14px;padding:18px;text-align:center;margin-top:12px}
.receipt-up img{max-width:100%;max-height:180px;border-radius:10px;margin-top:10px}
.receipt-up .hint{font-size:.78rem;color:var(--ink-soft);line-height:1.9}
.order-banner{background:rgba(14,110,92,.08);border:1px solid var(--line);border-radius:12px;padding:12px 16px;font-size:.85rem;margin-bottom:12px;line-height:2}
.order-code{font-weight:900;color:var(--green-deep);font-size:1.05rem}
.badge-st{display:inline-block;padding:3px 12px;border-radius:999px;font-size:.75rem;font-weight:700}
.st-waitpay{background:#fff3cd;color:#7a5d0a}.st-receipt{background:#e2e8f0;color:#334155}
.st-paidok{background:#d1f2e3;color:#0a4f42}.st-prep{background:#dbeafe;color:#1e40af}
.st-sent{background:#ede9fe;color:#5b21b6}.st-done{background:#d1f2e3;color:#083730}
.st-cancel{background:#fdecea;color:#b3392f}
`;
  document.head.appendChild(css);

  const drawer = document.createElement('div');
  drawer.className = 'cart-drawer';
  drawer.innerHTML = `
    <div class="cart-head"><h3 id="cartTitle">🛒 سبد خرید</h3><button class="cart-close" aria-label="بستن">×</button></div>
    <div class="cart-body" id="cartBody"></div>
    <div class="cart-foot" id="cartFoot"></div>`;
  const overlay = document.createElement('div'); overlay.className = 'cart-overlay';
  const fab = document.createElement('button'); fab.className = 'cart-fab';
  fab.innerHTML = `🛒 سبد خرید <span class="badge">۰</span>`;
  document.body.append(overlay, drawer, fab);

  const grid = document.getElementById('grid');
  grid.addEventListener('click', e => {
    const btn = e.target.closest('.add-btn'); if(!btn) return;
    const t = btn.dataset.add;
    cart[t] = Math.min((cart[t]||0) + 1, SHOP_CONFIG.MAX_QTY);
    saveCart(); renderAll();
  });

  fab.addEventListener('click', openCart);
  overlay.addEventListener('click', closeCart);
  drawer.querySelector('.cart-close').addEventListener('click', closeCart);

  return { drawer, overlay, fab, body: drawer.querySelector('#cartBody'), foot: drawer.querySelector('#cartFoot'), title: drawer.querySelector('#cartTitle') };
}

let UI;
function openCart(){ renderAll('cart'); UI.drawer.classList.add('open'); UI.overlay.classList.add('open'); }
function closeCart(){ UI.drawer.classList.remove('open'); UI.overlay.classList.remove('open'); }

/* ---------- رندر مراحل داخل کشو: سبد → اطلاعات → پرداخت/رسید ---------- */
let step = 'cart'; // cart | info | pay
let lastOrder = null; // سفارش ثبت‌شده: {code, id, ...}
let receiptFile = null;

function renderAll(force){
  if (force) step = force;
  paintAddButtons();
  UI.fab.querySelector('.badge').textContent = FA_D(cartCount());
  if (step === 'cart') renderCartStep();
  else if (step === 'info') renderInfoStep();
  else if (step === 'pay') renderPayStep();
}

function paintAddButtons(){
  document.querySelectorAll('.add-btn').forEach(btn => {
    const n = cart[btn.dataset.add] || 0;
    btn.classList.toggle('in-cart', n > 0);
    btn.textContent = n > 0 ? `در سبد (${FA_D(n)}) — افزودن بیشتر` : 'افزودن به سبد خرید';
  });
}

function renderCartStep(){
  UI.title.textContent = '🛒 سبد خرید';
  const entries = Object.entries(cart).filter(([t]) => PRICE[t]);
  UI.body.innerHTML = entries.length ? entries.map(([t,q]) => `
    <div class="ci">
      <div class="t">${esc(t)}</div>
      <div class="qty">
        <button data-dec="${esc(t)}" ${q<=1?'disabled':''}>−</button><span>${FA_D(q)}</span>
        <button data-inc="${esc(t)}" ${q>=SHOP_CONFIG.MAX_QTY?'disabled':''}>+</button>
      </div>
      <div class="lp">${FA_N(PRICE[t]/10*q)} تومان</div>
      <button class="rm" data-rm="${esc(t)}" title="حذف">🗑</button>
    </div>`).join('')
    : `<div class="cart-empty">سبد خرید خالی است.<br>از فهرست کتاب‌ها انتخاب کنید.</div>`;

  UI.foot.innerHTML = entries.length ? `
    <div class="cart-row"><span>جمع کتاب‌ها (${FA_D(cartCount())} نسخه)</span><span>${FA_N(cartTotalRials()/10)} تومان</span></div>
    <div class="discount-box">
      ${discount.code
        ? `<div class="cart-row"><span>تخفیف «${esc(discount.code)}» (${FA_D(discount.percent)}٪)</span><span style="color:var(--green)">−${FA_N(discountRials()/10)} تومان</span></div>
           <button class="rm-discount" id="rmDiscount">✕ حذف کد تخفیف</button>`
        : `<div style="display:flex;gap:8px;margin:6px 0">
             <input id="discountInput" placeholder="کد تخفیف دارید؟" style="flex:1;padding:8px 12px;border:1.5px solid var(--line);border-radius:10px;font-family:inherit;font-size:.85rem">
             <button class="btn btn-gold" id="applyDiscount" style="padding:8px 16px;font-size:.82rem">اعمال</button>
           </div>`}
    </div>
    <div class="cart-row"><span>هزینه ارسال</span>
      <span>${freeShipping() ? '<b style="color:var(--green)">ارسال رایگان 🎉</b>' : FA_N(shippingRials()/10) + ' تومان'}</span></div>
    ${!freeShipping() ? `<div class="ship-hint">✨ با کد تخفیف «gahnameh» و خرید ${FA_D(SHOP_CONFIG.FREE_SHIPPING_MIN_QTY)} نسخه یا بیشتر، ارسال رایگان می‌شود</div>` : ''}
    <div class="cart-row total"><span>مبلغ نهایی</span><span>${FA_N(grandTotalRials()/10)} تومان</span></div>
    <div style="display:flex;gap:10px;margin-top:12px">
      <button class="btn btn-ghost" id="clearCart">خالی کردن</button>
      <button class="btn btn-primary" style="flex:1" id="toInfo">ادامه خرید</button>
    </div>` : '';
}

function renderInfoStep(){
  UI.title.textContent = '📝 اطلاعات خریدار';
  const saved = JSON.parse(localStorage.getItem('fara_customer') || '{}');
  UI.body.innerHTML = `
    <div class="chk-steps"><div class="st on">۱. سبد</div><div class="st on">۲. اطلاعات</div><div class="st">۳. پرداخت</div></div>
    <div class="order-banner" style="line-height:2.2">
      جمع کتاب‌ها (${FA_D(cartCount())} نسخه): <b>${FA_N(cartTotalRials()/10)} تومان</b><br>
      ${discount.code ? `تخفیف «${esc(discount.code)}» (${FA_D(discount.percent)}٪): <b style="color:var(--green)">−${FA_N(discountRials()/10)} تومان</b><br>` : ''}
      ارسال: <b>${freeShipping() ? 'رایگان 🎉' : FA_N(shippingRials()/10) + ' تومان'}</b><br>
      مبلغ نهایی: <b>${FA_N(grandTotalRials()/10)} تومان</b>
    </div>
    <form class="cart-form" id="infoForm">
      <label>نام و نام خانوادگی *</label><input name="name" required maxlength="80" value="${esc(saved.name||'')}">
      <label>شماره موبایل *</label><input name="phone" required inputmode="numeric" pattern="09[0-9]{9}" maxlength="11" value="${esc(saved.phone||'')}" placeholder="09xxxxxxxxx">
      <div class="row2">
        <div><label>استان *</label><input name="province" required maxlength="30" value="${esc(saved.province||'')}"></div>
        <div><label>شهر *</label><input name="city" required maxlength="40" value="${esc(saved.city||'')}"></div>
      </div>
      <label>آدرس کامل *</label><textarea name="address" required maxlength="300">${esc(saved.address||'')}</textarea>
      <label>کد پستی (اختیاری)</label><input name="postal" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${esc(saved.postal||'')}">
      <label>توضیحات سفارش (اختیاری)</label><textarea name="note" maxlength="500">${esc(saved.note||'')}</textarea>
      <div class="cart-err" id="infoErr"></div>
      <div style="display:flex;gap:10px;margin-top:14px">
        <button type="button" class="btn btn-ghost" id="backCart">بازگشت</button>
        <button type="submit" class="btn btn-primary" style="flex:1">ثبت سفارش</button>
      </div>
    </form>`;
}

async function renderPayStep(){
  UI.title.textContent = '💳 پرداخت و بارگذاری رسید';
  const o = lastOrder;
  UI.body.innerHTML = `
    <div class="chk-steps"><div class="st on">۱. سبد</div><div class="st on">۲. اطلاعات</div><div class="st on">۳. پرداخت</div></div>
    <div class="order-banner">
      ✅ سفارش شما ثبت شد.<br>
      کد سفارش: <span class="order-code">${esc(o.code)}</span><br>
      مبلغ قابل پرداخت: <b>${FA_N(o.total/10)} تومان</b>
    </div>
    <div class="card-pay">
      <div style="font-size:.8rem;color:var(--ink-soft)">${esc(SHOP_CONFIG.CARD.bank)} — کارت‌به‌کارت</div>
      <div class="num" id="cardNum">${esc(SHOP_CONFIG.CARD.number)}</div>
      <div style="font-size:.82rem">به نام: <b>${esc(SHOP_CONFIG.CARD.holder)}</b></div>
      <button class="btn btn-gold copy" id="copyCard">کپی شماره کارت</button>
    </div>
    <p style="font-size:.82rem;line-height:2;color:var(--ink-soft)">لطفاً مبلغ سفارش را به شماره کارت بالا واریز کنید و تصویر رسید پرداخت را در همین صفحه بارگذاری کنید. سفارش شما پس از بررسی و تأیید پرداخت توسط واحد فروش نهایی خواهد شد.</p>
    <div class="receipt-up" id="receiptBox">
      <div class="hint">📷 تصویر رسید پرداخت (JPG / PNG / WEBP — حداکثر ${FA_D(SHOP_CONFIG.MAX_RECEIPT_MB)} مگابایت)</div>
      <input type="file" id="receiptFile" accept=".jpg,.jpeg,.png,.webp" style="display:none">
      <div style="margin-top:10px"><button class="btn btn-primary" id="pickReceipt">انتخاب تصویر رسید</button></div>
      <div id="receiptPreview"></div>
      <div class="cart-err" id="payErr"></div>
    </div>
    <div class="cart-note">کد سفارش را نگه دارید — از صفحه «رهگیری سفارش» می‌توانید وضعیت را دنبال کنید.<br>
    <a href="invoice.html?order=${encodeURIComponent(o.id)}" target="_blank" style="color:var(--green);font-weight:700">مشاهده و چاپ فاکتور</a></div>`;
  UI.foot.innerHTML = `<button class="btn btn-ghost" style="width:100%" id="doneBtn">بستن</button>`;
}

/* ---------- تعامل مراحل ---------- */
async function onDrawerClick(e){
  const t = e.target;
  const dec = t.closest('[data-dec]'), inc = t.closest('[data-inc]'), rm = t.closest('[data-rm]');
  if (dec){ const k = dec.dataset.dec; cart[k] = Math.max((cart[k]||1)-1,0); if(!cart[k]) delete cart[k]; saveCart(); renderAll(); return; }
  if (inc){ const k = inc.dataset.inc; cart[k] = Math.min((cart[k]||0)+1, SHOP_CONFIG.MAX_QTY); saveCart(); renderAll(); return; }
  if (rm){ delete cart[rm.dataset.rm]; saveCart(); renderAll(); return; }
  if (t.id === 'clearCart'){ if(confirm('سبد خرید خالی شود؟')){ cart={}; discount={code:'',percent:0}; saveCart(); renderAll(); } return; }
  if (t.id === 'applyDiscount'){
    const inp = UI.body.querySelector('#discountInput') || UI.foot.querySelector('#discountInput');
    const code = (inp?.value || '').trim().toLowerCase();
    const def = SHOP_CONFIG.DISCOUNT_CODES[code];
    if (!code) return;
    if (!def){
      // خطای فارسی واضح؛ سبد بدون تغییر می‌ماند
      let errEl = UI.foot.querySelector('#discErr');
      if (!errEl){
        errEl = document.createElement('div');
        errEl.id = 'discErr';
        errEl.className = 'cart-err show';
        errEl.style.marginTop = '6px';
        UI.foot.querySelector('.discount-box').appendChild(errEl);
      }
      errEl.textContent = '❌ کد تخفیف وارد شده معتبر نیست. دوباره بررسی کنید یا بدون کد ادامه دهید.';
      setTimeout(() => errEl?.remove(), 4000);
      return;
    }
    discount = { code, percent: def.percent };
    renderAll();
    return;
  }
  if (t.id === 'rmDiscount'){ discount = {code:'',percent:0}; renderAll(); return; }
  if (t.id === 'toInfo'){ if(!cartCount()) return; renderAll('info'); return; }
  if (t.id === 'backCart'){ renderAll('cart'); return; }
  if (t.id === 'copyCard'){
    await navigator.clipboard.writeText(SHOP_CONFIG.CARD.number.replace(/-/g,'')).catch(()=>{});
    t.textContent = 'کپی شد ✓'; setTimeout(()=>{ t.textContent='کپی شماره کارت'; },1500); return;
  }
  if (t.id === 'pickReceipt'){ UI.body.querySelector('#receiptFile').click(); return; }
  if (t.id === 'doneBtn'){ closeCart(); return; }
}

async function onDrawerSubmit(e){
  e.preventDefault();
  const errEl = UI.body.querySelector('#infoErr');
  errEl.classList.remove('show');
  if (e.target.id !== 'infoForm') return;

  const f = new FormData(e.target);
  const customer = Object.fromEntries(f.entries());
  // اعتبارسنجی دقیق سمت کلاینت (سمت سرور هم تکرار می‌شود)
  const errs = [];
  if (customer.name.trim().length < 3) errs.push('نام و نام خانوادگی را کامل وارد کنید.');
  if (!/^09\d{9}$/.test(customer.phone.trim())) errs.push('شماره موبایل باید ۰۹... و ۱۱ رقم باشد.');
  if (customer.province.trim().length < 2) errs.push('استان را وارد کنید.');
  if (customer.city.trim().length < 2) errs.push('شهر را وارد کنید.');
  if (customer.address.trim().length < 10) errs.push('آدرس کامل را وارد کنید.');
  if (customer.postal && !/^\d{10}$/.test(customer.postal)) errs.push('کد پستی باید ۱۰ رقم باشد.');
  const entries = Object.entries(cart).filter(([t]) => PRICE[t]);
  if (!entries.length) errs.push('سبد خرید خالی است.');
  if (errs.length){ errEl.innerHTML = errs.map(esc).join('<br>'); errEl.classList.add('show'); return; }

  localStorage.setItem('fara_customer', JSON.stringify(customer));

  // جلوگیری از سفارش تکراری: قفل تا پایان ثبت
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'در حال ثبت…';
  try {
    const order = {
      customer,
      items: entries.map(([title, qty]) => ({ title, qty, unitRials: PRICE[title] })),
      itemsTotalRials: cartTotalRials(),
      discountCode: discount.code, // سرور خودش اعتبارسنجی و محاسبه می‌کند
      shippingRials: shippingRials(),
      totalRials: grandTotalRials(),
    };
    const res = await API.createOrder(order);
    if (!res.ok) throw new Error(res.error || 'خطا در ثبت سفارش');
    lastOrder = res;
    localStorage.setItem('fara_last_order', JSON.stringify({ id: res.id, code: res.code, phone: customer.phone }));
    cart = {}; saveCart();
    renderAll('pay');
  } catch (ex) {
    errEl.textContent = 'ثبت سفارش انجام نشد: ' + (ex.message || 'خطای شبکه') + ' — دوباره تلاش کنید.';
    errEl.classList.add('show');
  } finally { btn.disabled = false; btn.textContent = 'ثبت سفارش'; }
}

async function onReceiptPick(input){
  const errEl = UI.body.querySelector('#payErr');
  errEl.classList.remove('show');
  const file = input.files[0];
  if (!file) return;
  // بررسی نوع واقعی فایل
  const okTypes = ['image/jpeg','image/png','image/webp'];
  if (!okTypes.includes(file.type)) { errEl.textContent = 'فرمت فایل مجاز نیست (فقط JPG / PNG / WEBP).'; errEl.classList.add('show'); return; }
  if (file.size > SHOP_CONFIG.MAX_RECEIPT_MB * 1024 * 1024) { errEl.textContent = `حجم فایل بیش از ${FA_D(SHOP_CONFIG.MAX_RECEIPT_MB)} مگابایت است.`; errEl.classList.add('show'); return; }

  const prev = UI.body.querySelector('#receiptPreview');
  prev.innerHTML = `<div style="margin-top:10px;font-size:.8rem;color:var(--ink-soft)">در حال بارگذاری…</div>`;
  const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
  try {
    const res = await API.uploadReceipt(lastOrder.id, file.name, file.type, b64);
    if (!res.ok) throw new Error(res.error || 'خطا');
    const url = URL.createObjectURL(file);
    prev.innerHTML = `
      <img src="${url}" alt="پیش‌نمایش رسید">
      <div style="font-size:.8rem;color:var(--green);font-weight:700;margin-top:8px">✅ رسید با موفقیت ارسال شد. منتظر تأیید واحد فروش باشید.</div>
      <button class="btn btn-ghost" id="repick" style="margin-top:8px">انتخاب تصویر دیگر</button>`;
  } catch (ex) {
    prev.innerHTML = '';
    errEl.textContent = 'بارگذاری انجام نشد: ' + (ex.message || 'خطای شبکه');
    errEl.classList.add('show');
  }
}

/* ---------- رهگیری سفارش (فقط با کد + موبایل) ---------- */
function buildTrackUI(){
  const btn = document.createElement('button');
  btn.className = 'cart-fab';
  btn.style.cssText = 'bottom:80px;background:var(--gold);color:#3c2f05';
  btn.textContent = '📦 رهگیری سفارش';
  document.body.appendChild(btn);
  btn.addEventListener('click', async () => {
    const last = JSON.parse(localStorage.getItem('fara_last_order') || '{}');
    const code = prompt('کد سفارش خود را وارد کنید (مثال: FRA-1405-00001)', last.code || '');
    if (!code) return;
    const phone = prompt('شماره موبایلی که با آن سفارش دادید:', last.phone || '');
    if (!phone) return;
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:120;background:rgba(8,55,48,.45);display:flex;align-items:center;justify-content:center;padding:20px';
    box.innerHTML = `<div style="background:#fff;border-radius:18px;padding:26px;max-width:420px;width:100%;max-height:80vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.3)"><div id="trackIn">در حال بررسی…</div><button class="btn btn-ghost" style="margin-top:14px;width:100%" onclick="this.parentElement.parentElement.remove()">بستن</button></div>`;
    document.body.appendChild(box);
    const inn = box.querySelector('#trackIn');
    try {
      const r = await API.getStatus(code.trim(), phone.trim());
      if (!r.ok) throw new Error(r.error || 'یافت نشد');
      inn.innerHTML = `
        <h3 style="color:var(--green-deep);margin-bottom:10px">سفارش ${esc(r.code)}</h3>
        <div style="font-size:.9rem;line-height:2.2">
          <span class="badge-st st-${r.payStatus}">${esc(r.payStatusLabel)}</span>
          <span class="badge-st st-${r.orderStatus}" style="margin-right:6px">${esc(r.orderStatusLabel)}</span><br>
          مبلغ: <b>${FA_N(r.total/10)} تومان</b><br>
          تاریخ ثبت: ${esc(r.dateFa)}<br>
          ${r.receiptUploaded ? '✅ رسید شما دریافت شده است.' : '⚠️ هنوز رسیدی بارگذاری نشده است.'}
        </div>`;
    } catch (ex) {
      inn.innerHTML = `<div style="color:#b3392f;font-size:.9rem">${esc(ex.message)}<br>کد سفارش یا شماره موبایل درست نیست.</div>`;
    }
  });
}

/* ---------- درج دکمه خرید روی کارت‌ها با حفظ رندر اصلی سایت ---------- */
// باید قبل از initShop انجام شود تا render مجدد دکمه‌ها را بیاورد
const _origCardHTML = cardHTML;
cardHTML = function(b, i){
  let html = _origCardHTML(b, i);
  const buyable = (b.c !== 'نشریه') && (b.p != null || PRICE[b.t] != null);
  if (buyable) {
    const t = b.t.replace(/"/g, '&quot;');
    html = html.replace('</article>', `<button class="add-btn" data-add="${t}">افزودن به سبد خرید</button></article>`);
  }
  // پکیج بدون قیمت در HTML ولی با قیمت سروری: قیمت واقعی جایگزین «تماس بگیرید»
  if (b.p == null && PRICE[b.t] != null) {
    const p = PRICE[b.t];
    const priceHtml = `<div class="price"><div class="t">${FA_N(p/10)}<small>تومان</small></div><div class="r">${FA_N(p)} ریال</div></div>`;
    html = html.replace(/<div class="price"><div class="t">تماس بگیرید<\/div><\/div>/, priceHtml);
  }
  return html;
};

/* ---------- راه‌اندازی ---------- */
function initShop(){
  UI = buildCartUI();
  UI.drawer.addEventListener('click', onDrawerClick);
  UI.drawer.addEventListener('submit', onDrawerSubmit);
  UI.drawer.addEventListener('change', e => { if (e.target.id === 'receiptFile') onReceiptPick(e.target); });
  buildTrackUI();
  renderAll();
  // بازرندر کارت‌ها با cardHTML جدید (تابع render اصلی سایت)
  try { render(); } catch (e) { console.warn('re-render failed', e); }
  // دریافت قیمت‌های سرور (شامل پکیج‌های دارای قیمت) و بازرندر دکمه‌ها
  refreshServerPrices();
}

/* قیمت پکیج‌ها و هر تغییر قیمت از سرور می‌آید؛ کتاب‌های تکی fallback کاتالوگ HTML هستند */
async function refreshServerPrices(){
  try {
    if (typeof API.getPrices !== 'function') return;
    const r = await API.getPrices();
    if (r && r.ok && r.prices) {
      Object.assign(PRICE, r.prices); // فقط اضافه/بازنویسی — حذف نمی‌کند
      try { render(); } catch (e) {}
      renderAll();
    }
  } catch (e) { /* اگر سرور پاسخ نداد، سایت با قیمت‌های کاتالوگ کار می‌کند */ }
}

// اجرا: اگر DOM آماده است فوراً، وگرنه در رویداد
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShop);
} else {
  initShop();
}
