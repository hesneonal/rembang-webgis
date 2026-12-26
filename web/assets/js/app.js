// Peta Pariwisata Kabupaten Rembang - Topik 5 Responsi Praktikum SIG
// Data: dataset.geojson hasil pengolahan QGIS (CRS EPSG:4326)

const WARNA = {
  "Sejarah & Budaya": "#9E493D",
  "Alam & Pantai": "#2E7D6B",
  "Religi": "#526D91",
  "Kuliner & Belanja": "#C18A43"
};

const peta = L.map("map", { zoomControl: false });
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
  maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
}).addTo(peta);
const satelit = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 19, attribution: "Esri World Imagery" }
);

const layerKategori = {};
for (const kategori of Object.keys(WARNA)) layerKategori[kategori] = L.layerGroup().addTo(peta);
const semuaMarker = [];
let batasLayer;

function ikon(kategori) {
  return L.divIcon({
    className: "",
    html: `<div class="pin" style="background:${WARNA[kategori]}"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 19],
    popupAnchor: [0, -18]
  });
}

function isiPopup(p, lat, lng) {
  const rute = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  return `<div class="popup">
    <h3>${p.nama}</h3>
    <p class="kat" style="color:${WARNA[p.kategori]}">${p.kategori}</p>
    <p>${p.deskripsi}</p>
    <p><b>Alamat:</b> ${p.alamat}, Kec. ${p.kecamatan}</p>
    <p><b>Koordinat:</b> ${lat.toFixed(6)}, ${lng.toFixed(6)}</p>
    <a href="${rute}" target="_blank" rel="noopener">Rute Google Maps</a>
  </div>`;
}

async function muatData() {
  const [data, batas] = await Promise.all([
    fetch("data/dataset.geojson").then(r => r.json()),
    fetch("data/batas_kabupaten.geojson").then(r => r.json())
  ]);

  batasLayer = L.geoJSON(batas, {
    style: { color: "#60ae17", weight: 2.5, dashArray: "7 5", fillColor: "#60ae17", fillOpacity: 0.04 }
  }).addTo(peta);
  // Buka peta langsung membingkai Kabupaten Rembang
  peta.fitBounds(batasLayer.getBounds(), { padding: [30, 30] });

  for (const fitur of data.features) {
    const p = fitur.properties;
    // Posisi dari geometry GeoJSON, bukan kolom atribut:
    // setelah titik digeser di QGIS, geometry berubah tapi kolom atribut tidak ikut.
    const [lng, lat] = fitur.geometry.coordinates;
    const marker = L.marker([lat, lng], { icon: ikon(p.kategori) })
      .bindPopup(isiPopup(p, lat, lng))
      .bindTooltip(p.nama, { direction: "top", offset: [0, -18] });
    marker.properti = p;
    semuaMarker.push(marker);
    layerKategori[p.kategori].addLayer(marker);
  }

  // Layer control sesuai panduan: ganti basemap dan hidup/matikan layer,
  // wadahnya dipindah masuk panel filter biar tampilannya menyatu.
  const kontrolLayer = L.control.layers(
    { "Peta Jalan": osm, "Satelit": satelit },
    { ...layerKategori, "Batas Kabupaten": batasLayer },
    { collapsed: false }
  ).addTo(peta);
  document.getElementById("layer-control").appendChild(kontrolLayer.getContainer());

  peta.on("baselayerchange", e => {
    document.body.classList.toggle("basemap-satelit", e.layer === satelit);
  });

  buatPanelFilter();
  terapkanFilter();
}

function buatPanelFilter() {
  document.getElementById("legenda-isi").innerHTML = Object.entries(WARNA)
    .map(([k, w]) => `<li><span class="titik" style="background:${w}"></span>${k}</li>`)
    .join("");

  const cari = document.getElementById("cari");
  cari.addEventListener("input", () => { terapkanFilter(); tampilRekomendasi(); });
  cari.addEventListener("focus", tampilRekomendasi);
  document.addEventListener("click", e => {
    if (!e.target.closest("#kotak-cari")) sembunyiRekomendasi();
  });
}

function cocokKata(p, kata) {
  return !kata || [p.nama, p.kategori, p.kecamatan, p.alamat, p.deskripsi]
    .join(" ").toLowerCase().includes(kata);
}

function terapkanFilter() {
  const kata = document.getElementById("cari").value.toLowerCase().trim();
  let tampil = 0;
  for (const marker of semuaMarker) {
    const p = marker.properti;
    const cocok = cocokKata(p, kata);
    const layer = layerKategori[p.kategori];
    if (cocok && !layer.hasLayer(marker)) layer.addLayer(marker);
    if (!cocok && layer.hasLayer(marker)) layer.removeLayer(marker);
    if (cocok) tampil++;
  }
  document.getElementById("hasil").textContent = `Menampilkan ${tampil} dari ${semuaMarker.length} destinasi`;
}

// Rekomendasi pencarian: ketik "karti" muncul Museum/Makam/Taman Batik Kartini,
// klik satu rekomendasi peta terbang ke markernya dan popup terbuka.
function tampilRekomendasi() {
  const kata = document.getElementById("cari").value.toLowerCase().trim();
  const kotak = document.getElementById("rekomendasi");
  if (!kata) return sembunyiRekomendasi();
  const hasil = semuaMarker.filter(m => cocokKata(m.properti, kata)).slice(0, 6);
  if (!hasil.length) return sembunyiRekomendasi();
  kotak.innerHTML = "";
  for (const marker of hasil) {
    const p = marker.properti;
    const tombol = document.createElement("button");
    tombol.innerHTML = `<span class="nama">${p.nama}</span>
      <span class="meta">${p.kategori} · Kec. ${p.kecamatan}</span>`;
    tombol.onclick = () => {
      sembunyiRekomendasi();
      if (!peta.hasLayer(layerKategori[p.kategori])) layerKategori[p.kategori].addTo(peta);
      document.getElementById("cari").value = p.nama;
      terapkanFilter();
      peta.flyTo(marker.getLatLng(), 15);
      marker.openPopup();
    };
    kotak.appendChild(tombol);
  }
  kotak.hidden = false;
}

function sembunyiRekomendasi() {
  document.getElementById("rekomendasi").hidden = true;
}

muatData().catch(() => {
  document.getElementById("hasil").textContent =
    "Data gagal dimuat. Jalankan lewat Live Server, jangan buka file langsung.";
});
