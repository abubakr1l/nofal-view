/* قائمة الخدمات المتاحة للعميل
   كل خدمة: الخانات اللي العميل يكتبها (رقم، عداد، ...) + المبلغ
   الطلب بيوصل للمحل فيه كل خانة بزرار نسخ */
(function () {
  var MOBILE = { k: 'mobile', label: 'رقم الهاتف المحمول', type: 'tel', ph: '01xxxxxxxxx', re: '^01[0125]\\d{8}$', err: 'يجب أن يتكون رقم الهاتف من 11 رقمًا ويبدأ بـ 010 أو 011 أو 012 أو 015' };
  var CHARGE_KIND = { k: 'kind', label: 'نوع الشحن', type: 'choice', options: ['رصيد (فكة)', 'بطاقة شحن', 'باقة'] };
  var AMT = [10, 20, 25, 50, 100, 200];
  var CATS = [
    { id: 'mobile', name: 'شحن رصيد', icon: 'mobile', color: '#e53935', items: [
      { id: 'voda', name: 'شحن فودافون', icon: 'mobile', color: '#e60000', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'orange', name: 'شحن أورنج', icon: 'mobile', color: '#ff7900', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'etisalat', name: 'شحن اتصالات (e&)', icon: 'mobile', color: '#00a651', fields: [MOBILE, CHARGE_KIND], amounts: AMT },
      { id: 'we', name: 'شحن وي (WE)', icon: 'mobile', color: '#5c2d91', fields: [MOBILE, CHARGE_KIND], amounts: AMT }
    ] },
    { id: 'cards', name: 'بطاقات الشحن', icon: 'ticket', color: '#1e88e5', items: [
      { id: 'card', name: 'بطاقة شحن', icon: 'ticket', fields: [{ k: 'net', label: 'الشبكة', type: 'choice', options: ['فودافون', 'أورنج', 'اتصالات', 'وي'] }], amounts: [10, 15, 25, 50, 100] }
    ] },
    { id: 'bills', name: 'فواتير الهاتف المحمول', icon: 'bills', color: '#00897b', items: [
      { id: 'bill_voda', name: 'فاتورة فودافون', icon: 'bills', color: '#e60000', fields: [MOBILE], amountOptional: true },
      { id: 'bill_orange', name: 'فاتورة أورنج', icon: 'bills', color: '#ff7900', fields: [MOBILE], amountOptional: true },
      { id: 'bill_etisalat', name: 'فاتورة اتصالات', icon: 'bills', color: '#00a651', fields: [MOBILE], amountOptional: true },
      { id: 'bill_we', name: 'فاتورة وي', icon: 'bills', color: '#5c2d91', fields: [MOBILE], amountOptional: true }
    ] },
    { id: 'home', name: 'الهاتف الأرضي والإنترنت', icon: 'wifi', color: '#5e35b1', items: [
      { id: 'we_net', name: 'باقة إنترنت منزلي (WE)', icon: 'wifi', fields: [{ k: 'landline', label: 'رقم الهاتف الأرضي مع كود المحافظة', type: 'tel', ph: '0502xxxxxx', re: '^0\\d{8,9}$', err: 'أدخل رقم الهاتف الأرضي مع كود المحافظة' }], amountOptional: true },
      { id: 'we_land', name: 'فاتورة الهاتف الأرضي', icon: 'phone', fields: [{ k: 'landline', label: 'رقم الهاتف الأرضي مع كود المحافظة', type: 'tel', ph: '0502xxxxxx', re: '^0\\d{8,9}$', err: 'أدخل رقم الهاتف الأرضي مع كود المحافظة' }], amountOptional: true },
      { id: 'adsl_other', name: 'إنترنت من شركة أخرى', icon: 'signal', fields: [{ k: 'company', label: 'الشركة', type: 'choice', options: ['فودافون', 'أورنج', 'اتصالات'] }, { k: 'landline', label: 'رقم الهاتف الأرضي مع كود المحافظة', type: 'tel', ph: '0502xxxxxx' }], amountOptional: true }
    ] },
    { id: 'power', name: 'الكهرباء', icon: 'zap', color: '#f9a825', items: [
      { id: 'elec_card', name: 'شحن بطاقة الكهرباء', icon: 'zap', fields: [{ k: 'company', label: 'شركة الكهرباء', type: 'choice', options: ['شمال الدلتا', 'جنوب الدلتا', 'القاهرة', 'شمال القاهرة', 'جنوب القاهرة', 'الإسكندرية', 'البحيرة', 'القناة', 'مصر الوسطى', 'مصر العليا', 'أخرى'] }, { k: 'meter', label: 'رقم العداد', type: 'tel', ph: 'رقم العداد' }], amounts: [50, 100, 200, 300, 500] },
      { id: 'elec_bill', name: 'فاتورة كهرباء', icon: 'bills', fields: [{ k: 'account', label: 'رقم الحساب / العداد', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'water', name: 'المياه والغاز', icon: 'drop', color: '#039be5', items: [
      { id: 'water', name: 'فاتورة أو بطاقة المياه', icon: 'drop', fields: [{ k: 'account', label: 'رقم الحساب / العداد', type: 'tel' }], amountOptional: true },
      { id: 'gas', name: 'فاتورة أو بطاقة الغاز', icon: 'flame', fields: [{ k: 'account', label: 'رقم العداد / العميل', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'wallets', name: 'المحافظ', icon: 'wallet', color: '#d81b60', items: [
      { id: 'wallet_in', name: 'إيداع في محفظة', icon: 'download', fields: [{ k: 'wallet', label: 'المحفظة', type: 'choice', options: ['فودافون كاش', 'اتصالات كاش', 'أورنج كاش', 'وي باي', 'إنستاباي'] }, { k: 'mobile', label: 'رقم المحفظة', type: 'tel', ph: '01xxxxxxxxx' }], amounts: [100, 200, 500, 1000] },
      { id: 'wallet_out', name: 'سحب من محفظة', icon: 'upload', fields: [{ k: 'wallet', label: 'المحفظة', type: 'choice', options: ['فودافون كاش', 'اتصالات كاش', 'أورنج كاش', 'وي باي', 'إنستاباي'] }, { k: 'mobile', label: 'رقم المحفظة', type: 'tel', ph: '01xxxxxxxxx' }], amounts: [100, 200, 500, 1000] }
    ] },
    { id: 'edu', name: 'التعليم', icon: 'edu', color: '#6d4c41', items: [
      { id: 'school', name: 'مصاريف المدارس', icon: 'edu', fields: [{ k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true },
      { id: 'uni', name: 'الجامعات', icon: 'building', fields: [{ k: 'uni', label: 'الجامعة', type: 'text' }, { k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true },
      { id: 'azhar', name: 'مصاريف الأزهر', icon: 'edu', fields: [{ k: 'code', label: 'الرقم القومي / كود الطالب', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'gov', name: 'خدمات حكومية', icon: 'gov', color: '#455a64', items: [
      { id: 'traffic', name: 'مخالفات المرور', icon: 'car', fields: [{ k: 'plate', label: 'رقم اللوحة / الرخصة', type: 'text' }], amountOptional: true },
      { id: 'tamween', name: 'التموين', icon: 'basket', fields: [{ k: 'card', label: 'رقم بطاقة التموين', type: 'tel' }], amountOptional: true },
      { id: 'insurance', name: 'التأمينات الاجتماعية', icon: 'shield', fields: [{ k: 'code', label: 'الرقم التأميني / القومي', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'install', name: 'أقساط وتمويل', icon: 'card', color: '#3949ab', items: [
      { id: 'installment', name: 'سداد قسط', icon: 'card', fields: [{ k: 'company', label: 'الشركة', type: 'text', ph: 'مثل: فاليو، أمان، كونتكت' }, { k: 'contract', label: 'رقم العقد / الهاتف', type: 'tel' }], amountOptional: true }
    ] },
    { id: 'games', name: 'الألعاب والبطاقات الرقمية', icon: 'game', color: '#8e24aa', items: [
      { id: 'game', name: 'شحن لعبة', icon: 'game', fields: [{ k: 'game', label: 'اللعبة', type: 'choice', options: ['فري فاير', 'ببجي', 'أخرى'] }, { k: 'pid', label: 'ID اللاعب', type: 'text' }], amountOptional: true },
      { id: 'store_card', name: 'بطاقة Google Play / iTunes', icon: 'gift', fields: [{ k: 'store', label: 'النوع', type: 'choice', options: ['Google Play', 'iTunes', 'PlayStation', 'أخرى'] }], amounts: [100, 200, 500] }
    ] },
    { id: 'other', name: 'خدمات أخرى', icon: 'addc', color: '#546e7a', items: [
      { id: 'other', name: 'طلب آخر', icon: 'edit', fields: [{ k: 'what', label: 'الخدمة المطلوبة', type: 'text', ph: 'اكتب الخدمة المطلوبة' }], amountOptional: true }
    ] }
  ];
  window.NOFAL_SERVICES = CATS;
})();
