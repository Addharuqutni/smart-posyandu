// Skrip sebelum paint: terapkan preferensi aksesibilitas yang tersimpan
// sebelum elemen pertama digambar, supaya tema/ukuran tidak berkedip.
// Disimpan inline di index.html lewat Vite `transformIndexHtml` (lihat
// vite.config.js) karena harus jalan sebelum bundel React.
//
// Kunci dan format harus sama dengan klien/src/logika/aksesibilitas.js.
export function skripAksesAwal() {
  return `(function(){try{var p=JSON.parse(localStorage.getItem('posyandu:akses')||'null')||{};
var a=document.documentElement;var u=[87.5,100,125];
var g=p.gelap===true||(p.gelap===undefined&&!('gelap' in p)&&matchMedia('(prefers-color-scheme: dark)').matches);
if(g)a.dataset.tema='gelap';if(p.kontras)a.dataset.kontras='tinggi';
a.dataset.stabilo=p.stabilo?'aktif':'mati';a.dataset.panduan=p.panduan?'aktif':'mati';
a.style.fontSize=(u.indexOf(p.ukuran)>-1?p.ukuran:100)+'%';}catch(e){}})()`
}
