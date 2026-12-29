// Pariwisata Kabupaten Rembang - peta wisata & fasilitas publik
// Data: dataset.geojson kurasi hasil pengolahan QGIS (CRS EPSG:4326) + pois.geojson OpenStreetMap

// Kategori utama tampil di panel filter dan menyala sejak awal,
// fasilitas di balik bagian "Fasilitas" dan mati secara default.
const KATEGORI_UTAMA = ["Sejarah & Budaya", "Alam & Pantai", "Religi", "Kuliner", "Belanja & Pasar", "Penginapan"];
const KATEGORI_FASILITAS = ["Kesehatan", "Pendidikan", "Transportasi & Layanan", "Taman & Ruang Publik", "Layanan Publik", "Nama Generik"];
const WARNA = {
  "Sejarah & Budaya": "#9E493D",
  "Alam & Pantai": "#2E7D6B",
  "Religi": "#526D91",
  "Kuliner": "#C18A43",
  "Belanja & Pasar": "#A66A2E",
  "Penginapan": "#7A5C9E",
  // Fasilitas sengaja redup biar marker wisata tetap yang menonjol
  "Kesehatan": "#8FA3A0",
  "Pendidikan": "#93A0B4",
  "Transportasi & Layanan": "#9AA0A6",
  "Taman & Ruang Publik": "#8FA98F",
  "Layanan Publik": "#A8A29A",
  // POI bernama generik ("Masjid", "Hotel") diturunkan ke Fasilitas, kategori aslinya tetap di popup
  "Nama Generik": "#9AA0A6"
};

const peta = L.map("map", { zoomControl: false, preferCanvas: true, wheelPxPerZoomLevel: 90, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
L.control.zoom({ position: "bottomleft" }).addTo(peta);
L.control.scale({ imperial: false, position: "bottomleft" }).addTo(peta);

// Tombol Filter hanya tampil di HP (CSS), panelnya jadi lembar overlay.
const tombolFilter = document.getElementById("tombol-filter");
tombolFilter.addEventListener("click", () => {
  const buka = document.getElementById("panel-filter").classList.toggle("buka");
  tombolFilter.setAttribute("aria-expanded", buka);
});

// Dua basemap: peta jalan OSM dan citra satelit Esri, diganti lewat L.control.layers
const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19, updateWhenZooming: false, attribution: "&copy; OpenStreetMap contributors"
}).addTo(peta);
const satelit = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 19, updateWhenZooming: false, attribution: "Esri World Imagery" }
);

// Tiap kategori: grup kurasi (marker besar, tidak di-cluster) + cluster POI OSM,
// dibungkus satu layerGroup biar satu centang di L.control.layers mengatur keduanya.
const layerKategori = {}, grupKurasi = {}, grupCluster = {};
for (const kategori of Object.keys(WARNA)) {
  grupKurasi[kategori] = L.layerGroup();
  grupCluster[kategori] = L.markerClusterGroup({
    maxClusterRadius: 65, disableClusteringAtZoom: 16, spiderfyOnMaxZoom: true, showCoverageOnHover: false,
    animate: false, chunkedLoading: true
  });
  layerKategori[kategori] = L.layerGroup([grupKurasi[kategori], grupCluster[kategori]]);
  if (KATEGORI_UTAMA.includes(kategori)) layerKategori[kategori].addTo(peta);
}
peta.attributionControl.addAttribution("Data POI &copy; OpenStreetMap contributors");
const semuaMarker = [];
let batasLayer, kecamatanLayer;

function ikon(kategori, jenis) {
  // jenis: "kurasi" pin besar, "poi" pin kecil, "fasilitas" titik kecil redup
  if (jenis === "fasilitas") return L.divIcon({
    className: "",
    html: `<div class="titik-fasilitas" style="background:${WARNA[kategori]}"></div>`,
    iconSize: [10, 10], iconAnchor: [5, 5], popupAnchor: [0, -6]
  });
  const kecil = jenis === "poi";
  return L.divIcon({
    className: "",
    html: `<div class="pin${kecil ? " pin-kecil" : ""}" style="background:${WARNA[kategori]}"></div>`,
    iconSize: kecil ? [14, 14] : [20, 20],
    iconAnchor: kecil ? [7, 13] : [10, 19],
    popupAnchor: [0, kecil ? -12 : -18]
  });
}

