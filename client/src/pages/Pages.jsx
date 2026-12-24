import React from 'react';
import { navigate } from '../lib/nav.js';

export function Rules() {
  return (
    <div className="page prose">
      <h2 className="page-title">القواعد</h2>
      <ul>
        <li>مفيش أسماء ولا صور. العلم والرقم بس.</li>
        <li>ممنوع السب والإساءة لأي بلد أو جنسية أو دين. الحظر فوري.</li>
        <li>ممنوع السياسة.</li>
        <li>كلام بس، من غير صور ولا ملفات.</li>
        <li>بلاغ على أي محادثة أو رسالة. ٣ بلاغات = إخفاء.</li>
      </ul>

      <div className="doc-links">
        <button className="link" onClick={() => navigate('/privacy')}>سياسة الخصوصية</button>
        <button className="link" onClick={() => navigate('/terms')}>الشروط</button>
      </div>
    </div>
  );
}

export function Privacy() {
  return (
    <div className="page prose">
      <h2 className="page-title">سياسة الخصوصية</h2>
      <p className="page-sub">آخر تحديث: ٢٤ ديسمبر ٢٠٢٦. الصفحة دي بتتحدث لو الكلام ده اتغير.</p>

      <h3>محادثة الغريب</h3>
      <p>
        رسايل محادثة الغريب مش بتتحفظ في أي مكان. بتعيش في ذاكرة السيرفر وقت المحادثة بس،
        وأول ما المحادثة تتقفل أو حد يضغط «تخطي» بتتمسح فورًا، ومش موجودة في أي تخزين ولا نسخة.
      </p>

      <h3>مساعد الرد</h3>
      <p>
        في الفترة الأولى، بعض المحادثات العشوائية بيرد فيها حساب آلي عشان الموقع ميبقاش فاضي.
        رسايل المحادثة بتتبعت لمزوّد ذكاء اصطناعي (Google Gemini) وقت المحادثة عشان يتولّد الرد،
        ومش بنخزّنها عندنا ولا في أي لوج.
      </p>

      <h3>المحادثات المفتوحة</h3>
      <p>
        المحادثة المفتوحة بتفضل موجودة طول ما هي مفتوحة عشان تظهر للناس في القائمة، وممكن تتمسح
        لو الموقع اتعمله تحديث. أول ما صاحبها يقفلها بتتمسح خالص مع رسايلها وبلاغاتها، ومفيش نسخة
        منها في أي مكان.
      </p>

      <h3>مفيش أرشيف</h3>
      <p>مفيش محادثات قديمة، ومفيش سجل، ومفيش نسخ احتياطية للكلام. «محادثاتي» بتعرض المفتوح دلوقتي بس.</p>

      <h3>مفيش لوجات</h3>
      <p>نص أي رسالة مش بيتكتب في أي لوج ولا في رسالة خطأ.</p>

      <h3>اللي بيتحفظ فعلًا</h3>
      <ul>
        <li>العلم ورقم مجهول بيتغير مع كل محادثة.</li>
        <li>محتوى المحادثة المفتوحة، وقت ما هي مفتوحة بس.</li>
        <li>توكن عشوائي في المتصفح بتاعك، لحد المحادثة اليومية.</li>
      </ul>

      <h3>مش بنعمله</h3>
      <ul>
        <li>مفيش حسابات ولا إيميل ولا رقم تليفون.</li>
        <li>مفيش إعلانات تتبع ولا بيع بيانات.</li>
        <li>الـ IP بيتقرأ لمعرفة البلد بس، ومش بيتحفظ.</li>
      </ul>

      <div className="doc-links">
        <button className="link" onClick={() => navigate('/rules')}>القواعد</button>
        <button className="link" onClick={() => navigate('/terms')}>الشروط</button>
      </div>
    </div>
  );
}

export function Terms() {
  return (
    <div className="page prose">
      <h2 className="page-title">الشروط</h2>
      <p className="page-sub">آخر تحديث: ٢٤ ديسمبر ٢٠٢٦</p>
      <ul>
        <li>الموقع للأشخاص اللي عندهم ١٨ سنة أو أكتر.</li>
        <li>استخدامك معناه إنك موافق على <button className="link" onClick={() => navigate('/rules')}>القواعد</button>.</li>
        <li>كل رسالة مسؤولية اللي كتبها.</li>
        <li>الناس هنا مجهولة، فخد الرأي كرأي مش كاستشارة متخصصة.</li>
        <li>الموقع مش بديل عن دكتور أو محامي أو جهة رسمية.</li>
        <li>ممنوع استخدام الموقع في أي حاجة مخالفة للقانون.</li>
      </ul>

      <div className="doc-links">
        <button className="link" onClick={() => navigate('/privacy')}>سياسة الخصوصية</button>
        <button className="link" onClick={() => navigate('/rules')}>القواعد</button>
      </div>
    </div>
  );
}
