/**
 * Static configuration and the initial dataset (plots and leads). Edit data here, not in app.js.
 */

// ============================================================
// INITIAL DATA FROM FINAL.xlsx
// ============================================================
const STORAGE_KEY = 'amman_vision_dashboard_data_v3';
const WA_MSG_KEY = 'amman_vision_wa_message_v3';
const WA_SENT_KEY = 'amman_vision_wa_sent_v3';
const LAST_SAVED_KEY = 'amman_vision_last_saved_v3';

const DEFAULT_WA_MESSAGE = `تُعلن شركة رؤية عمّان للاستثمار والتطوير عن فرص استثمارية واعدة قريباً. ندعو المهتمين والمستثمرين إلى متابعة موقعنا الإلكتروني للاطلاع على التفاصيل. 🌐 AMMANVISION.JO`;

const BRAND_COLORS = ['#0b5b6e', '#1e4d7a', '#3f5a9f', '#6b458c', '#7d2250', '#963464', '#2e7d8f'];

const INITIAL_DATA = {
    plots: [
        { id: 'p-1810', plotNumber: '1810', area: 'دير غبار', mapUrl: 'https://maps.app.goo.gl/QfnP4VaFgZzxbbgFA' },
        { id: 'p-537', plotNumber: '537', area: 'المقابلين', mapUrl: 'https://maps.app.goo.gl/ezseTBxgjj5YrRwQA' },
        { id: 'p-748', plotNumber: '748', area: 'وادي السير (كردود عبدون)', mapUrl: 'https://maps.app.goo.gl/HAgabK3vgTgKRzmCA' },
        { id: 'p-6194', plotNumber: '6194', area: 'القويسمة', mapUrl: 'https://maps.app.goo.gl/sPWpF7o4iF14hy8U9' },
        { id: 'p-3428', plotNumber: '3428', area: 'السابع', mapUrl: 'https://maps.app.goo.gl/RXFoFXiUTthU3tyK6' },
        { id: 'p-1315', plotNumber: '1315', area: 'ماركا', mapUrl: 'https://maps.app.goo.gl/jZy5YzNLdoJBeShf7' }
    ],
    leads: [
        // 1810 - دير غبار
        { id: 'l-1', name: 'احمد العلي', phone: '00962799163721', plotId: 'p-1810', area: 'دير غبار', notes: '' },
        { id: 'l-2', name: 'سمير الحمود', phone: '00962777705648', plotId: 'p-1810', area: 'دير غبار', notes: '' },
        { id: 'l-3', name: 'مجدي هباش', phone: '00962797769113', plotId: 'p-1810', area: 'دير غبار', notes: '' },
        { id: 'l-4', name: 'بشار أبو حسان', phone: '00962791333331', plotId: 'p-1810', area: 'دير غبار', notes: '' },
        { id: 'l-5', name: 'سند الفاخوري', phone: '00962797035000', plotId: 'p-1810', area: 'دير غبار', notes: '' },
        // 537 - المقابلين
        { id: 'l-6', name: 'نضال سهيل أحمد مقبول', phone: '00962799361007', plotId: 'p-537', area: 'المقابلين', notes: '' },
        { id: 'l-7', name: 'احسان الجابري', phone: '00962797829883', plotId: 'p-537', area: 'المقابلين', notes: '' },
        // 748 - وادي السير (كردود عبدون)
        { id: 'l-8', name: 'رعد عبد الله', phone: '00962797101044', plotId: 'p-748', area: 'وادي السير (كردود عبدون)', notes: '' },
        { id: 'l-9', name: 'جمال أبو إبراهيم راشد', phone: '00962795888668', plotId: 'p-748', area: 'وادي السير (كردود عبدون)', notes: '' },
        { id: 'l-10', name: 'حمزه صدقة', phone: '00962799330032', plotId: 'p-748', area: 'وادي السير (كردود عبدون)', notes: '' },
        { id: 'l-11', name: 'عمار الطرايرة', phone: '00962795055516', plotId: 'p-748', area: 'وادي السير (كردود عبدون)', notes: '' },
        // 6194 - القويسمة
        { id: 'l-12', name: 'فراس عواد', phone: '00962796767897', plotId: 'p-6194', area: 'القويسمة', notes: '' },
        { id: 'l-13', name: 'خالد الصراوي', phone: '00962795661131', plotId: 'p-6194', area: 'القويسمة', notes: '' },
        { id: 'l-14', name: 'محمد الشوابكة', phone: '09627982628954', plotId: 'p-6194', area: 'القويسمة', notes: '' },
        // 3428 - السابع
        { id: 'l-15', name: 'احسان حداد', phone: '', plotId: 'p-3428', area: 'السابع', notes: '' },
        { id: 'l-16', name: 'غالب التاجي', phone: '00962795522389', plotId: 'p-3428', area: 'السابع', notes: '' },
        { id: 'l-17', name: 'رعد حتر', phone: '00962795770532', plotId: 'p-3428', area: 'السابع', notes: '' },
        // 1315 - ماركا
        { id: 'l-18', name: 'وائل كؤيم', phone: '00962795585290', plotId: 'p-1315', area: 'ماركا', notes: '' },
        // مناطق متعددة (12 شخص)
        { id: 'l-19', name: 'أسامة الطاهر', phone: '775526103', plotId: 'multi', area: 'القويسمة', notes: '' },
        { id: 'l-20', name: 'عبد المجيد دغيش', phone: '795599809', plotId: 'multi', area: 'شفا بدران', notes: '' },
        { id: 'l-21', name: 'علي أبو نجم', phone: '791843222', plotId: 'multi', area: '22 دونم', notes: '' },
        { id: 'l-22', name: 'اياد أبو الشايب', phone: '797376160', plotId: 'multi', area: 'شفا بدران', notes: '' },
        { id: 'l-23', name: 'يزيد عبد', phone: '7867043777', plotId: 'multi', area: 'طبربور', notes: '' },
        { id: 'l-24', name: 'غسان الحوامدة', phone: '799983030', plotId: 'multi', area: 'دابوق', notes: '' },
        { id: 'l-25', name: 'محمد الدويكات', phone: '799383308', plotId: 'multi', area: 'أبو نصير', notes: '' },
        { id: 'l-26', name: 'يوسف الهبيشان', phone: '791932960', plotId: 'multi', area: 'عمان', notes: '' },
        { id: 'l-27', name: 'صفوان الضميري', phone: '790306306', plotId: 'multi', area: 'عمان', notes: '' },
        { id: 'l-28', name: 'مراد أبو عوده', phone: '795121199', plotId: 'multi', area: '22 دونم', notes: '' },
        { id: 'l-29', name: 'هيثم سليمان', phone: '799646116', plotId: 'multi', area: 'شفا بدران', notes: '' },
        { id: 'l-30', name: 'رعد عبييد الله', phone: '797101044', plotId: 'multi', area: 'دير غبار', notes: '' }
    ]
};
