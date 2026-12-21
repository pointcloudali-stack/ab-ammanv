/**
 * Plot photos: upload with compression, previews in the plot form,
 * cover gallery on each plot card, and a full-screen viewer.
 * Images are stored as small JPEG data URLs in plot.images (same localStorage state as everything else).
 */

const MAX_PLOT_IMAGES = 8;
let plotImages = [];

// ---------- Upload & compression ----------
function compressImage(file, maxSide = 1000, quality = 0.75) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, maxSide / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * k);
            canvas.height = Math.round(img.height * k);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
        img.src = url;
    });
}

async function addPlotImages(input) {
    const files = [...input.files].filter(f => f.type.startsWith('image/'));
    input.value = '';
    const room = MAX_PLOT_IMAGES - plotImages.length;
    if (files.length > room) showToast(`الحد الأقصى ${MAX_PLOT_IMAGES} صور لكل قطعة`);
    for (const file of files.slice(0, Math.max(room, 0))) {
        try { plotImages.push(await compressImage(file)); } catch (e) { showToast('تعذّر قراءة إحدى الصور'); }
    }
    renderPlotImagePreviews();
}

function setPlotImages(images) {
    plotImages = [...images];
    renderPlotImagePreviews();
}

function removePlotImage(index) {
    plotImages.splice(index, 1);
    renderPlotImagePreviews();
}

function makePlotImageCover(index) {
    plotImages.unshift(plotImages.splice(index, 1)[0]);
    renderPlotImagePreviews();
}

function renderPlotImagePreviews() {
    const box = document.getElementById('plot-images-preview');
    document.getElementById('plot-images-count').textContent = plotImages.length ? `(${plotImages.length}/${MAX_PLOT_IMAGES})` : '';
    if (!plotImages.length) {
        box.innerHTML = `
            <button type="button" onclick="document.getElementById('plot-images-input').click()" class="col-span-4 flex flex-col items-center justify-center gap-1.5 py-6 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-[#0b5b6e]/40 hover:text-[#0b5b6e] hover:bg-[#0b5b6e]/5 transition cursor-pointer">
                <i data-lucide="image-plus" class="w-6 h-6"></i>
                <span class="text-xs font-bold">اضغط لإضافة صور القطعة</span>
            </button>`;
    } else {
        box.innerHTML = plotImages.map((src, i) => `
            <div class="relative aspect-square rounded-xl overflow-hidden border border-slate-200 group">
                <img src="${src}" alt="" class="w-full h-full object-cover">
                ${i === 0
                    ? `<span class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#0b5b6e] text-white text-[10px] font-bold">الغلاف</span>`
                    : `<button type="button" onclick="makePlotImageCover(${i})" class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-slate-900/60 hover:bg-[#0b5b6e] text-white text-[10px] font-bold cursor-pointer opacity-0 group-hover:opacity-100 transition">غلاف</button>`}
                <button type="button" onclick="removePlotImage(${i})" class="absolute top-1 left-1 w-5 h-5 rounded-full bg-slate-900/60 hover:bg-[#7d2250] text-white flex items-center justify-center cursor-pointer transition" title="حذف الصورة">
                    <i data-lucide="x" class="w-3 h-3"></i>
                </button>
            </div>`).join('');
    }
    lucide.createIcons();
}

// ---------- Cover on the plot card ----------
function plotCoverHtml(plot, accent) {
    const imgs = plot.images || [];
    if (!imgs.length) {
        return `
            <button type="button" onclick="openPlotModal('${plot.id}')" class="w-full h-20 flex items-center justify-center gap-2 text-white/95 text-xs font-bold cursor-pointer hover:opacity-90 transition" style="background: linear-gradient(135deg, ${accent}, ${accent}b3)">
                <i data-lucide="image-plus" class="w-4 h-4"></i>
                <span>إضافة صور للقطعة</span>
            </button>`;
    }
    const thumbs = imgs.slice(1, 4).map((src, i) => `
        <img src="${src}" alt="" onclick="event.stopPropagation(); openLightbox('${plot.id}', ${i + 1})" class="w-10 h-10 rounded-lg object-cover border-2 border-white/90 shadow cursor-pointer hover:scale-105 transition">`).join('');
    const more = imgs.length > 4
        ? `<span class="w-10 h-10 rounded-lg bg-slate-900/60 text-white text-xs font-bold flex items-center justify-center border-2 border-white/90">+${imgs.length - 4}</span>` : '';
    return `
        <div class="relative h-44 bg-slate-100 overflow-hidden group cursor-zoom-in" onclick="openLightbox('${plot.id}', 0)">
            <img src="${imgs[0]}" alt="قطعة ${escapeHtml(plot.plotNumber)}" loading="lazy" class="w-full h-full object-cover transition duration-500 group-hover:scale-105">
            <div class="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent pointer-events-none"></div>
            <span class="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/60 text-white text-[11px] font-bold backdrop-blur-sm">
                <i data-lucide="camera" class="w-3 h-3"></i>${imgs.length}
            </span>
            <div class="absolute bottom-3 left-3 flex items-center gap-1.5">${thumbs}${more}</div>
        </div>`;
}

// ---------- Full-screen viewer ----------
let lightboxImages = [];
let lightboxIndex = 0;

function openLightbox(plotId, index = 0) {
    const plot = state.plots.find(p => p.id === plotId);
    if (!plot || !(plot.images || []).length) return;
    lightboxImages = plot.images;
    lightboxIndex = index;
    document.getElementById('lightbox-title').textContent = `قطعة ${plot.plotNumber} — ${plot.area}`;
    const box = document.getElementById('lightbox');
    box.classList.remove('hidden');
    box.classList.add('flex');
    showLightboxImage();
}

function showLightboxImage() {
    document.getElementById('lightbox-img').src = lightboxImages[lightboxIndex];
    document.getElementById('lightbox-counter').textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
    const single = lightboxImages.length < 2;
    document.getElementById('lightbox-prev').classList.toggle('hidden', single);
    document.getElementById('lightbox-next').classList.toggle('hidden', single);
}

function stepLightbox(step) {
    lightboxIndex = (lightboxIndex + step + lightboxImages.length) % lightboxImages.length;
    showLightboxImage();
}

function closeLightbox() {
    const box = document.getElementById('lightbox');
    box.classList.add('hidden');
    box.classList.remove('flex');
}

document.addEventListener('keydown', e => {
    if (document.getElementById('lightbox').classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowRight') stepLightbox(-1);
    if (e.key === 'ArrowLeft') stepLightbox(1);
});
