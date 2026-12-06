# akvaria
## Dosya yapısı (sürüm 112'den itibaren)
- `index.html`: sayfa, stiller ve yükleyici. Resimleri önden yükler, sonra `game.js`'i başlatır.
- `game.js`: oyunun bütün kodu.
- `a/`: resim ve ses dosyaları. Adları içeriklerinin özetidir; aynı resim hep aynı adla kalır.
- Koda yeni bir resim gömülü (base64) olarak eklenirse `python3 tools/split_assets.py index.html` komutu onu `a/` klasörüne taşır.
- Sürüm yükseltirken: `index.html` içindeki "sürüm N" yazısı ve `sw.js` içindeki `akvaria-vN`.
- Günlük kontrol: `node tools/gunluk_kontrol.js` (oyunu başsız tarayıcıda açar, hataları ve eksik dosyaları raporlar; çıkış kodu 0 = sorun yok).
- Ekran testi: `node tools/ekran_testi.js` (yatay, dikey ve yan çevrilmiş telefonda panelleri açar, öğelerin ekrandan taşmadığını ve üst üste binmediğini kontrol eder; çıkış kodu 0 = sorun yok).
- Akvaria Lite (`lite/`, akvariagame.com/lite/): ana sayfayı (`index.html`) ve `game.js`'i ortak kullanır. `lite/index.html` sayfayı yükleyip `window.AKV_LITE` anahtarını ekler; Lite farkları `game.js` içinde `LITE` koşuluyla yapılır (sadece tatlı ve tuzlu su tankı, altın/glitch mutasyonu yok, balık boyları gerçek boylarına göre (`game.js` içinde `LITE_CM`), otomatik kalite ayarı yok). Lite'ta parçası hazır olan türler (normal ve albino) `lite/parca.js` ile hareketli yüzgeçli çizilir; parçalar `deneme/turler.json` ve `deneme/<klasör>/` içinden yüklenir, parçası olmayanlar eski resimle çizilir. Lite'ta tank arka planı `lite/su.js` ile ayrı bir WebGL katmanında çizilir (hafif su kırılması, kayan ışık, ara sıra bulut gölgesi); Efektler ya da Grafik Düşük'teyken kapanır ve eski sabit resim görünür. Kayıtlar bu cihazda `lite_` önekiyle, bulutta `data/users/<uid>/lite` ve `lite_…` koleksiyonlarında ayrı tutulur (kurallar `firestore.rules` içinde).
- Oyunun tek kaynağı bu daldır (`main`). Eski `kaynak` dalı (sürüm 109) artık kullanılmıyor, sadece arşiv. Android/iOS uygulama kabuğu `app` etiketinde saklı.