// Nama/alamat OSM dari kontributor publik, jangan sampai jadi HTML mentah.
function esc(teks) {
  return String(teks ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function isiPopup(p, lat, lng) {
  const rute = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  // Hanya field yang ada yang ditampilkan; jam buka/telepon kosong tidak dikarang.
  const baris = [];
  if (p.deskripsi) baris.push(`<p>${esc(p.deskripsi)}</p>`);
  if (p.alamat) baris.push(`<p><b>Alamat:</b> ${esc(p.alamat)}${p.kecamatan ? `, Kec. ${esc(p.kecamatan)}` : ""}</p>`);
  if (p.cuisine) baris.push(`<p><b>Masakan:</b> ${esc(p.cuisine)}</p>`);
  if (p.opening_hours) baris.push(`<p><b>Jam buka:</b> ${esc(p.opening_hours)}</p>`);
  if (p.phone) baris.push(`<p><b>Telepon:</b> ${esc(p.phone)}</p>`);
  if (/^https?:\/\//.test(p.website || ""))
    baris.push(`<p><a href="${esc(p.website)}" target="_blank" rel="noopener">Website</a></p>`);
  // Foto hanya destinasi kurasi yang punya foto Wikimedia Commons berlisensi bebas;
  // kredit fotografer + lisensi wajib tampil, sumbernya ditautkan.
  const foto = /^https:\/\//.test(p.foto || "") ? `
    <img class="foto" src="${esc(p.foto)}" alt="${esc(p.nama)}" loading="lazy">
    <p class="kredit">Foto: ${esc(p.foto_kredit)}${/^https:\/\//.test(p.foto_sumber || "")
      ? ` · <a href="${esc(p.foto_sumber)}" target="_blank" rel="noopener">Wikimedia Commons</a>` : ""}</p>` : "";
  return `<div class="popup">${foto}
    <h3>${esc(p.nama)}</h3>
    <p class="kat" style="color:${WARNA[p.kategori]}">${esc(p.kategori)}</p>
    ${baris.join("")}
    <p><b>Koordinat:</b> ${lat.toFixed(6)}, ${lng.toFixed(6)}</p>
    ${p.sumber ? `<p class="sumber">Sumber data: ${esc(p.sumber)}</p>` : ""}
    <a href="${rute}" target="_blank" rel="noopener">Rute Google Maps</a>
  </div>`;
}

// Kategori kurasi lama "Kuliner & Belanja" dipecah mengikuti taksonomi baru,
// dataset.geojson-nya sendiri tidak diubah.
function kategoriKurasi(p) {
  if (p.kategori !== "Kuliner & Belanja") return p.kategori;
  return /pasar|batik|pelabuhan/i.test(p.nama) ? "Belanja & Pasar" : "Kuliner";
}

async function muatData() {
  const [data, batas, kecamatan, pois] = await Promise.all([
    fetch("data/dataset.geojson?v=20261227").then(r => r.json()),
    fetch("data/batas_kabupaten.geojson").then(r => r.json()),
    fetch("data/batas_kecamatan.geojson?v=20261229").then(r => r.json()),
    fetch("data/pois.geojson?v=20261226c").then(r => r.json())
  ]);

  // Kecamatan di bawah kabupaten, hover menyorot, klik membuka ringkasannya.
  // Isian makin pekat mengikuti jumlah destinasi kurasi di kecamatan itu.
  kecamatanLayer = L.geoJSON(kecamatan, {
    style: f => ({
      color: "#77818d", weight: 1, dashArray: "4 4",
      fillColor: "#60ae17",
      fillOpacity: Math.min(0.04 + (f.properties.jumlah_destinasi || 0) * 0.035, 0.22)
    }),
    onEachFeature: (f, layer) => {
      const p = f.properties;
      layer.bindTooltip(p.nama, { sticky: true });
      layer.bindPopup(`<strong>${p.nama}</strong><br>${p.jumlah_destinasi || 0} destinasi kurasi<br><small>Sumber batas: ${p.sumber}</small>`);
      layer.on({
        mouseover: e => e.target.setStyle({ weight: 2, dashArray: null }),
        mouseout: e => kecamatanLayer.resetStyle(e.target)
      });
    }
  }).addTo(peta);

  // Kabupaten tidak interaktif supaya tidak menelan klik/hover kecamatan.
  batasLayer = L.geoJSON(batas, {
    interactive: false,
    style: { color: "#60ae17", weight: 2.5, dashArray: "7 5", fillColor: "#60ae17", fillOpacity: 0.04 }
  }).addTo(peta);
  // Buka peta langsung membingkai Kabupaten Rembang
  peta.fitBounds(batasLayer.getBounds(), { padding: [30, 30] });

  for (const fitur of data.features) {
    const p = { ...fitur.properties, kategori: kategoriKurasi(fitur.properties) };
    // Posisi dari geometry GeoJSON, bukan kolom atribut:
    // setelah titik digeser di QGIS, geometry berubah tapi kolom atribut tidak ikut.
    const [lng, lat] = fitur.geometry.coordinates;
    const marker = L.marker([lat, lng], { icon: ikon(p.kategori, "kurasi") })
      .bindPopup(isiPopup(p, lat, lng), { maxWidth: 320 })
      .bindTooltip(p.nama, { direction: "top", offset: [0, -18] });
    marker.properti = p;
    marker.grup = grupKurasi[p.kategori];
    semuaMarker.push(marker);
    grupKurasi[p.kategori].addLayer(marker);
  }

  // POI OpenStreetMap, sudah didedupe lawan 24 destinasi kurasi di pois.geojson
  for (const fitur of pois.features) {
    const p = fitur.properties;
    if (!layerKategori[p.kategori]) continue;
    const [lng, lat] = fitur.geometry.coordinates;
    // Nama generik di kategori utama turun ke layer Fasilitas "Nama Generik";
    // p.kategori asli dipertahankan buat popup/search.
    p.layer = p.generik && KATEGORI_UTAMA.includes(p.kategori) ? "Nama Generik" : p.kategori;
    const fasilitas = KATEGORI_FASILITAS.includes(p.layer);
    const marker = L.marker([lat, lng], { icon: ikon(p.layer, fasilitas ? "fasilitas" : "poi") })
      .bindPopup(isiPopup(p, lat, lng))
      .bindTooltip(p.nama, { direction: "top", offset: [0, -12] });
    marker.properti = p;
    marker.grup = grupCluster[p.layer];
    semuaMarker.push(marker);
    grupCluster[p.layer].addLayer(marker);
  }

  // Layer control sesuai panduan: ganti basemap dan hidup/matikan layer,
  // wadahnya dipindah masuk panel filter biar tampilannya menyatu.
  const overlay = {};
  for (const k of KATEGORI_UTAMA) overlay[k] = layerKategori[k];
  overlay["Batas Kecamatan"] = kecamatanLayer;
  overlay["Batas Kabupaten"] = batasLayer;
  for (const k of KATEGORI_FASILITAS) overlay[k] = layerKategori[k];
  const kontrolLayer = L.control.layers(
    { "Peta Jalan": osm, "Satelit": satelit }, overlay, { collapsed: false }
  ).addTo(peta);
  const wadah = document.getElementById("layer-control");
  wadah.appendChild(kontrolLayer.getContainer());

  // Tingkat dua: label fasilitas dipindah ke <details> "Fasilitas" di dalam
  // daftar overlay yang sama, mekanisme centangnya tetap L.control.layers.
  const daftar = wadah.querySelector(".leaflet-control-layers-overlays");
  const rincian = document.createElement("details");
  rincian.className = "fasilitas";
  rincian.innerHTML = "<summary>Fasilitas</summary>";
  for (const label of [...daftar.querySelectorAll("label")])
    if (KATEGORI_FASILITAS.includes(label.textContent.trim())) rincian.appendChild(label);
  daftar.appendChild(rincian);
  peta.on("overlayadd overlayremove", terapkanFilter);

  peta.on("baselayerchange", e => {
    document.body.classList.toggle("basemap-satelit", e.layer === satelit);
  });

  buatPanelFilter();
  terapkanFilter();
}

function buatPanelFilter() {
  document.getElementById("legenda-isi").innerHTML =
    KATEGORI_UTAMA.map(k => `<li><span class="titik" style="background:${WARNA[k]}"></span>${k}</li>`).join("") +
    `<li><span class="titik" style="background:#9AA0A6"></span>Fasilitas (titik kecil)</li>`;
  const atribusi = document.createElement("p");
  atribusi.id = "atribusi-data";
  atribusi.textContent = "Data fasilitas © OpenStreetMap contributors";
  document.getElementById("panel-filter").appendChild(atribusi);

  const cari = document.getElementById("cari");
  cari.addEventListener("input", () => { terapkanFilter(); tampilRekomendasi(); });
  cari.addEventListener("focus", tampilRekomendasi);
  document.addEventListener("click", e => {
    if (!e.target.closest("#kotak-cari")) sembunyiRekomendasi();
  });
}

function cocokKata(p, kata) {
  return !kata || [p.nama, p.kategori, p.kecamatan, p.alamat, p.deskripsi, p.cuisine]
    .filter(Boolean).join(" ").toLowerCase().includes(kata);
}

function terapkanFilter() {
  const kata = document.getElementById("cari").value.toLowerCase().trim();
  let tampil = 0;
  for (const marker of semuaMarker) {
    const p = marker.properti;
    const cocok = cocokKata(p, kata);
    if (cocok && !marker.grup.hasLayer(marker)) marker.grup.addLayer(marker);
    if (!cocok && marker.grup.hasLayer(marker)) marker.grup.removeLayer(marker);
    // Yang dihitung hanya yang layer kategorinya sedang menyala di peta
    if (cocok && peta.hasLayer(layerKategori[p.layer || p.kategori])) tampil++;
  }
  document.getElementById("hasil").textContent =
    `Menampilkan ${tampil} dari ${semuaMarker.length} titik`;
}

// Rekomendasi pencarian: ketik "karti" muncul Museum/Makam/Taman Batik Kartini,
// klik satu rekomendasi peta terbang ke markernya dan popup terbuka.
function tampilRekomendasi() {
  const kata = document.getElementById("cari").value.toLowerCase().trim();
  const kotak = document.getElementById("rekomendasi");
  if (!kata) return sembunyiRekomendasi();
  // Yang bernama asli di depan, nama generik belakangan
  const hasil = semuaMarker.filter(m => cocokKata(m.properti, kata))
    .sort((a, b) => (a.properti.generik || 0) - (b.properti.generik || 0)).slice(0, 6);
  if (!hasil.length) return sembunyiRekomendasi();
  kotak.innerHTML = "";
  for (const marker of hasil) {
    const p = marker.properti;
    const tombol = document.createElement("button");
    const meta = [p.kategori, p.kecamatan && `Kec. ${p.kecamatan}`, p.alamat]
      .filter(Boolean).join(" · ");
    tombol.innerHTML = `<span class="nama">${esc(p.nama)}</span>
      <span class="meta">${esc(meta)}</span>`;
    tombol.onclick = () => {
      sembunyiRekomendasi();
      const layer = layerKategori[p.layer || p.kategori];
      if (!peta.hasLayer(layer)) layer.addTo(peta);
      document.getElementById("cari").value = p.nama;
      terapkanFilter();
      // Zoom 17 di atas disableClusteringAtZoom, marker POI pasti lepas dari cluster
      peta.flyTo(marker.getLatLng(), 17);
      setTimeout(() => marker.openPopup(), 900);
    };
    kotak.appendChild(tombol);
  }
  kotak.hidden = false;
}

function sembunyiRekomendasi() {
  document.getElementById("rekomendasi").hidden = true;
}

// Dekat Saya: lokasi pengguna, marker + lingkaran akurasi, 10 titik terdekat
// dari layer yang sedang menyala. Jarak garis lurus (haversine via Leaflet).
let grupSaya;
function formatJarak(meter) {
  return meter < 1000 ? `${Math.round(meter)} m`
    : `${(meter / 1000).toFixed(1).replace(".", ",")} km`;
}
function tampilPanelDekat(isi) {
  document.getElementById("isi-dekat").innerHTML = isi;
  document.getElementById("panel-dekat").hidden = false;
}
document.getElementById("tutup-dekat").addEventListener("click", () => {
  document.getElementById("panel-dekat").hidden = true;
});
document.getElementById("tombol-dekat").addEventListener("click", e => {
  const tombol = e.currentTarget;
  if (!navigator.geolocation)
    return tampilPanelDekat(`<p class="pesan">Browser ini tidak mendukung lokasi. Coba buka lewat Chrome atau Safari versi terbaru ya.</p>`);
  tombol.disabled = true;
  tombol.textContent = "Mencari lokasi…";
  navigator.geolocation.getCurrentPosition(posisi => {
    tombol.disabled = false;
    tombol.textContent = "◎ Dekat Saya";
    const saya = L.latLng(posisi.coords.latitude, posisi.coords.longitude);
    if (grupSaya) grupSaya.remove();
    grupSaya = L.layerGroup([
      L.circle(saya, { radius: posisi.coords.accuracy, color: "#0071e3", weight: 1, fillOpacity: .12 }),
      L.circleMarker(saya, { radius: 8, color: "#fff", weight: 3, fillColor: "#0071e3", fillOpacity: 1 })
        .bindTooltip("Lokasi saya", { direction: "top" })
    ]).addTo(peta);
    peta.flyTo(saya, 14);
    const terdekat = semuaMarker
      .filter(m => peta.hasLayer(layerKategori[m.properti.layer || m.properti.kategori]))
      .map(m => ({ marker: m, jarak: m.getLatLng().distanceTo(saya) }))
      .sort((a, b) => a.jarak - b.jarak).slice(0, 10);
    const kotak = document.getElementById("isi-dekat");
    kotak.innerHTML = terdekat.length ? "" :
      `<p class="pesan">Tidak ada layer yang menyala. Nyalakan dulu kategorinya di Filter ya.</p>`;
    for (const { marker, jarak } of terdekat) {
      const p = marker.properti;
      const item = document.createElement("button");
      item.className = "titik-dekat";
      item.innerHTML = `<span class="nama">${esc(p.nama)}</span>
        <span class="meta">${esc(p.kategori)} · ${formatJarak(jarak)}</span>`;
      item.onclick = () => {
        document.getElementById("cari").value = "";
        terapkanFilter();
        peta.flyTo(marker.getLatLng(), 17);
        setTimeout(() => marker.openPopup(), 900);
      };
      kotak.appendChild(item);
    }
    document.getElementById("panel-dekat").hidden = false;
  }, galat => {
    tombol.disabled = false;
    tombol.textContent = "◎ Dekat Saya";
    const pesan = galat.code === 1
      ? "Izin lokasi ditolak. Aktifkan izin lokasi buat situs ini di pengaturan browser, terus coba lagi ya."
      : galat.code === 3
        ? "Lokasi kelamaan dicari. Coba lagi di tempat yang sinyal GPS-nya lebih bagus ya."
        : "Lokasi tidak bisa ditentukan sekarang. Coba lagi sebentar lagi ya.";
    tampilPanelDekat(`<p class="pesan">${pesan}</p>`);
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
});

muatData().catch(() => {
  document.getElementById("hasil").textContent =
    "Data gagal dimuat. Jalankan lewat Live Server, jangan buka file langsung.";
});
