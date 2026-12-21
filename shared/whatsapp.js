/**
 * Shared WhatsApp helpers used by both apps (Jordan phone formats -> international wa.me links).
 */

function normalizePhoneForWhatsApp(phone) {
    if (!phone) return '';
    let digits = String(phone).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('00962')) digits = digits.slice(2);
    else if (digits.startsWith('0962')) digits = digits.slice(1);
    else if (digits.startsWith('962')) { /* already formatted */ }
    else if (digits.startsWith('07')) digits = '962' + digits.slice(1);
    else if (digits.startsWith('7')) digits = '962' + digits;
    return digits;
}

function buildWhatsAppLink(phone, message) {
    const digits = normalizePhoneForWhatsApp(phone);
    if (!digits) return '#';
    return `https://wa.me/${digits}?text=${encodeURIComponent(message || '')}`;
}
