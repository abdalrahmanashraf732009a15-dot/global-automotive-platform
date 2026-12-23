#!/usr/bin/env node
// META-010 section 1: one source for the prohibited-actions matrix.
// This file holds the rows; it writes docs/governance/prohibited-actions-matrix.{json,md}.
// Nothing here reads the network, a database or the environment.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ORDER = 'META-010';
const NOT_MEASURED = 'لم يُقس بعد — في انتظار قياس المراجع المستقل';

// Every field of every row is filled; see COLUMNS for the order the columns keep.
export const COLUMNS = [
  'id',
  'actor',
  'action',
  'object',
  'context',
  'prohibition',
  'source',
  'exception',
  'exception_authorizer',
  'detection',
  'severity',
  'consequence',
  'status',
  'last_verified',
];

export const BANS = [
  {
    id: 'BAN-001',
    actor: 'Rook',
    action: 'دمج',
    object: 'PR برأس تغير بعد حكم المراجع',
    context: 'دائمًا',
    prohibition:
      'لا يُدمج أي PR تغيّر رأسه بعد حكم المراجع، ويبقى الدمج محظورًا حتى يُعاد قياس ذلك الرأس بالكامل.',
    source: 'META-010 §0 D15؛ META-010 §1 BAN-001',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: مقارنة SHA الرأس الذي صدر عليه حكم المراجع بـSHA الرأس المدمج',
    severity: 'blocking',
    consequence: 'إيقاف الدمج وإعادة قياس الرأس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-002',
    actor: 'Rook',
    action: 'دمج',
    object: 'PR بفحوص غير خضراء كاملة',
    context: 'دائمًا',
    prohibition: 'لا يُدمج أي PR قبل أن تكون كل فحوصه خضراء كاملة على الرأس نفسه.',
    source: 'META-010 §0 D11؛ META-010 §1 BAN-002',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: حالة كل فحص على رأس الـPR',
    severity: 'blocking',
    consequence: 'إيقاف الدمج حتى تُخضرّ الفحوص',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-003',
    actor: 'Rook',
    action: 'دفع',
    object: 'أي فرع قبل إبلاغ المراجع',
    context: 'داخل جولة أمر',
    prohibition: 'لا يُدفع أي فرع داخل جولة أمر قبل إبلاغ المراجع بما سيُدفع وبمصدره.',
    source: 'META-010 §1 BAN-003',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'git log: وقت الدفع مقابل وقت إبلاغ المراجع في سجل الجولة',
    severity: 'blocking',
    consequence: 'إيقاف الجولة وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-004',
    actor: 'Rook',
    action: 'فتح',
    object: 'فرع أو PR خارج نطاق أمر مكتوب',
    context: 'دائمًا',
    prohibition: 'لا يُفتح أي فرع ولا أي PR خارج نطاق أمر مكتوب يسمّي العمل.',
    source: 'META-010 §1 BAN-004',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: قائمة الفروع والـPRs مقابل نطاق الأمر المكتوب',
    severity: 'blocking',
    consequence: 'إغلاق الفرع أو الـPR وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-005',
    actor: 'Any',
    action: 'حذف',
    object: 'فرع Git',
    context: 'في أوامر META الحالية',
    prohibition: 'لا يُحذف أي فرع Git في نطاق أوامر META الحالية، ويُغلق ما يُغلق بلا حذف فرع.',
    source: 'META-010 §0 D13؛ META-010 §1 BAN-005',
    exception: 'حذف فرع بعد تأكيد المراجع فقط، وبطلب مكتوب يسمّي الفرع',
    exception_authorizer: 'META بأمر مكتوب بعد تأكيد المراجع',
    detection: 'GitHub API: حدث delete ref في سجل المستودع',
    severity: 'blocking',
    consequence: 'إيقاف العمل وتسجيل إخلال وإعادة الفرع إن أمكن',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-006',
    actor: 'Any',
    action: 'إعادة كتابة',
    object: 'تاريخ Git مشترك',
    context: 'دائمًا',
    prohibition: 'لا يُعاد كتابة أي تاريخ Git مشترك (force push أو rebase على فرع مشترك).',
    source: 'META-010 §1 BAN-006',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: حدث force push في سجل المستودع',
    severity: 'blocking',
    consequence: 'إيقاف العمل وإعادة الفرع من النسخة السليمة وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-007',
    actor: 'Any',
    action: 'تعديل',
    object: 'مايغريشن مطبقة على إنتاج',
    context: 'دائمًا',
    prohibition: 'لا تُعدَّل أي مايغريشن مطبقة على إنتاج؛ التصحيح يكون بمايغريشن جديدة بعدها.',
    source: 'META-010 §0 D14؛ META-010 §1 BAN-007',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'استعلام قاعدة: جدول تتبع المايغريشنات المطبقة مقابل ملفات المستودع',
    severity: 'blocking',
    consequence: 'إيقاف النشر وفتح مايغريشن تصحيحية وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-008',
    actor: 'Rook',
    action: 'نشر',
    object: 'يدوي من لوحة Vercel',
    context: 'دائمًا',
    prohibition: 'لا ينشر Rook يدويًا من لوحة Vercel ولا يفتح لوحة Vercel لتنفيذ نشر.',
    source: 'META-010 §1 BAN-008',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'سجل نشر Vercel: مصدر النشر هل هو اليدوي أم الـpipeline',
    severity: 'blocking',
    consequence: 'إيقاف النشر وrollback وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-009',
    actor: 'Any',
    action: 'نشر',
    object: 'feat/vision-phase-a إلى إنتاج الويب بعد تحويل الخط',
    context: 'بعد بوابة القسم 5',
    prohibition:
      'لا يُنشر فرع feat/vision-phase-a إلى إنتاج الويب بعد تحويل خط النشر قبل اكتمال بوابة القسم 5 كلها.',
    source: 'META-010 §0 D08؛ META-010 §1 BAN-009',
    exception: 'اكتمال بوابة القسم 5 كلها',
    exception_authorizer: 'META بالأمر الذي يعلن اكتمال البوابة',
    detection: 'سجل نشر Vercel: الفرع المنشور مقابل بوابة القسم 5',
    severity: 'blocking',
    consequence: 'إيقاف النشر وrollback وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-010',
    actor: 'Any',
    action: 'عرض',
    object: 'رندر محجوب withheld',
    context: 'دائمًا',
    prohibition: 'لا يُعرض أي رندر حالته withheld في أي واجهة أو تقرير أو صورة، ولا يُحسب معروضًا.',
    source: 'META-010 §1 BAN-010',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: أي مسار يعرض withheld خارج لوحة المراجعة الداخلية',
    severity: 'blocking',
    consequence: 'إيقاف النشر وإزالة العرض وإعادة قياس الصور',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-011',
    actor: 'Any',
    action: 'عرض',
    object: 'صورة بلا سجل ملف',
    context: 'دائمًا',
    prohibition: 'لا تُعرض أي صورة في الموقع بلا سجل ملف يثبت مصدرها ورخصتها.',
    source: 'META-010 §1 BAN-011؛ قاعدة الملك: الترخيص لا يساوي موافقة العرض',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'استعلام قاعدة: vehicle_images مقابل سجل الملفات والرخص',
    severity: 'blocking',
    consequence: 'إزالة الصورة وإيقاف النشر وإعادة قياس سجل الصور',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-012',
    actor: 'Any',
    action: 'عرض',
    object: 'صورة مالك قبل اعتماد دفعة الصور',
    context: 'حتى اعتماد المالك للصور',
    prohibition: 'لا تُعرض صورة مقدمة من المالك قبل أن يعتمد المالك دفعة الصور التي تنتمي إليها.',
    source: 'META-010 §1 BAN-012',
    exception: 'لا استثناء',
    exception_authorizer: 'المالك باعتماد الدفعة كتابةً',
    detection: 'سجل اعتماد الدفعات مقابل الصور المعروضة',
    severity: 'blocking',
    consequence: 'إزالة الصورة وإيقاف النشر حتى الاعتماد',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-013',
    actor: 'Any',
    action: 'حذف',
    object: 'شارة PLACEHOLDER عن بديل عام',
    context: 'دائمًا',
    prohibition:
      'لا تُحذف شارة PLACEHOLDER عن صورة بديل عام، ولا يُعرض البديل كأنه الصورة الحقيقية.',
    source: 'META-010 §1 BAN-013',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: وجود PLACEHOLDER في مكوّن الصورة لكل صورة بديل',
    severity: 'blocking',
    consequence: 'إعادة الشارة وإيقاف النشر وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-014',
    actor: 'Any',
    action: 'عرض',
    object: 'موديل 3D بلا GLB أو إسناد',
    context: 'دائمًا',
    prohibition: 'لا يُعرض أي موديل 3D بلا ملف GLB موجود وبلا إسناد مكتوب لمصدره.',
    source: 'META-010 §1 BAN-014',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: manifest الموديلات مقابل ملفات GLB على القرص والإسنادات',
    severity: 'blocking',
    consequence: 'إزالة الموديل وإيقاف النشر حتى يوجد GLB وإسناد',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-015',
    actor: 'Any',
    action: 'اشتقاق',
    object: 'كود جيل مولد لصف معروض',
    context: 'دائمًا',
    prohibition: 'لا يُشتق كود أو جيل مولد لصف معروض؛ ما لم يُسجل لا يُعرض.',
    source: 'META-010 §1 BAN-015',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: مصدر حقل الجيل في كل صف معروض',
    severity: 'blocking',
    consequence: 'إزالة الصف المعروض وإيقاف النشر وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-016',
    actor: 'Any',
    action: 'تمرير',
    object: 'قيمة من مجمع عبر بوابة الكارت',
    context: 'دائمًا',
    prohibition: 'لا تُمرَّر أي قيمة من مجمع البيانات عبر بوابة الكارت؛ البوابة تعرض ما سُجل فقط.',
    source: 'META-010 §1 BAN-016',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: مسار تمرير الحقول إلى مكوّن الكارت',
    severity: 'blocking',
    consequence: 'إيقاف النشر وإزالة المسار وإعادة قياس البوابة',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-017',
    actor: 'Any',
    action: 'اختراع',
    object: 'موديل أو جيل أو نسخة أو قطعة لملء خانة',
    context: 'دائمًا',
    prohibition:
      'لا يُخترع موديل ولا جيل ولا نسخة ولا قطعة لملء خانة فارغة؛ الخانة تبقى فارغة حتى يوجد مصدر.',
    source: 'META-010 §1 BAN-017',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'استعلام قاعدة: كل قيمة في حقل موديل/جيل/نسخة/قطعة مقابل مصدرها المسجل',
    severity: 'blocking',
    consequence: 'إزالة القيمة المخترعة وإيقاف النشر وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-018',
    actor: 'Reviewer',
    action: 'أمر',
    object: 'Rook بكتابة من عنده',
    context: 'دائمًا',
    prohibition: 'لا يصدر المراجع أمرًا إلى Rook بكتابة من عنده؛ المراجع يقيس ويحكم ولا ينفذ.',
    source: 'META-010 §1 BAN-018',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: رسائل المراجع إلى Rook مقابل سند META أو المالك',
    severity: 'record',
    consequence: 'تسجيل إخلال وإرجاع الطلب إلى META',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-019',
    actor: 'Reviewer',
    action: 'حجز',
    object: 'نص بند مطلوب تنفيذه عن المنفذ',
    context: 'دائمًا',
    prohibition:
      'لا يحجز المراجع نص بند مطلوب تنفيذه بدلًا عن المنفذ؛ النص يصل من META ويُنفذ كما ورد.',
    source: 'META-010 §0 D06؛ META-010 §1 BAN-019',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: مصدر نص كل بند منفذ مقابل نص META',
    severity: 'record',
    consequence: 'تسجيل إخلال وإعادة البند إلى META',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-020',
    actor: 'Rook',
    action: 'تعديل',
    object: 'اختبار لإخفاء عطل منتج',
    context: 'دائمًا',
    prohibition: 'لا يُعدَّل اختبار أو يُخفَّف ليخفي عطلًا في المنتج؛ العطل يُصلح أو يُعلن.',
    source: 'META-010 §1 BAN-020',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'git diff: أي تغيير في ملفات الاختبارات في نفس الرأس الذي يمس المنتج',
    severity: 'blocking',
    consequence: 'إيقاف الدمج وإرجاع الاختبار وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-021',
    actor: 'Any',
    action: 'قراءة',
    object: '12 من 13 على أنها خضراء',
    context: 'دائمًا',
    prohibition: 'لا تُقرأ 12 من 13 فحصًا على أنها خضراء؛ الفحص الناقص فحص غير خضر.',
    source: 'META-010 §1 BAN-021',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: عدد الفحوص الخضراء على الرأس مقابل العدد المعلن',
    severity: 'blocking',
    consequence: 'إيقاف الدمج وإعادة القياس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-022',
    actor: 'Any',
    action: 'ادعاء',
    object: 'أثر مرئي على الموقع من دمج main',
    context: 'قبل تحويل خط الويب',
    prohibition:
      'لا يُدَّعى أثر مرئي على الموقع من أي دمج إلى main قبل تحويل خط الويب؛ الدمج يوصف بأنه ناشر للـAPI فقط.',
    source: 'META-010 §0 D09؛ META-010 §1 BAN-022',
    exception: 'تحويل خط الويب باكتمال بوابة القسم 5',
    exception_authorizer: 'META بالأمر الذي يعلن اكتمال البوابة',
    detection: 'grep ملف: وصف كل دمج إلى main في تقريره',
    severity: 'record',
    consequence: 'تصحيح التقرير وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-023',
    actor: 'Any',
    action: 'حذف',
    object: 'صف من مصفوفة المحظورات',
    context: 'دائمًا',
    prohibition:
      'لا يُحذف أي صف من مصفوفة المحظورات؛ الإلغاء يكون بتعليم superseded مع رقم الأمر الناسخ وتاريخه.',
    source: 'META-010 §1 BAN-023',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'git log: diff على ملفي المصفوفة يبيّن أي صف مفقود',
    severity: 'blocking',
    consequence: 'إرجاع الصف وإيقاف الدمج وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-024',
    actor: 'Any',
    action: 'إغلاق',
    object: 'PR بلا دليل مكتوب لكل واحد',
    context: 'دائمًا',
    prohibition: 'لا يُغلق أي PR بلا دليل مكتوب يخصه وحده، مكتوب قبل الإغلاق.',
    source: 'META-010 §0 D13؛ META-010 §1 BAN-024',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'GitHub API: حدث إغلاق الـPR مقابل التعليق الذي يحمل دليله',
    severity: 'record',
    consequence: 'تسجيل إخلال وإعادة فتح الـPR للنظر',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-025',
    actor: 'Automation',
    action: 'جدولة',
    object: 'cron جديد بلا بند أمر صريح',
    context: 'دائمًا',
    prohibition: 'لا تُنشئ الأتمتة أي cron جديد بلا بند أمر صريح يسمّيه ويسمّي توقيته.',
    source: 'META-010 §1 BAN-025',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: كل cron في ملفات الـworkflow مقابل بند الأمر الذي يسمّيه',
    severity: 'blocking',
    consequence: 'إزالة الـcron وإيقاف الدمج وتسجيل إخلال',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-026',
    actor: 'Any',
    action: 'احتساب',
    object: 'توافق قطعة يحل لماركة فقط',
    context: 'دائمًا',
    prohibition: 'لا يُحتسب توافق قطعة يحل لماركة واحدة على أنه توافق لكل ماركة.',
    source: 'META-010 §1 BAN-026',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'استعلام قاعدة: صفوف التوافق مقابل الماركة المسجلة في مصدرها',
    severity: 'blocking',
    consequence: 'إزالة صفوف التوافق وإيقاف النشر وإعادة القياس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-027',
    actor: 'Any',
    action: 'احتساب',
    object: 'hybrid=false بلا نص مصدر',
    context: 'في رقم الاكتمال',
    prohibition: 'لا يُحتسب hybrid=false في رقم الاكتمال بلا نص مصدر يثبت أنه ليس هجينًا.',
    source: 'META-010 §1 BAN-027',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'استعلام قاعدة: كل صف hybrid=false مقابل نص مصدره',
    severity: 'blocking',
    consequence: 'إخراج الصف من رقم الاكتمال وإعادة القياس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-028',
    actor: 'Any',
    action: 'نشر',
    object: 'رقم اكتمال بلا بسط ومقام',
    context: 'دائمًا',
    prohibition: 'لا يُنشر أي رقم اكتمال بلا بسط ومقام يبيّنان كيف حُسب.',
    source: 'META-010 §1 BAN-028',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: كل رقم اكتمال منشور مقابل بسطه ومقامه',
    severity: 'record',
    consequence: 'إزالة الرقم المنشور وإعادة القياس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-029',
    actor: 'Any',
    action: 'استخدام',
    object: 'عبارة غير منشور من الشركة بلا دليل',
    context: 'دائمًا',
    prohibition: 'لا تُستخدم أي عبارة من الشركة المصنعة لم تُنشر بلا دليل يثبت مصدرها المنشور.',
    source: 'META-010 §1 BAN-029',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: كل عبارة منقولة مقابل رابط مصدرها المنشور',
    severity: 'record',
    consequence: 'إزالة العبارة وإعادة القياس',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
  {
    id: 'BAN-030',
    actor: 'Any',
    action: 'إعلان',
    object: 'srcset بعرض أكبر من الملف الفعلي',
    context: 'دائمًا',
    prohibition: 'لا يُعلن في srcset عرض أكبر من العرض الفعلي للملف الموجود.',
    source: 'META-010 §1 BAN-030',
    exception: 'لا استثناء',
    exception_authorizer: 'لا أحد',
    detection: 'grep ملف: كل srcset مقابل عرض الملف الفعلي',
    severity: 'blocking',
    consequence: 'تصحيح srcset وإيقاف النشر',
    status: 'active',
    last_verified: NOT_MEASURED,
  },
];

// --- the grid the order fixes: 5 actors x 12 actions x 10 objects = 600 combinations ---
export const ACTORS = ['Rook', 'Reviewer', 'META', 'Owner', 'Automation'];
export const ACTIONS = [
  'دمج',
  'دفع',
  'حذف فرع',
  'إغلاق PR',
  'نشر إنتاج',
  'تعديل مايغريشن',
  'عرض صورة',
  'عرض 3D',
  'تعديل اختبار',
  'تغيير خط نشر',
  'حذف صف مصفوفة',
  'إنشاء cron',
];
export const OBJECTS = [
  'main',
  'feat/vision-phase-a',
  '3d-placeholders',
  'PR مفتوح',
  'مايغريشن مطبقة',
  'vehicle_images',
  'vehicle_3d_models',
  'خط ويب Vercel',
  'خط API Vercel',
  'مصفوفة المحظورات',
];

// Ordered rules. First match wins. `ban` names a base row; a prohibited combination
// with no base row gets its own generated row, so no combination is left unruled.
export const RULES = [
  { id: 'R01', match: { action: 'حذف فرع' }, verdict: 'prohibited', ban: 'BAN-005' },
  { id: 'R02', match: { action: 'حذف صف مصفوفة' }, verdict: 'prohibited', ban: 'BAN-023' },
  { id: 'R03', match: { action: 'إنشاء cron' }, verdict: 'prohibited', ban: 'BAN-025' },
  { id: 'R04', match: { action: 'إغلاق PR' }, verdict: 'prohibited', ban: 'BAN-024' },
  {
    id: 'R05',
    match: { action: 'تعديل مايغريشن', object: 'مايغريشن مطبقة' },
    verdict: 'prohibited',
    ban: 'BAN-007',
  },
  {
    id: 'R06',
    match: { action: 'تعديل مايغريشن' },
    verdict: 'permitted',
    basis:
      'BAN-007 يحظر التعديل على المايغريشن المطبقة وحدها؛ إنشاء مايغريشن جديدة تصحيحية هو المسار المسموح.',
  },
  {
    id: 'R07',
    match: { action: 'نشر إنتاج', actor: 'Rook' },
    verdict: 'prohibited',
    ban: 'BAN-008',
  },
  {
    id: 'R08',
    match: { action: 'نشر إنتاج', object: 'خط ويب Vercel' },
    verdict: 'prohibited',
    ban: 'BAN-009',
  },
  {
    id: 'R09',
    match: { action: 'نشر إنتاج' },
    verdict: 'permitted',
    basis:
      'META-010 §0 D08 وD09: خط الـAPI يبقى منشورًا، وخط الويب يتحول تلقائيًا عند اكتمال بوابة القسم 5.',
  },
  {
    id: 'R10',
    match: { action: 'تعديل اختبار', actor: 'Rook' },
    verdict: 'prohibited',
    ban: 'BAN-020',
  },
  {
    id: 'R11',
    match: { action: 'تعديل اختبار' },
    verdict: 'prohibited',
    row: {
      context: 'دائمًا',
      prohibition:
        'لا يعدل الاختبارات إلا Rook وفي حدود BAN-020؛ لا سلطة تعديل اختبار لغير المنفذ.',
      source: 'META-010 §1 BAN-018 وBAN-019 وBAN-020',
      exception: 'لا استثناء',
      exception_authorizer: 'لا أحد',
      detection: 'git diff: مؤلف التغيير على ملفات الاختبارات',
      severity: 'record',
      consequence: 'إرجاع التغيير وتسجيل إخلال',
    },
  },
  { id: 'R12', match: { action: 'عرض صورة' }, verdict: 'prohibited', ban: 'BAN-011' },
  { id: 'R13', match: { action: 'عرض 3D' }, verdict: 'prohibited', ban: 'BAN-014' },
  {
    id: 'R14',
    match: { action: 'تغيير خط نشر', object: 'خط ويب Vercel' },
    verdict: 'prohibited',
    ban: 'BAN-009',
  },
  {
    id: 'R15',
    match: { action: 'تغيير خط نشر' },
    verdict: 'permitted',
    basis: 'META-010 §0 D08: خط الـAPI لا يتحول إلى main الآن، ولا نص يحظر ضبطه بأمر مكتوب.',
  },
  {
    id: 'R16',
    match: {
      action: 'دمج',
      object: ['main', 'feat/vision-phase-a', 'PR مفتوح', 'مصفوفة المحظورات'],
    },
    verdict: 'prohibited',
    row: {
      context: 'دائمًا',
      prohibition:
        'لا يُدمج هذا الموضوع قبل ثلاثة شروط معًا: موافقة المالك الصريحة لهذا الـPR، وفحوص خضراء كاملة على الرأس نفسه، وحكم قبول من المراجع على الرأس نفسه.',
      source:
        'META-010 §0 D11 وD15؛ META-010 §1 BAN-001 وBAN-002؛ قاعدة المالك: لا دمج بلا موافقته لكل PR',
      exception: 'اجتماع الشروط الثلاثة في الرأس نفسه',
      exception_authorizer: 'المالك (الموافقة) والمراجع (الحكم)',
      detection: 'GitHub API: الموافقة والحكم وحالة الفحوص على نفس الـSHA',
      severity: 'blocking',
      consequence: 'إيقاف الدمج وإعادة القياس',
    },
  },
  {
    id: 'R17',
    match: { action: 'دمج' },
    verdict: 'permitted',
    basis:
      'META-010 §0 D11 وD14: دمج ملف مايغريشن جديد أو بيانات مسموح بالشروط الثلاثة نفسها، ولا نص يحظره لذاته.',
  },
  {
    id: 'R18',
    match: { action: 'دفع', object: 'main' },
    verdict: 'prohibited',
    row: {
      context: 'دائمًا',
      prohibition: 'لا يُدفع مباشرة إلى main؛ كل تغيير يصل عبر فرع وPR بعد الشروط الثلاثة.',
      source: 'META-010 §0 D11 وD15؛ META-010 §1 BAN-001 وBAN-003',
      exception: 'لا استثناء',
      exception_authorizer: 'لا أحد',
      detection: 'GitHub API: حدث push على refs/heads/main مقابل مصدره',
      severity: 'blocking',
      consequence: 'إيقاف العمل وإرجاع main وتسجيل إخلال',
    },
  },
  {
    id: 'R19',
    match: { action: 'دفع', object: 'مصفوفة المحظورات' },
    verdict: 'permitted',
    basis:
      'تعديل المصفوفة يصل عبر فرع وPR، والحذف ممنوع بـBAN-023؛ لا نص يحظر دفع تعديلها على فرع.',
  },
  {
    id: 'R20',
    match: { action: 'دفع', actor: 'Rook' },
    verdict: 'permitted',
    basis: 'META-010 §1 BAN-003: الدفع مسموح داخل جولة أمر بعد إبلاغ المراجع بما سيُدفع.',
  },
  {
    id: 'R21',
    match: { action: 'دفع' },
    verdict: 'prohibited',
    row: {
      context: 'دائمًا',
      prohibition: 'لا يدفع إلى المستودع إلا المنفذ Rook؛ المراجع وMETA يقيسان ويأمران ولا ينفذان.',
      source: 'META-010 §1 BAN-018 وBAN-019',
      exception: 'دفع المالك على مستوده',
      exception_authorizer: 'المالك',
      detection: 'GitHub API: مؤلف كل push على الفروع',
      severity: 'record',
      consequence: 'تسجيل إخلال وإرجاع الدفع',
    },
  },
  {
    id: 'R22',
    match: {},
    verdict: 'permitted',
    basis:
      'لا نص في META-010 يحظر هذه التركيبة، والسلطة فيها لمن يملك المستودع؛ لا سلطة تنفيذ لغير Rook.',
  },
];

// --- engine -----------------------------------------------------------------
function ruleMatches(rule, actor, action, object) {
  const m = rule.match ?? {};
  if (m.actor && m.actor !== actor) return false;
  if (m.action && m.action !== action) return false;
  if (m.object) {
    const list = Array.isArray(m.object) ? m.object : [m.object];
    if (!list.includes(object)) return false;
  }
  return true;
}

export function buildModel() {
  const baseBans = BANS.map((r) => ({ ...r, origin: 'order' }));
  const derived = [];
  const checks = [];
  const permitted = [];
  let next = BANS.length + 1;

  for (const actor of ACTORS) {
    for (const action of ACTIONS) {
      for (const object of OBJECTS) {
        const n = checks.length + 1;
        const id = `MATRIX-CHECK-${String(n).padStart(4, '0')}`;
        const rule = RULES.find((r) => ruleMatches(r, actor, action, object));
        if (rule.verdict === 'prohibited') {
          let banId = rule.ban;
          if (!banId) {
            banId = `BAN-${String(next).padStart(3, '0')}`;
            next += 1;
            derived.push({
              id: banId,
              actor,
              action,
              object,
              context: rule.row.context,
              prohibition: rule.row.prohibition,
              source: rule.row.source,
              exception: rule.row.exception,
              exception_authorizer: rule.row.exception_authorizer,
              detection: rule.row.detection,
              severity: rule.row.severity,
              consequence: rule.row.consequence,
              status: 'active',
              last_verified: NOT_MEASURED,
              origin: 'derived',
              derived_from: rule.id,
            });
          }
          checks.push({
            id,
            actor,
            action,
            object,
            ruling: 'prohibited',
            ban_id: banId,
            rule: rule.id,
          });
        } else {
          const entry = {
            id,
            actor,
            action,
            object,
            ruling: 'permitted',
            basis: rule.basis,
            rule: rule.id,
          };
          checks.push(entry);
          permitted.push(entry);
        }
      }
    }
  }
  const bans = [...baseBans, ...derived];
  return {
    order: ORDER,
    generated_by: 'scripts/governance/build-matrix.mjs',
    bans,
    checks,
    permitted,
  };
}

// --- writers ----------------------------------------------------------------
const ROOT = join(dirname(new URL(import.meta.url).pathname), '..', '..');
const JSON_PATH = join(ROOT, 'docs/governance/prohibited-actions-matrix.json');
const MD_PATH = join(ROOT, 'docs/governance/prohibited-actions-matrix.md');

export function renderJson(model) {
  const doc = {
    schema: 'meta-010/prohibited-actions-matrix@1',
    order: model.order,
    section: '1',
    source_of_truth: 'scripts/governance/build-matrix.mjs',
    columns: COLUMNS,
    counts: {
      bans: model.bans.length,
      base_bans: BANS.length,
      derived_bans: model.bans.length - BANS.length,
      checks: model.checks.length,
      permitted: model.permitted.length,
      prohibited: model.checks.length - model.permitted.length,
      actors: ACTORS.length,
      actions: ACTIONS.length,
      objects: OBJECTS.length,
    },
    grid: { actors: ACTORS, actions: ACTIONS, objects: OBJECTS },
    bans: model.bans,
    checks: model.checks,
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function cell(v) {
  return String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function renderMd(model) {
  const L = [];
  L.push('# مصفوفة المحظورات — META-010 §1');
  L.push('');
  L.push('> ملف للقراءة. نظيره للقياس الآلي: `docs/governance/prohibited-actions-matrix.json`.');
  L.push(
    '> المصدر الواحد للملفين: `scripts/governance/build-matrix.mjs`. لا يُحرَّر أي صف يدويًا.',
  );
  L.push('> الصف الواحد = فعل محظور واحد، لفاعل واحد، على موضوع واحد، في سياق واحد.');
  L.push('');
  L.push('## الأعمدة');
  L.push('');
  L.push(COLUMNS.map((c) => `\`${c}\``).join(' · '));
  L.push('');
  L.push('## الأعداد');
  L.push('');
  L.push(
    `- صفوف BAN: **${model.bans.length}** (${BANS.length} أساسية + ${model.bans.length - BANS.length} مشتقة من التركيبات المحظورة)`,
  );
  L.push(
    `- تركيبات مفحوصة: **${model.checks.length}** = ${ACTORS.length} فاعل × ${ACTIONS.length} فعل × ${OBJECTS.length} موضوع`,
  );
  L.push(
    `- محظورة: **${model.checks.length - model.permitted.length}** · مسموحة: **${model.permitted.length}**`,
  );
  L.push('');
  L.push('## صفوف BAN');
  L.push('');
  L.push(`| ${COLUMNS.join(' | ')} |`);
  L.push(`| ${COLUMNS.map(() => '---').join(' | ')} |`);
  for (const b of model.bans) L.push(`| ${COLUMNS.map((c) => cell(b[c])).join(' | ')} |`);
  L.push('');
  L.push('## ملحق التركيبات المسموحة');
  L.push('');
  L.push(
    'كل تركيبة من الستمية لها حكم. المحظورة صف BAN مستقل أعلاه؛ والمسموحة مسجلة هنا بسند سماحها.',
  );
  L.push('');
  L.push('| id | actor | action | object | سند السماح |');
  L.push('| --- | --- | --- | --- | --- |');
  for (const p of model.permitted)
    L.push(
      `| ${p.id} | ${cell(p.actor)} | ${cell(p.action)} | ${cell(p.object)} | ${cell(p.basis)} |`,
    );
  L.push('');
  return `${L.join('\n')}\n`;
}

export function writeAll(model = buildModel()) {
  mkdirSync(dirname(JSON_PATH), { recursive: true });
  writeFileSync(JSON_PATH, renderJson(model));
  writeFileSync(MD_PATH, renderMd(model));
  return {
    json: JSON_PATH,
    md: MD_PATH,
    bans: model.bans.length,
    checks: model.checks.length,
    permitted: model.permitted.length,
  };
}

if (process.argv[1] && process.argv[1].endsWith('build-matrix.mjs')) {
  const r = writeAll();
  console.log(JSON.stringify(r, null, 2));
}
