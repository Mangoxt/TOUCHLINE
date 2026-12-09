# Touchline

Türkçe bir futbol menajerliği oyunu, tarayıcıda. Gerçek ligler, gerçek kulüpler ve gerçek oyuncular.
Maçları animasyonlu 2D sahada izle. Transfer yap, antrenman kur, sözleşme yenile.

## Neler var

- 33 gerçek lig: İngiltere (4 kademe), İspanya (2), İtalya (2), Almanya (3), Fransa (2), Hollanda,
  Portekiz, Türkiye, Belçika, İskoçya, Avusturya, İsviçre, Polonya, Yunanistan, Çekya, Ukrayna,
  Hırvatistan, Kıbrıs, Macaristan, Bulgaristan, Danimarka, İsveç, Norveç, Finlandiya, İrlanda,
  Arjantin, Brezilya, ABD, Meksika, Suudi Arabistan, Güney Kore, Çin, Avustralya ve daha fazlası.
- 596 gerçek kulüp ve 14.866 gerçek oyuncu. Nitelikler EA FC kariyer veritabanından (hız, şut, pas,
  dribbling, defans, fizik ve oyuncu başına 20'den fazla ayrıntılı değer).
- Tam sezon: fikstür, puan tablosu, form, gol krallığı, terfi ve küme düşme, yeni sezon.
- Kadro ekranı, oyuncu profilleri, 8 dizilişli taktik tahtası ve oyuncu rolleri.
- Maç motoru: pozisyonlar, şutlar, beklenen gol, kartlar, kırmızı kart ve ceza, topla oynama, moral.
- Canlı 2D maç: 22 oyuncu ve top, forma numaraları, gölge ve top izi, 1x / 2x / 4x hız ve Türkçe anlatım.
  Saha maç olaylarıyla senkron çalışır: gol olayında top kaleye gider ve file dalgalanır.
  Kare hızını ölçmek için: `bun scripts/measure-fps.mjs` (Chrome gerekir).
- Transfer pazarı: tüm oyuncuları ara, teklif ver, karşı teklif, gelen teklifler, bütçe, sözleşme.
- Antrenman: odak (dengeli, hücum, defans, fizik, teknik) ve şiddet (hafif, normal, yoğun).
  Gençler gelişir, yaşlılar düşer, sakatlık ve moral takip edilir. Her sezon altyapıdan oyuncu çıkar.
- Maç öncesi takım konuşması, sözleşme yenileme, yönetim güveni ve kovulma riski.
- Moral ve basın ekranı: her oyuncuyla tek tek konuş (öv, cesaretlendir, sorumluluk ver, uyar),
  takım konuşması yap, maç sonrası basın toplantısında 3 soruya cevap ver. Cevaplar moral,
  taraftar ve yönetim güvenini değiştirir; basın kaydı gelen kutusuna düşer.
- Genel bakış panosu: sıradaki maç, yönetim güveni, form, en iyiler, gelen kutusu.
- Oyuncu sayfaları: altı eksenli radar ve tam gerçek nitelik seti.
- Kısa liste, hızlı arama (⌘K / Ctrl+K), klavye kısayolları (Space = devam).
- Kayıt tarayıcıda (IndexedDB). Hesap yok, sunucu yok.

## Run it

```bash
bun install
bun run dev
```

Vite'ın yazdığı adresi aç (http://localhost:5173).

## Rebuild the data

The player data is a snapshot. To rebuild it from `data-raw/players.csv`:

```bash
bun run data
```

This writes `public/data/world.json`. The CSV is not in the repo (size and data licence). It is a
public EA FC player snapshot. Put the file at `data-raw/players.csv` before you run the script.

## Build for release

```bash
bun run build
```

The output is in `dist/`. It is a static site, so any static host works (GitHub Pages, Netlify, Cloudflare Pages).

## Data credit

Player ratings: EA Sports FC career-mode database (public snapshot). Club and league names are real.
This is a fan project. It is not connected to Sports Interactive, Sega or EA.
