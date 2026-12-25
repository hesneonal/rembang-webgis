# Peta Pariwisata Kabupaten Rembang Berbasis WebGIS

WebGIS interaktif yang memetakan 24 destinasi pariwisata dan fasilitas publik di Kabupaten Rembang, Jawa Tengah. Data spasial diolah di QGIS, diekspor menjadi GeoJSON, lalu ditampilkan di web menggunakan Leaflet.js.

![Screenshot aplikasi](docs/screenshot.png)

## Fitur

- 24 destinasi dalam 4 kategori: Sejarah & Budaya, Alam & Pantai, Religi, serta Kuliner & Belanja, masing-masing 6 lokasi.
- Dua basemap: OpenStreetMap dan citra satelit.
- Layer control untuk menyalakan atau mematikan layer tiap kategori dan batas kabupaten.
- Pencarian destinasi berdasarkan nama, kecamatan, atau kata kunci, lengkap dengan rekomendasi hasil.
- Popup informasi berisi nama, kategori, kecamatan, alamat, dan deskripsi destinasi.
- Tombol rute menuju Google Maps dari tiap destinasi.
- Legenda warna kategori dan skala peta.

## Tech Stack

- QGIS untuk pengolahan data spasial dan ekspor GeoJSON (EPSG:4326).
- GeoJSON sebagai format data destinasi dan batas wilayah.
- HTML, CSS, dan JavaScript untuk halaman web.
- Leaflet.js untuk peta interaktif.

## Struktur Folder

```text
rembang-webgis/
├── data/    Data mentah destinasi dan batas wilayah
├── qgis/    Project QGIS dan hasil ekspor GeoJSON
├── web/     Aplikasi WebGIS (index.html, assets, data GeoJSON)
└── docs/    Screenshot dan dokumentasi
```

## Cara Menjalankan

Aplikasi ini statis, tanpa backend dan tanpa proses build.

1. Buka folder `web` di VS Code.
2. Jalankan dengan ekstensi Live Server, atau server statis lain, misalnya:

   ```bash
   cd web
   python -m http.server 8000
   ```

3. Buka `http://localhost:8000` di browser.

Catatan: membuka `index.html` langsung lewat `file://` tidak disarankan karena browser memblokir pemuatan file GeoJSON lokal.

## Data

Setiap destinasi berupa fitur titik dengan atribut `id`, `nama`, `kategori`, `kecamatan`, `alamat`, `deskripsi`, `latitude`, dan `longitude`. Batas wilayah Kabupaten Rembang disimpan sebagai layer poligon terpisah. Sebaran titik dibuat menyebar dari Kaliori di bagian barat sampai Sarang di bagian timur agar peta tingkat kabupaten tetap terbaca.

## Pengembangan Selanjutnya

- Foto untuk tiap destinasi.
- Filter berdasarkan kecamatan.
- Deploy demo live, misalnya ke GitHub Pages.

## Pembuat

Fitrah Neonal, Informatika, Universitas Ahmad Dahlan.
