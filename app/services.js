/* قايمة الخدمات اللي العميل يقدر يطلبها — زي مكنة الدفع
   كل خدمة: الخانات اللي العميل يكتبها (رقم، عداد، ...) + المبلغ
   الطلب بيوصل للمحل فيه كل خانة بزرار نسخ */
(function () {
  var MOBILE = { k: 'mobile', label: 'رقم الموبايل', type: 'tel', ph: '01xxxxxxxxx', re: '^01[0125]\\d{8}$', err: 'رقم الموبايل لازم 11 رقم ويبدأ بـ 010/011/012/015' };
  var CHARGE_KIND = { k: 'kind', label: 'نوع الشحن', type: 'choice', options: ['فكة (رصيد)', 'كارت شحن', 'باقة / فليكس'] };
  var AMT = [10, 20, 25, 50, 100, 200];
  var CATS = [
    { id: 'mobile', name: 'شحن رصيد', icon: '📱', color: '#e53935', items: [
      { id: 'voda', name: 'شحن فودافون', icon: '🔴', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'orange', name: 'شحن أورنج', icon: '🟠', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'etisalat', name: 'شحن اتصالات (e&)', icon: '🟢', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'we', name: 'شحن وي (WE)', icon: '🟣', fields: [MOBILE, CHARGE_KIND], amounts: AMT }
    ] },
    { id: 'cards', name: 'كروت الشحن', icon: '🎫', color: '#1e88e5', items: [
      { id: 'card', name: 'كارت شحن', icon: '🎫', fields: [{ k: 'net', label: 'الشبكة', type: 'choice', options: ['فودافون', 'أورنج', 'اتصالات', 'وي'] }], amounts: [10, 15, 25, 50, 100] }
    ] },
    { id: 'bills', name: 'فواتير الموبايل', icon: '🧾', color: '#00897b', items: [
      { id: 'bill_voda', name: 'فاتورة فودافون', icon: '🔴', fields: [MOBILE], amountOptional: true },
      { id: 'bill_orange', name: 'فاتورة أورنج', icon: '🟠', fields: [MOBILE], amountOptional: true },
      { id: 'bill_etisalat', name: 'فاتورة اتصالات', icon: '🟢', fields: [MOBILE], amountOptional: true },
      { id: 'bill_we', name: 'فاتورة وي', icon: '🟣', fields: [MOBILE], amountOptional: true }
    ] },
    { id: 'home', name: 'أرضي وإنترنت', icon: '🌐', color: '#5e35b1', items: [
      { id: 'we_net', name: 'باقة إنترنت منزلي (WE)', icon: '🌐', fields: [{ k: 'landline', label: 'رقم الأرضي بالكود', type: 'tel', ph: '0502xxxxxx', re: '^0\\d{8,9}$', err: 'اكتب رقم الأرضي بكود المحافظة' }], amountOptional: true },
      { id: 'we_land', name: 'فاتورة التليفون الأرضي', icon: '☎️', fields: [{ k: 'landline', label: 'رقم الأرضي بالكود', type: 'tel', ph: '0502xxxxxx', re: '^0\\d{8,9}$', err: 'اكتب رقم الأرضي بكود المحافظة' }], amountOptional: true },
      { id: 'adsl_other', name: 'إنترنت شركة تانية', icon: '📶', fields: [{ k: 'company', label: 'الشركة', type: 'choice', options: ['فودافون', 'أورنج', 'اتصالات'] }, { k: 'landline', label: 'رقم الأرضي بالكود', type: 'tel', ph: '0502xxxxxx' }], amountOptional: true }
    ] },
    { id: 'power', name: 'الكهرباء', icon: '⚡', color: '#f9a825', items: [
      { id: 'elec_card', name: 'شحن كارت كهرباء', icon: '⚡', fields: [{ k: 'company', label: 'شركة الكهرباء', type: 'choice', options: ['شمال الدلتا', 'جنوب الدلتا', 'القاهرة', 'شمال القاهرة', 'جنوب القاهرة', 'الإسكندرية', 'البحيرة', 'القناة', 'مصر الوسطى', 'مصر العليا', 'أخرى'] }, { k: 'meter', label: 'رقم العداد', type: 'tel', ph: 'رقم العداد' }], amounts: [50, 100, 200, 300, 500] },
      { id: 'elec_bill', name: 'فاتورة كهرباء', icon: '💡', fields: [{ k: 'account', label: 'رقم الحساب / العداد', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'water', name: 'المياه والغاز', icon: '💧', color: '#039be5', items: [
      { id: 'water', name: 'فاتورة / كارت مياه', icon: '💧', fields: [{ k: 'account', label: 'رقم الحساب / العداد', type: 'tel' }], amountOptional: true },
      { id: 'gas', name: 'فاتورة / كارت غاز', icon: '🔥', fields: [{ k: 'account', label: 'رقم العداد / العميل', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'wallets', name: 'المحافظ', icon: '👛', color: '#d81b60', items: [
      { id: 'wallet_in', name: 'إيداع في محفظة', icon: '⬇️', fields: [{ k: 'wallet', label: 'المحفظة', type: 'choice', options: ['فودافون كاش', 'اتصالات كاش', 'أورنج كاش', 'وي باي', 'إنستاباي'] }, { k: 'mobile', label: 'رقم المحفظة', type: 'tel', ph: '01xxxxxxxxx' }], amounts: [100, 200, 500, 1000] },
      { id: 'wallet_out', name: 'سحب من محفظة', icon: '⬆️', fields: [{ k: 'wallet', label: 'المحفظة', type: 'choice', options: ['فودافون كاش', 'اتصالات كاش', 'أورنج كاش', 'وي باي', 'إنستاباي'] }, { k: 'mobile', label: 'رقم المحفظة', type: 'tel', ph: '01xxxxxxxxx' }], amounts: [100, 200, 500, 1000] }
    ] },
    { id: 'edu', name: 'التعليم', icon: '🎓', color: '#6d4c41', items: [
      { id: 'school', name: 'مصاريف المدارس', icon: '🏫', fields: [{ k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true },
      { id: 'uni', name: 'الجامعات', icon: '🎓', fields: [{ k: 'uni', label: 'الجامعة', type: 'text' }, { k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true },
      { id: 'azhar', name: 'مصاريف الأزهر', icon: '📘', fields: [{ k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'gov', name: 'خدمات حكومية', icon: '🏛️', color: '#455a64', items: [
      { id: 'traffic', name: 'مخالفات المرور', icon: '🚗', fields: [{ k: 'plate', label: 'رقم اللوحة / الرخصة', type: 'text' }], amountOptional: true },
      { id: 'tamween', name: 'التموين', icon: '🧺', fields: [{ k: 'card', label: 'رقم بطاقة التموين', type: 'tel' }], amountOptional: true },
      { id: 'insurance', name: 'التأمينات الاجتماعية', icon: '🛡️', fields: [{ k: 'code', label: 'الرقم التأميني / القومي', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'install', name: 'أقساط وتمويل', icon: '💳', color: '#3949ab', items: [
      { id: 'installment', name: 'سداد قسط', icon: '💳', fields: [{ k: 'company', label: 'الشركة', type: 'text', ph: 'مثلاً: فاليو، أمان، كونتكت…' }, { k: 'contract', label: 'رقم العقد / الموبايل', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'games', name: 'ألعاب وكروت رقمية', icon: '🎮', color: '#8e24aa', items: [
      { id: 'game', name: 'شحن لعبة', icon: '🎮', fields: [{ k: 'game', label: 'اللعبة', type: 'choice', options: ['فري فاير', 'ببجي', 'أخرى'] }, { k: 'pid', label: 'ID اللاعب', type: 'text' }], amountOptional: true },
      { id: 'store_card', name: 'كارت جوجل بلاي / آيتونز', icon: '🛒', fields: [{ k: 'store', label: 'النوع', type: 'choice', options: ['جوجل بلاي', 'آيتونز', 'بلايستيشن', 'أخرى'] }], amounts: [100, 200, 500] }
    ] },
    { id: 'other', name: 'خدمات تانية', icon: '➕', color: '#546e7a', items: [
      { id: 'other', name: 'طلب تاني', icon: '✍️', fields: [{ k: 'what', label: 'عايز إيه؟', type: 'text', ph: 'اكتب الخدمة اللي محتاجها' }], amountOptional: true }
    ] }
  ];
  window.NOFAL_SERVICES = CATS;
})();
